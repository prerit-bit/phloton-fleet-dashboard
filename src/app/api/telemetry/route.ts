/**
 * Anedya-direct telemetry proxy — the chart data path.
 *
 * Replaces reads from Supabase sensor_readings (the table whose growth
 * bricked two free-tier projects). Charts now fetch device history straight
 * from Anedya — the time-series store the devices already pay for — with
 * Supabase reduced to auth + snapshots + alert state.
 *
 * Request:  GET /api/telemetry?unit=21&key=variable_2&from=<s>&to=<s>&bucket=raw|5min|hourly
 * Response: { points: [{ datetime: ISO, value: number }] }
 *
 * For a configured diagnostic variable, bucket=diagnostics returns
 * { reports: [{ code, reports, lastReported }], nextTo } from raw reports.
 * Follow nextTo with the same from until it is null to read the full window.
 *
 * Auth:  Supabase session cookie (dashboard) or Authorization: Bearer JWT
 *        (tests/tools).
 * Authz: SELECT on unit_snapshots under the CALLER's JWT — RLS's owns_unit()
 *        answers "may this user see this unit" with zero duplicated logic.
 *        Admins see everything, customers only their device_owners rows.
 *
 * Caching: in-memory per-instance Map, populated only after authz passes.
 *        Deliberately NOT CDN-cached (s-maxage): Vercel's shared cache is
 *        keyed by URL and ignores cookies, so a cached hit would skip the
 *        ownership check entirely. Browser gets Cache-Control: private.
 *        Windows that ended in the past cache long (history never changes);
 *        live windows cache 60s.
 */
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  getAllVariables,
  getNodeId,
  getHistoricalData,
  getAggregatedData,
  identifierForUnit,
  type HistoricalPoint,
} from "@/lib/anedya";
import { filterValidReadings } from "@/lib/sensor-bounds";
import { isDiagnosticVariable, summarizeDiagnosticReports } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

const LIVE_TTL_MS = 60_000;
const PAST_TTL_MS = 6 * 3600_000;
const RAW_MAX_RANGE_S = 6 * 3600; // beyond this, force aggregation
const DIAGNOSTIC_PAGE_RANGE_S = 30 * 86400;
const RAW_PAGE_LIMIT = 10000;
const cache = new Map<string, { at: number; ttl: number; body: string }>();

function cacheGet(key: string): string | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > hit.ttl) {
    cache.delete(key);
    return null;
  }
  return hit.body;
}

function cacheSet(key: string, body: string, ttl: number) {
  if (cache.size > 500) {
    // crude LRU-ish trim: drop oldest fifth
    const entries = Array.from(cache.entries()).sort((a, b) => a[1].at - b[1].at);
    for (const [k] of entries.slice(0, 100)) cache.delete(k);
  }
  cache.set(key, { at: Date.now(), ttl, body });
}

function supabaseForRequest(req: NextRequest) {
  const bearer = req.headers.get("authorization");
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {}, // route handlers don't refresh sessions
      },
      ...(bearer ? { global: { headers: { Authorization: bearer } } } : {}),
    }
  );
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const unit = parseInt(p.get("unit") ?? "");
  const key = p.get("key") ?? "";
  const from = parseInt(p.get("from") ?? "");
  const to = parseInt(p.get("to") ?? "");
  const bucket = p.get("bucket") ?? "raw";

  const diagnosticHistory = bucket === "diagnostics";

  if (!Number.isFinite(unit) || !key || !Number.isFinite(from) || !Number.isFinite(to) ||
      to < from || (to === from && !diagnosticHistory)) {
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  }
  const variable = getAllVariables().find((v) => v.key === key);
  if (!variable) {
    return NextResponse.json({ error: "unknown unit or variable" }, { status: 404 });
  }
  if (diagnosticHistory && !isDiagnosticVariable(variable.name)) {
    return NextResponse.json({ error: "not a diagnostic variable" }, { status: 400 });
  }

  // ── auth + RLS-backed ownership ────────────────────────────────────────
  const supabase = supabaseForRequest(req);
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes?.user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { data: owned } = await supabase
    .from("unit_snapshots")
    .select("unit_number, node_id")
    .eq("unit_number", unit)
    .maybeSingle();
  if (!owned) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  // node_id comes from the snapshot row the sync wrote, so auto-discovered
  // units (not in NEXT_PUBLIC_NODES_ID) chart too. Env map is the fallback.
  const nodeId: string = (owned as any).node_id || getNodeId(unit);
  if (!nodeId) {
    return NextResponse.json({ error: "unknown unit or variable" }, { status: 404 });
  }

  // ── cached? ────────────────────────────────────────────────────────────
  const now = Math.floor(Date.now() / 1000);
  const isPast = to < now - 2 * 3600;
  const ttl = isPast ? PAST_TTL_MS : LIVE_TTL_MS;
  const cacheKey = `${unit}|${key}|${bucket}|${from}|${to}`;
  const hit = cacheGet(cacheKey);
  if (hit) {
    return new NextResponse(hit, {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=30",
        "X-Cache": "HIT",
      },
    });
  }

  // ── fetch from Anedya ──────────────────────────────────────────────────
  const identifier = identifierForUnit(unit, key);
  let body: string;
  try {
    if (diagnosticHistory) {
      // Numeric aggregates can manufacture diagnostic codes. Fetch a raw,
      // newest-first page and return only the per-code report summaries.
      // Subdivide long windows so each serverless request stays bounded.
      const pageFrom = Math.max(from, to - DIAGNOSTIC_PAGE_RANGE_S + 1);
      const points = await getHistoricalData(nodeId, identifier, pageFrom, Math.max(to, pageFrom + 1), {
        order: "desc",
        throwOnError: true,
      });
      const inWindow = points.filter((point) => {
        const timestamp = Math.floor(Date.parse(point.datetime) / 1000);
        return timestamp >= pageFrom && timestamp <= to;
      });
      if (points.length >= RAW_PAGE_LIMIT && inWindow.length === 0) {
        throw new Error("Diagnostic history page returned no valid timestamps");
      }
      const nextTo = points.length >= RAW_PAGE_LIMIT
        ? Math.floor(Date.parse(inWindow[0].datetime) / 1000) - 1
        : pageFrom - 1;
      body = JSON.stringify({
        reports: summarizeDiagnosticReports(inWindow),
        nextTo: nextTo >= from ? nextTo : null,
      });
    } else {
      let points: HistoricalPoint[];
      if (bucket === "raw" && to - from <= RAW_MAX_RANGE_S) {
        points = await getHistoricalData(nodeId, identifier, from, to);
      } else {
        const interval = bucket === "hourly" || to - from > 3 * 86400 ? 60 : 5;
        points = await getAggregatedData(nodeId, identifier, from, to, interval);
      }
      body = JSON.stringify({ points: filterValidReadings(points, variable.name) });
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: `anedya fetch failed: ${err?.message ?? "unknown"}` },
      { status: 502 }
    );
  }
  cacheSet(cacheKey, body, ttl);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, max-age=30",
      "X-Cache": "MISS",
    },
  });
}
