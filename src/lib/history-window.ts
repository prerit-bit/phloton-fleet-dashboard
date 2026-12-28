export type HistoryWindow = { from: number; to: number };

const IST_OFFSET_MS = (5 * 60 + 30) * 60_000;
const dateTimeInIst = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "medium",
});

export function recentHistoryWindow(seconds: number): HistoryWindow {
  const to = Math.floor(Date.now() / 1000);
  return { from: to - seconds, to };
}

// datetime-local values have no zone. Interpret the displayed wall time as IST.
export function toIstDateTimeInput(timestamp: number): string {
  return new Date(timestamp * 1000 + IST_OFFSET_MS).toISOString().slice(0, 19);
}

export function fromIstDateTimeInput(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return null;
  const timestamp = Date.parse(value + "+05:30") / 1000;
  return Number.isFinite(timestamp) && toIstDateTimeInput(timestamp).slice(0, value.length) === value
    ? timestamp
    : null;
}

export function formatHistoryWindow({ from, to }: HistoryWindow): string {
  return `${dateTimeInIst.format(from * 1000)} to ${dateTimeInIst.format(to * 1000)} IST`;
}

export function historyBucket({ from, to }: HistoryWindow): "raw" | "5min" | "hourly" {
  const seconds = to - from;
  if (seconds <= 3600) return "raw";
  return seconds <= 86400 ? "5min" : "hourly";
}

export function pointsInHistoryWindow<T extends { datetime: string }>(
  points: T[], { from, to }: HistoryWindow,
): T[] {
  return points.filter(({ datetime }) => {
    const timestamp = Date.parse(datetime);
    return timestamp >= from * 1000 && timestamp <= to * 1000;
  });
}
