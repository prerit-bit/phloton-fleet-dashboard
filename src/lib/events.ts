/**
 * Binary "event" variables (lid open/closed, battery charging/discharging)
 * drawn as shaded bands on the unit charts.
 *
 * Anedya variables (from POST /variables/list, 2026-12-10; meaning confirmed
 * by Prerit 2026-12-11):
 *   LID_STATUS      "LID OPEN"        1 = lid open,  0 = lid closed
 *   CHARGER_DETECT  "CHARGER DETECT"  1 = connector NOT connected (battery
 *                                         discharging), 0 = connected (charging)
 * CHARGER_DETECT is active-low, so its default has invert: true and the band
 * marks charging (value 0).
 * Both are sampled every ~5 s, and only on newer firmware; older units
 * return no data and simply get no markers.
 *
 * Optional override: NEXT_PUBLIC_EVENT_VARIABLES, JSON keyed by kind; each
 * value is an identifier or {"identifier": "...", "invert": bool}; invert
 * defaults to the built-in polarity above. Set a kind to "" to disable it.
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
  /** [startMs, endMs] spans where the state was "on" (lid open / charging). */
  intervals: [number, number][];
  /** state changes inside the window: on=true means opened / started charging. */
  transitions: { t: number; on: boolean }[];
}

const DEFAULTS: Record<EventKind, Omit<EventVariable, "kind">> = {
  lid: { identifier: "LID_STATUS", invert: false, label: "Lid", onLabel: "open", offLabel: "closed", color: "#F59E0B" },
  // 0 = charging, so the band (the "on" state) is drawn where the value is 0.
  charger: { identifier: "CHARGER_DETECT", invert: true, label: "Battery", onLabel: "charging", offLabel: "discharging", color: "#6366F1" },
};

export function getEventVariables(): EventVariable[] {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(process.env.NEXT_PUBLIC_EVENT_VARIABLES || "{}");
  } catch {
    raw = {};
  }
  const out: EventVariable[] = [];
  for (const kind of Object.keys(DEFAULTS) as EventKind[]) {
    const v = raw[kind];
    const identifier =
      v === undefined
        ? DEFAULTS[kind].identifier
        : typeof v === "string"
          ? v
          : typeof (v as any)?.identifier === "string" ? (v as any).identifier : "";
    if (!identifier) continue;
    const invert =
      typeof (v as any)?.invert === "boolean" ? (v as any).invert : DEFAULTS[kind].invert;
    out.push({ kind, ...DEFAULTS[kind], identifier, invert });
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
