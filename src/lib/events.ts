/**
 * Binary "event" variables (lid open/closed, charger connected/disconnected)
 * drawn as shaded bands on the unit charts.
 *
 * Config: NEXT_PUBLIC_EVENT_VARIABLES, JSON keyed by event kind. Each value is
 * either the Anedya variable identifier, or an object:
 *   {"lid":"LIDSTATUS","charger":{"identifier":"CHGSTATUS","invert":true}}
 * `invert` flips the polarity when the firmware reports 0 = open/connected.
 * Unconfigured kinds are simply not drawn.
 */

export type EventKind = "lid" | "charger";

export interface EventVariable {
  kind: EventKind;
  identifier: string;
  invert: boolean;
  label: string;
  onLabel: string;
  offLabel: string;
  color: string;
}

export interface EventSeries {
  kind: EventKind;
  label: string;
  onLabel: string;
  offLabel: string;
  color: string;
  /** [startMs, endMs] spans where the state was "on" (open / connected). */
  intervals: [number, number][];
  /** state changes inside the window: on=true means opened/connected. */
  transitions: { t: number; on: boolean }[];
}

const DEFAULTS: Record<EventKind, Omit<EventVariable, "identifier" | "invert" | "kind">> = {
  lid: { label: "Lid", onLabel: "open", offLabel: "closed", color: "#F59E0B" },
  charger: { label: "Charger", onLabel: "connected", offLabel: "disconnected", color: "#6366F1" },
};

export function getEventVariables(): EventVariable[] {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(process.env.NEXT_PUBLIC_EVENT_VARIABLES || "{}");
  } catch {
    return [];
  }
  const out: EventVariable[] = [];
  for (const kind of Object.keys(DEFAULTS) as EventKind[]) {
    const v = raw[kind];
    const identifier =
      typeof v === "string" ? v : typeof (v as any)?.identifier === "string" ? (v as any).identifier : "";
    if (!identifier) continue;
    out.push({ kind, identifier, invert: !!(v as any)?.invert, ...DEFAULTS[kind] });
  }
  return out;
}

/**
 * Turn a time-ordered series of 0/1 samples into "on" intervals.
 * A gap longer than maxGapMs (unit offline) closes an open interval at the
 * last "on" sample rather than shading straight through missing data.
 */
export function toIntervals(
  points: { ts: number; value: number }[],
  invert: boolean,
  maxGapMs: number
): Pick<EventSeries, "intervals" | "transitions"> {
  const intervals: [number, number][] = [];
  const transitions: { t: number; on: boolean }[] = [];
  let start: number | null = null;
  let lastTs: number | null = null;
  let prevOn: boolean | null = null;

  for (const p of points) {
    if (!Number.isFinite(p.value)) continue;
    const on = invert ? p.value < 0.5 : p.value >= 0.5;
    const gap = lastTs != null && p.ts - lastTs > maxGapMs;

    if (gap && start != null) {
      intervals.push([start, lastTs!]);
      start = null;
    }
    if (prevOn != null && !gap && on !== prevOn) transitions.push({ t: p.ts, on });
    if (on && start == null) start = p.ts;
    if (!on && start != null) {
      intervals.push([start, p.ts]);
      start = null;
    }
    prevOn = on;
    lastTs = p.ts;
  }
  if (start != null && lastTs != null) intervals.push([start, lastTs]);
  return { intervals, transitions };
}
