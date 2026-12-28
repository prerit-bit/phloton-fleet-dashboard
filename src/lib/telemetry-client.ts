/**
 * Client-side bulk history fetch through /api/telemetry — feeds CSV export
 * and the report generator. Replaces getAllHistoricalDataFromSupabase.
 *
 * Fetches variables with bounded concurrency and selects the resolution
 * for the requested history window.
 */
import { getAllVariables, type HistoricalPoint } from "./anedya-config";
import { historyBucket, pointsInHistoryWindow } from "./history-window";

const POOL = 4;

export async function fetchAllHistoryViaApi(
  unitNumber: number,
  fromTime: number,
  toTime: number
): Promise<Record<string, HistoricalPoint[]>> {
  const vars = getAllVariables().filter(
    (v) => v.identifier !== "location" && v.identifier !== "deviceStatus"
  );
  const out: Record<string, HistoricalPoint[]> = {};

  const window = { from: fromTime, to: toTime };
  const bucket = historyBucket(window);
  let failed = 0;
  let cursor = 0;
  const lanes = Array.from({ length: Math.min(POOL, vars.length) }, async () => {
    while (cursor < vars.length) {
      const v = vars[cursor++];
      try {
        const res = await fetch(
          `/api/telemetry?unit=${unitNumber}&key=${v.key}` +
            `&from=${fromTime}&to=${toTime}&bucket=${bucket}`
        );
        if (!res.ok) throw new Error(`Telemetry request failed (${res.status})`);
        const points = pointsInHistoryWindow<HistoricalPoint>((await res.json()).points ?? [], window);
        if (points.length > 0) out[v.name] = points;
      } catch {
        failed++;
      }
    }
  });
  await Promise.all(lanes);
  if (failed > 0 && failed === vars.length) throw new Error("Unable to load telemetry");
  return out;
}
