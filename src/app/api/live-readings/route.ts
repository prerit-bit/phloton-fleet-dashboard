import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { apiPost, getAllVariables, getLatestData, getNodeId, type LatestDataResult } from "@/lib/anedya";
import { isLiveFresh, LIVE_KEY, parseLiveValue, type LiveResponse } from "@/lib/live-readings";
import { isValidReading } from "@/lib/sensor-bounds";

export const dynamic = "force-dynamic";

// The firmware captures status every five seconds and uploads every ten
// minutes. Use the 15-minute health window for the cooling indicator and
// the snapshot sync's two-hour stale-reading limit for temperature.
const STATUS_MAX_AGE_SECONDS = 15 * 60;
const TEMPERATURE_MAX_AGE_SECONDS = 2 * 60 * 60;
const FLEET_CONCURRENCY = 8;
const VALUESTORE_TIMEOUT_MS = 2500;

// Call only with a node ID selected by the caller's RLS policy. The result
// contains no session data, so authorized viewers can share a short cache.
const fetchLiveSnapshot = unstable_cache(async (nodeId: string) => {
  try {
    const data = await apiPost("/valuestore/getValue", {
      namespace: { scope: "node", id: nodeId },
      key: LIVE_KEY,
    }, VALUESTORE_TIMEOUT_MS);
    if (data?.success !== true || data.key !== LIVE_KEY || data.namespace?.scope !== "node" ||
        typeof data.namespace.id !== "string" || data.namespace.id.toLowerCase() !== nodeId.toLowerCase()) {
      return null;
    }
    return parseLiveValue(data.value);
  } catch {
    return null;
  }
}, ["phloton-live-v1"], { revalidate: 20 });

function privateJson(body: object) {
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}

function isFresh(sample: LatestDataResult | null, now: number, maxAge: number): boolean {
  const timestamp = sample?.timestamp;
  return sample?.isSuccess === true && typeof timestamp === "number" &&
    Number.isFinite(timestamp) && timestamp >= now - maxAge && timestamp <= now + 30;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const fleet = params.get("fleet") === "1" && !params.has("unit");
  const unit = Number(params.get("unit"));
  if (!fleet && (!Number.isInteger(unit) || unit <= 0)) {
    return NextResponse.json({ error: "bad unit" }, { status: 400 });
  }

  const supabase = createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  if (fleet) {
    const { data: owned, error } = await supabase.from("unit_snapshots")
      .select("unit_number, node_id")
      .order("unit_number");
    if (error || !owned) {
      return NextResponse.json({ error: "could not load units" }, { status: 503 });
    }
    const snapshots: Record<number, { nodeId: string; snapshot: NonNullable<LiveResponse["snapshot"]> }> = {};
    for (let i = 0; i < owned.length; i += FLEET_CONCURRENCY) {
      await Promise.all(owned.slice(i, i + FLEET_CONCURRENCY).map(async ({ unit_number, node_id }) => {
        const nodeId = node_id || getNodeId(unit_number);
        if (!nodeId) return;
        const snapshot = await fetchLiveSnapshot(nodeId);
        if (snapshot) snapshots[unit_number] = { nodeId, snapshot };
      }));
    }
    return privateJson({ snapshots });
  }

  // The session's RLS policy determines which units the user can view.
  const { data: owned } = await supabase.from("unit_snapshots")
    .select("node_id, online")
    .eq("unit_number", unit)
    .maybeSingle();
  if (!owned) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const nodeId = owned.node_id || getNodeId(unit);
  if (!nodeId) {
    return NextResponse.json({ error: "unknown unit" }, { status: 404 });
  }

  const snapshot = await fetchLiveSnapshot(nodeId);
  if (snapshot) {
    const fresh = isLiveFresh(snapshot);
    return privateJson({
      snapshot,
      ambientTemp: fresh ? snapshot.ambientTemp : null,
      coolingActive: fresh && snapshot.coolingActive,
    } satisfies LiveResponse);
  }

  const variables = getAllVariables();
  const ambientVariable = variables.find((variable) =>
    /^ambient(?:\s+(?:temperature|temp))?$/i.test(variable.name)
  ) ?? variables.find((variable) => variable.identifier.toLowerCase() === "pcbtemp");

  const heatsinkStatus = variables.find((variable) =>
    variable.identifier.toLowerCase() === "hsfanstatus" ||
    /^(hs fan status|heat\s*sink (fan )?status)$/i.test(variable.name)
  );

  // Phloton V4 publishes its ambient thermistor as PCBTemp. The legacy
  // unit_snapshots.ambient_temp column actually holds HeatSinkTemp.
  // Independent reads prevent a failure in one sensor hiding the other.
  const [ambientResult, statusResult] = await Promise.allSettled([
    getLatestData(nodeId, ambientVariable?.identifier || "PCBTemp"),
    owned.online === true
      ? getLatestData(nodeId, heatsinkStatus?.identifier || "HSFANstatus")
      : Promise.resolve(null),
  ]);
  const ambient = ambientResult.status === "fulfilled" ? ambientResult.value : null;
  const status = statusResult.status === "fulfilled" ? statusResult.value : null;
  const now = Date.now() / 1000;

  const ambientTemp = isFresh(ambient, now, TEMPERATURE_MAX_AGE_SECONDS) &&
    typeof ambient?.data === "number" && isValidReading("Ambient Temperature", ambient.data)
    ? ambient.data
    : null;

  // HSFANstatus is the reported heatsink-fan command (1 = on).
  const coolingActive = owned.online === true && isFresh(status, now, STATUS_MAX_AGE_SECONDS) &&
    status?.data === 1;

  return privateJson({ snapshot: null, ambientTemp, coolingActive } satisfies LiveResponse);
}
