/**
 * Unit registry — auto-discovery of Anedya nodes (server-only).
 *
 * Source of truth for "which units exist" is the Supabase `units` table
 * (supabase-units-registry.sql), filled by discoverUnits() from Anedya
 * POST /node/list. NEXT_PUBLIC_NODES_ID is only a seed (keeps the existing
 * node_N → unit N numbering) and a fallback if the table is unreachable.
 *
 * Anedya API (docs.anedya.io/platform-api/node-list, Go SDK types):
 *   POST /node/list     { limit ≤1000, offset, order }  → { nodes: string[], totalCount, ... }
 *   POST /node/details  { nodes: string[] }             → { data: { [nodeId]: { nodeName, nodeDescription, tags, createdAt } } }
 */

import { supabaseAdmin } from "./supabase";
import { apiPost, getNodesConfig } from "./anedya";

export interface UnitRef {
  unitNumber: number;
  nodeId: string;
}

interface UnitRow {
  unit_number: number;
  node_id: string;
  node_name?: string | null;
  node_description?: string | null;
  tags?: unknown;
  anedya_created_at?: string | null;
  source?: string;
  active?: boolean;
  last_seen_at?: string;
}

export interface DiscoveryResult {
  listed: number;
  added: { unitNumber: number; nodeId: string; name: string | null }[];
  /** Listed in Anedya but no unit number in name or tags: not registered. */
  unidentified: string[];
  deactivated: number[];
  reactivated: number[];
  skippedDeactivation?: string;
}

const PAGE = 1000;

function envUnits(): UnitRef[] {
  return Object.entries(getNodesConfig())
    .map(([k, v]) => ({ unitNumber: parseInt(k.replace("node_", "")), nodeId: v }))
    .filter((u) => Number.isFinite(u.unitNumber) && !!u.nodeId)
    .sort((a, b) => a.unitNumber - b.unitNumber);
}

function apiOk(res: any): boolean {
  if (!res) return false;
  if (res.success === false) return false;
  if (typeof res.errcode === "number" && res.errcode !== 0) return false;
  return true;
}

/** All node IDs in the Anedya project, or null if the API call failed. */
export async function listAnedyaNodes(): Promise<string[] | null> {
  const ids: string[] = [];
  for (let offset = 0; offset < 100_000; offset += PAGE) {
    const res = await apiPost("/node/list", { limit: PAGE, offset, order: "asc" });
    if (!apiOk(res) || !Array.isArray(res.nodes)) {
      console.error("[Units] /node/list failed:", res?.error ?? res?.reasonCode ?? "no response");
      return null;
    }
    // Tolerate either string IDs (current API) or objects with nodeId.
    for (const n of res.nodes) {
      const id = typeof n === "string" ? n : n?.nodeId;
      if (id) ids.push(id);
    }
    const total = typeof res.totalCount === "number" ? res.totalCount : null;
    if (res.nodes.length < PAGE || (total !== null && ids.length >= total)) break;
  }
  return Array.from(new Set(ids));
}

/** Name/description/tags for the given nodes. Best effort: {} on failure. */
async function nodeDetails(ids: string[]): Promise<Record<string, any>> {
  const out: Record<string, any> = {};
  for (let i = 0; i < ids.length; i += 100) {
    try {
      const res = await apiPost("/node/details", { nodes: ids.slice(i, i + 100) });
      if (apiOk(res) && res.data && typeof res.data === "object") Object.assign(out, res.data);
    } catch (err) {
      console.error("[Units] /node/details failed (non-fatal):", err);
    }
  }
  return out;
}

/** "Phloton Unit 23" → 23. Only trailing integers, 1..9999. */
function numberFromName(name: string | null | undefined): number | null {
  const m = (name ?? "").match(/(\d{1,4})\s*$/);
  if (!m) return null;
  const n = parseInt(m[1]);
  return n >= 1 ? n : null;
}

/**
 * Unit number from Anedya node tags. Nodes have no names; the provisioning
 * convention is a tag whose key is the unit, e.g. {key:"unit-30", value:"unit30ota"},
 * {key:"unit13", value:"13"}, {key:"UNIT21", value:"21"}.
 */
export function numberFromTags(tags: unknown): number | null {
  if (!Array.isArray(tags)) return null;
  for (const t of tags) {
    const m = String((t as any)?.key ?? "").trim().match(/^unit[-_ ]?(\d{1,4})$/i);
    if (m && parseInt(m[1]) >= 1) return parseInt(m[1]);
  }
  return null;
}

/**
 * Poll Anedya, upsert every node into `units`, number new ones.
 * Safe to run every few minutes: one list call, plus one details call
 * only when a never-seen node appears.
 */
export async function discoverUnits(): Promise<DiscoveryResult> {
  const db = supabaseAdmin;
  if (!db) throw new Error("Supabase service role not configured");

  const { data: existing, error } = await db.from("units").select("*");
  if (error) throw new Error(`units table read failed: ${error.message}`);
  const rows = new Map<string, UnitRow>((existing ?? []).map((r: UnitRow) => [r.node_id, r]));
  const taken = new Set<number>((existing ?? []).map((r: UnitRow) => r.unit_number));
  const now = new Date().toISOString();
  const result: DiscoveryResult = { listed: 0, added: [], unidentified: [], deactivated: [], reactivated: [] };

  // 1. Seed from the env secret so existing unit numbers never change.
  const seed: UnitRow[] = [];
  for (const u of envUnits()) {
    if (rows.has(u.nodeId) || taken.has(u.unitNumber)) continue;
    const row = { unit_number: u.unitNumber, node_id: u.nodeId, source: "env", active: true };
    seed.push(row);
    rows.set(u.nodeId, row);
    taken.add(u.unitNumber);
  }
  if (seed.length) {
    const { error: e } = await db.from("units").upsert(seed, { onConflict: "node_id" });
    if (e) throw new Error(`units seed failed: ${e.message}`);
    console.log(`[Units] Seeded ${seed.length} units from NEXT_PUBLIC_NODES_ID`);
  }

  // 2. What Anedya has now.
  const listed = await listAnedyaNodes();
  if (!listed) return result; // API down: change nothing
  result.listed = listed.length;
  const listedSet = new Set(listed);

  // 3. New nodes → details → unit number → insert.
  //    A node must identify its unit (name ending in a number, or a
  //    "unit-N" tag). Anedya also holds nodes that are not units (e.g. a
  //    spare node created during provisioning that never sent data);
  //    numbering those sequentially shifted every later unit by one, so
  //    they are skipped and logged instead.
  const fresh = listed.filter((id) => !rows.has(id));
  if (fresh.length) {
    const details = await nodeDetails(fresh);
    let next = Math.max(0, ...Array.from(taken)) + 1;
    const inserts: UnitRow[] = [];
    const identified = fresh
      .map((id) => {
        const d = details[id] ?? {};
        return { id, d, want: numberFromName(d.nodeName) ?? numberFromTags(d.tags) };
      })
      .filter((x) => {
        if (x.want !== null) return true;
        result.unidentified.push(x.id);
        return false;
      })
      // Claim exact numbers first so a clash only bumps the duplicate.
      .sort((a, b) => (a.want ?? 0) - (b.want ?? 0));
    if (result.unidentified.length) {
      console.warn(`[Units] Skipped ${result.unidentified.length} node(s) with no unit name/tag: ${result.unidentified.join(", ")}`);
    }
    for (const { id, d, want } of identified) {
      const name: string | null = d.nodeName || null;
      let num = want;
      if (num === null || taken.has(num)) {
        console.warn(`[Units] Node ${id} claims unit ${want}, already taken; assigning next free number`);
        while (taken.has(next)) next++;
        num = next;
      }
      taken.add(num);
      inserts.push({
        unit_number: num,
        node_id: id,
        node_name: name,
        node_description: d.nodeDescription || null,
        tags: Array.isArray(d.tags) ? d.tags : [],
        anedya_created_at: d.createdAt ? new Date(isNaN(+d.createdAt) ? d.createdAt : +d.createdAt * 1000).toISOString() : null,
        source: "anedya",
        active: true,
        last_seen_at: now,
      });
      result.added.push({ unitNumber: num, nodeId: id, name });
    }
    if (inserts.length) {
      const { error: e } = await db.from("units").insert(inserts);
      if (e) throw new Error(`units insert failed: ${e.message}`);
    }
    if (result.added.length) console.log(`[Units] New units: ${result.added.map((a) => `${a.unitNumber}${a.name ? ` (${a.name})` : ""}`).join(", ")}`);
  }

  // 4. Known nodes: bump last_seen, reactivate if they came back.
  const seenKnown = listed.filter((id) => !fresh.includes(id));
  if (seenKnown.length) {
    await db.from("units").update({ last_seen_at: now, active: true }).in("node_id", seenKnown);
    result.reactivated = seenKnown
      .map((id) => rows.get(id)!)
      .filter((r) => r.active === false)
      .map((r) => r.unit_number);
  }

  // 5. Nodes gone from Anedya → inactive. Guard against a partial/empty
  //    list response silently dropping the fleet.
  const gone = Array.from(rows.values()).filter((r) => r.active !== false && !listedSet.has(r.node_id));
  const activeBefore = Array.from(rows.values()).filter((r) => r.active !== false).length;
  if (gone.length && gone.length > activeBefore / 2) {
    result.skippedDeactivation = `${gone.length}/${activeBefore} units missing from /node/list — not deactivating`;
    console.warn(`[Units] ${result.skippedDeactivation}`);
  } else if (gone.length) {
    await db.from("units").update({ active: false }).in("node_id", gone.map((r) => r.node_id));
    result.deactivated = gone.map((r) => r.unit_number);
    console.log(`[Units] Deactivated (gone from Anedya): ${result.deactivated.join(", ")}`);
  }

  return result;
}

/** Active units for the sync/snapshot jobs. Falls back to the env secret. */
export async function loadActiveUnits(): Promise<UnitRef[]> {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from("units")
      .select("unit_number, node_id")
      .eq("active", true)
      .order("unit_number");
    if (!error && data && data.length) {
      return data.map((r: any) => ({ unitNumber: r.unit_number, nodeId: r.node_id }));
    }
    if (error) console.warn(`[Units] units table unavailable (${error.message}); using NEXT_PUBLIC_NODES_ID`);
  }
  return envUnits();
}
