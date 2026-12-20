import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAllVariables, getLatestData, getNodeId } from "@/lib/anedya";

export const dynamic = "force-dynamic";

// The firmware captures status every five seconds and uploads every ten
// minutes. Allow the existing 15-minute online window, then treat it as stale.
const STATUS_MAX_AGE_SECONDS = 15 * 60;

export async function GET(request: NextRequest) {
  const unit = Number(request.nextUrl.searchParams.get("unit"));
  if (!Number.isInteger(unit) || unit <= 0) {
    return NextResponse.json({ error: "bad unit" }, { status: 400 });
  }

  const supabase = createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  // The session's RLS policy determines which units the user can view.
  const { data: owned } = await supabase.from("unit_snapshots")
    .select("node_id, online")
    .eq("unit_number", unit)
    .maybeSingle();
  if (!owned) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const headers = { "Cache-Control": "private, no-store" };
  if (owned.online !== true) {
    return NextResponse.json({ active: false }, { headers });
  }

  const nodeId = owned.node_id || getNodeId(unit);
  if (!nodeId) {
    return NextResponse.json({ error: "unknown unit" }, { status: 404 });
  }

  const heatsinkStatus = getAllVariables().find((variable) =>
    variable.identifier.toLowerCase() === "hsfanstatus" ||
    /^(hs fan status|heat\s*sink (fan )?status)$/i.test(variable.name)
  );

  try {
    const latest = await getLatestData(nodeId, heatsinkStatus?.identifier || "HSFANstatus");
    const now = Date.now() / 1000;
    const timestamp = latest.timestamp;
    const fresh = typeof timestamp === "number" &&
      Number.isFinite(timestamp) && timestamp >= now - STATUS_MAX_AGE_SECONDS &&
      timestamp <= now + 30;

    // HSFANstatus is the reported heatsink-fan command (1 = on).
    const active = latest.isSuccess && latest.data === 1 && fresh;
    return NextResponse.json({ active }, { headers });
  } catch {
    return NextResponse.json({ active: false }, { headers, status: 502 });
  }
}
