/**
 * Lid / charger event bands for the unit charts.
 *
 * Request:  GET /api/events?unit=21&from=<s>&to=<s>
 * Response: { series: EventSeries[] }  (empty when NEXT_PUBLIC_EVENT_VARIABLES
 *           is unset — the charts then render exactly as before)
 *
 * Auth/authz mirror /api/telemetry: caller's Supabase JWT, ownership via RLS
 * on unit_snapshots. Windows up to 7 days use raw samples (exact edges);
 * longer windows use 10-min max buckets, so a band means "open/connected at
 * some point in that 10 minutes".
 */
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getNodeId, getHistoricalDataPaginated, getAggregatedData } from "@/lib/anedya";
import { getEventVariables, toIntervals, type EventSeries } from "@/lib/events";

export const dynamic = "force-dynamic";

const RAW_MAX_RANGE_S = 7 * 86400;
const AGG_MINS = 10;
const LIVE_TTL_MS = 60_000;
const PAST_TTL_MS = 6 * 3600_000;
const cache = new Map<string, { at: number; ttl: number; body: string }>();

function supabaseForRequest(req: NextRequest) {
  const bearer = req.headers.get("authorization");
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} },
      ...(bearer ? { global: { headers: { Authorization: bearer } } } : {}),
    }
  );
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const unit = parseInt(p.get("unit") ?? "");
  const from = parseInt(p.get("from") ?? "");
  const to = parseInt(p.get("to") ?? "");
  if (!Number.isFinite(unit) || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  }

  const vars = getEventVariables();
  if (vars.length === 0) return NextResponse.json({ series: [] });

  const supabase = supabaseForRequest(req);
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes?.user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { data: owned } = await supabase
    .from("unit_snapshots")
    .select("unit_number, node_id")
    .eq("unit_number", unit)
    .maybeSingle();
  if (!owned) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const nodeId: string = (owned as any).node_id || getNodeId(unit);
  if (!nodeId) return NextResponse.json({ error: "unknown unit" }, { status: 404 });

  const cacheKey = `${unit}|${from}|${to}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < hit.ttl) {
    return new NextResponse(hit.body, {
      headers: { "Content-Type": "application/json", "Cache-Control": "private, max-age=30", "X-Cache": "HIT" },
    });
  }

  const useRaw = to - from <= RAW_MAX_RANGE_S;
  let series: EventSeries[];
  try {
    series = await Promise.all(
      vars.map(async (v) => {
        const pts = useRaw
          ? await getHistoricalDataPaginated(nodeId, v.identifier, from, to)
          : await getAggregatedData(nodeId, v.identifier, from, to, AGG_MINS, v.invert ? "min" : "max");
        const samples = pts.map((x) => ({ ts: new Date(x.datetime).getTime(), value: Number(x.value) }));
        // Raw: a >30 min silence means the unit was offline. Aggregated: allow
        // one missing bucket before treating it as a gap.
        const maxGapMs = useRaw ? 30 * 60_000 : 2 * AGG_MINS * 60_000;
        const { intervals, transitions } = toIntervals(samples, v.invert, maxGapMs);
        // Aggregated buckets are stamped at bucket start: extend the last
        // bucket of each band to its end so short events stay visible.
        const ivs: [number, number][] = useRaw
          ? intervals
          : intervals.map(([s, e]) => [s, e + AGG_MINS * 60_000]);
        return {
          kind: v.kind,
          label: v.label,
          onLabel: v.onLabel,
          offLabel: v.offLabel,
          color: v.color,
          intervals: ivs,
          transitions,
        };
      })
    );
  } catch (err: any) {
    return NextResponse.json({ error: `anedya fetch failed: ${err?.message ?? "unknown"}` }, { status: 502 });
  }

  const body = JSON.stringify({ series });
  if (cache.size > 300) cache.clear();
  const isPast = to < Math.floor(Date.now() / 1000) - 2 * 3600;
  cache.set(cacheKey, { at: Date.now(), ttl: isPast ? PAST_TTL_MS : LIVE_TTL_MS, body });
  return new NextResponse(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "private, max-age=30", "X-Cache": "MISS" },
  });
}
