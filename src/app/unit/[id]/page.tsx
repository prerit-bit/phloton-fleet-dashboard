"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, type CSSProperties } from "react";
import { Layers, ZoomIn, ZoomOut } from "lucide-react";
import { useParams } from "next/navigation";
import LiveReadings, { ambientColor } from "@/components/LiveReadings";
import DiagnosticBadge from "@/components/DiagnosticBadge";
import DiagnosticHistory from "@/components/DiagnosticHistory";
import FirmwareBadge from "@/components/FirmwareBadge";
import HistoryWindowDialog from "@/components/HistoryWindowDialog";
import { isDiagnosticVariable } from "@/lib/diagnostics";
import {
  getAllVariables,
  type UnitSnapshot,
} from "@/lib/anedya-config";
import {
  getUnitSnapshotFromSupabase,
  type ChartPoint,
} from "@/lib/supabase-data";
import { fetchAllHistoryViaApi } from "@/lib/telemetry-client";
import {
  formatHistoryWindow,
  historyBucket,
  pointsInHistoryWindow,
  recentHistoryWindow,
  toIstDateTimeInput,
  type HistoryWindow,
} from "@/lib/history-window";
import { buildCsvFromHistory, downloadFile, generateUnitReport } from "@/lib/export";
import { sanitizeChartPoints } from "@/lib/sensor-bounds";
import { isLiveFresh, latestLive, liveFlaskTemperature, type LiveResponse } from "@/lib/live-readings";
import { getEventVariables, type EventKind, type EventSeries } from "@/lib/events";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  ComposedChart,
  Line,
  ReferenceLine,
  ReferenceArea,
} from "recharts";

const REFRESH_INTERVAL = 30_000;
const EVENT_MARKERS = getEventVariables();

const RANGE_SECONDS = {
  "1h": 3600,
  "6h": 21600,
  "12h": 43200,
  "24h": 86400,
  "7d": 604800,
  "30d": 2592000,
  "all": 365 * 86400,
} as const;

type Preset = keyof typeof RANGE_SECONDS;
type TimeRange = Preset | "custom";

const RANGE_LABELS: Record<Preset, string> = {
  "1h": "1 Hour", "6h": "6 Hours", "12h": "12 Hours", "24h": "24 Hours",
  "7d": "7 Days", "30d": "30 Days", "all": "Lifetime",
};

const RANGE_DIALOG_LABELS = {
  chart: { title: "Chart date range", confirm: "Apply range" },
  csv: { title: "CSV date range", confirm: "Download CSV" },
  pdf: { title: "PDF report date range", confirm: "Generate report" },
} as const;

const CHART_COLORS = [
  "#00C9A7", "#3B82F6", "#F59E0B", "#8B5CF6", "#EF4444",
  "#EC4899", "#14B8A6", "#F97316", "#6366F1", "#10B981",
  "#06B6D4", "#D946EF", "#84CC16", "#0EA5E9", "#A855F7",
  "#E11D48", "#059669", "#7C3AED", "#DC2626", "#2563EB",
];

// ─── Format helpers ───────────────────────────────────────────────────────────

function formatChartTime(iso: string, range: TimeRange, durationMs: number): string {
  const d = new Date(iso);
  if (range === "1h" || range === "6h" || range === "12h" || range === "24h") {
    return d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  }
  if (range === "7d" || (range === "custom" && durationMs <= 7 * 86400_000)) {
    return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }) +
      " " + d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "2-digit" });
}

function formatTooltipTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", year: "numeric" })
    + "  " + d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// Per-variable physical bounds + envelope-band sanitiser live in
// src/lib/sensor-bounds.ts so the sync layer applies the same rules.

// ─── Variable chart component ─────────────────────────────────────────────────

function eventStateAt(series: EventSeries[], ts: number) {
  return series.map((s) => ({
    s,
    on: s.intervals.some(([a, b]) => ts >= a && ts <= b),
  }));
}

type ChartSeries = {
  name: string;
  points: ChartPoint[];
  color: string;
  unitLabel?: string;
};

type PlotPoint = {
  ts: number;
  value?: number;
  band?: [number, number] | null;
  readings?: Record<string, number>;
};

function VariableChart({ series, timeRange, fromMs, toMs, events, expanded, onToggleExpand }: {
  series: ChartSeries[];
  timeRange: TimeRange;
  fromMs: number;
  toMs: number;
  events: EventSeries[];
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const combined = series.length > 1;
  const [first] = series;
  const name = combined ? "Combined variables" : first.name;
  const data = useMemo(() => {
    if (!combined) {
      return first.points.map((point): PlotPoint => ({
        ts: new Date(point.datetime).getTime(),
        value: point.value,
        band: typeof point.min === "number" && typeof point.max === "number"
          ? [point.min, point.max]
          : null,
      }));
    }

    // Keep each reading at its original timestamp, including when sensors sample at different times.
    const timeline = new Map<number, Record<string, number>>();
    for (const { name, points } of series) {
      for (const point of points) {
        const ts = new Date(point.datetime).getTime();
        const readings = timeline.get(ts) ?? {};
        readings[name] = point.value;
        timeline.set(ts, readings);
      }
    }
    return Array.from(timeline, ([ts, readings]): PlotPoint => ({ ts, readings }))
      .sort((a, b) => a.ts - b.ts);
  }, [combined, first, series]);

  const axes = Array.from(new Set(series.map((item) => item.unitLabel || item.name)));
  const showBand = data.some((point) => Array.isArray(point.band));
  // Short events need a minimum width to remain visible at long time ranges.
  const minW = (toMs - fromMs) * 0.004;
  const durationMs = toMs - fromMs;
  const needsAngle = timeRange === "7d" || timeRange === "30d" || timeRange === "all" ||
    (timeRange === "custom" && durationMs > 86400_000);
  const gradientId = `grad-${name.replace(/\s+/g, "-")}`;
  const { color, unitLabel } = first;

  return (
    <div className={`rounded-xl border border-navy-100 bg-surface p-5 shadow-sm ${expanded ? "unit-chart-expanded" : ""} ${combined ? "unit-chart-combined" : ""}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {!combined && <div className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />}
          <h3 className="text-sm font-semibold text-navy-800">{name}</h3>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[10px] text-navy-200">
            {combined ? `${series.length} variables` : `${data.length.toLocaleString()} points`}
          </span>
          <button
            type="button"
            aria-label={`Enlarge ${name} chart`}
            aria-pressed={expanded}
            title={expanded ? "Restore chart size" : "Enlarge chart"}
            onClick={onToggleExpand}
            className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors focus-visible:outline-teal-500 sm:h-8 sm:w-8 ${expanded
              ? "border-teal-200 bg-teal-50 text-teal-800"
              : "border-navy-100 text-navy-200 hover:bg-navy-50 hover:text-navy-800"}`}
          >
            {expanded ? <ZoomOut size={16} aria-hidden="true" /> : <ZoomIn size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {combined && (
        <ul aria-label="Chart legend" className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-navy-700">
          {series.map((item) => (
            <li key={item.name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: item.color }} />
              <span>{item.name}{item.unitLabel ? ` (${item.unitLabel})` : ""}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="unit-chart-plot">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--ph-navy-100))" />
              <XAxis
                dataKey="ts"
                type="number"
                scale="time"
                domain={[fromMs, toMs]}
                tickFormatter={(v: number) =>
                  formatChartTime(new Date(v).toISOString(), timeRange, durationMs)
                }
                tick={{ fontSize: 9, fill: "rgb(var(--ph-navy-200))" }}
                interval="preserveStartEnd"
                angle={needsAngle ? -35 : 0}
                textAnchor={needsAngle ? "end" : "middle"}
                height={needsAngle ? 50 : 30}
              />
              {axes.map((axis, index) => {
                const unit = series.find((item) => item.unitLabel === axis)?.unitLabel;
                return (
                  <YAxis
                    key={axis}
                    yAxisId={index}
                    orientation={index % 2 ? "right" : "left"}
                    hide={index > 1}
                    tick={{ fontSize: 10, fill: "rgb(var(--ph-navy-200))" }}
                    tickFormatter={combined && unit ? (v: number) => `${v}${unit === "%" ? "" : " "}${unit}` : undefined}
                    domain={["auto", "auto"]}
                    width={combined ? 57 : 45}
                  />
                );
              })}
              <Tooltip
                content={({ active, payload }) => {
                  const d: PlotPoint | undefined = payload?.[0]?.payload;
                  if (!active || !d) return null;
                  return (
                    <div className="rounded-lg border border-navy-100 bg-surface px-3 py-2 shadow-lg min-w-[200px]">
                      <p className="text-[10px] text-navy-200 mb-0.5">{formatTooltipTime(new Date(d.ts).toISOString())}</p>
                      {combined ? (
                        <ul className="space-y-1 text-xs text-navy-800">
                          {series.map((item) => {
                            const value = d.readings?.[item.name];
                            if (value === undefined) return null;
                            return (
                              <li key={item.name} className="flex items-center justify-between gap-3">
                                <span className="flex items-center gap-1.5">
                                  <span aria-hidden="true" className="h-0.5 w-3 shrink-0" style={{ background: item.color }} />
                                  {item.name}
                                </span>
                                <strong className="whitespace-nowrap">{value.toFixed(2)} {item.unitLabel}</strong>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-base font-bold text-navy-800">
                          {typeof d.value === "number" ? d.value.toFixed(2) : "--"}
                          {unitLabel && <span className="ml-1 text-xs font-normal text-navy-200">{unitLabel}</span>}
                        </p>
                      )}
                      {events.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-x-3 text-[10px]">
                          {eventStateAt(events, d.ts).map(({ s, on }) => (
                            <span key={s.kind} style={{ color: on ? s.color : "rgb(var(--ph-navy-200))" }}>
                              {s.label} {on ? s.onLabel : s.offLabel}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }}
                cursor={{ stroke: combined ? "rgb(var(--ph-navy-200))" : color, strokeWidth: 1, strokeDasharray: "4 4" }}
              />
              {events.flatMap((ev) =>
                ev.intervals.map(([a, b], i) => {
                  const pad = b - a < minW ? (minW - (b - a)) / 2 : 0;
                  return (
                    <ReferenceArea key={`${ev.kind}-a${i}`}
                      x1={Math.max(fromMs, a - pad)} x2={Math.min(toMs, b + pad)}
                      fill={ev.color} fillOpacity={0.13} stroke="none" ifOverflow="hidden" />
                  );
                })
              )}
              {events.flatMap((ev) =>
                // Edge markers only when they won't turn into a solid wall.
                ev.transitions.length > 60 ? [] :
                ev.transitions.map((tr, i) => (
                  <ReferenceLine key={`${ev.kind}-t${i}`} x={tr.t} stroke={ev.color}
                    strokeWidth={1} strokeDasharray={tr.on ? undefined : "3 3"} ifOverflow="hidden" />
                ))
              )}
              {!combined && VAR_REFLINES[first.name]?.map((rl, i) => (
                <ReferenceLine key={i} y={rl.y} stroke={rl.color} strokeDasharray="6 3" strokeWidth={1}
                  label={{ value: rl.label, position: "left", fontSize: 9, fill: rl.color }} />
              ))}
              {showBand && (
                <Area
                  type="monotone"
                  dataKey="band"
                  stroke="none"
                  fill={color}
                  fillOpacity={0.12}
                  isAnimationActive={false}
                  activeDot={false}
                />
              )}
              {combined ? series.map((item) => (
                <Line
                  key={item.name}
                  name={item.name}
                  yAxisId={axes.indexOf(item.unitLabel || item.name)}
                  dataKey={(point: PlotPoint) => point.readings?.[item.name] ?? null}
                  type="linear"
                  stroke={item.color}
                  strokeWidth={1.75}
                  dot={item.points.length === 1 ? { r: 3, fill: item.color } : false}
                  connectNulls
                  isAnimationActive={false}
                />
              )) : (
                <Area type="monotone" dataKey="value" stroke={color} fill={`url(#${gradientId})`}
                  strokeWidth={1.5} dot={false} isAnimationActive={false}
                  activeDot={{ r: 4, stroke: color, strokeWidth: 2, fill: "rgb(var(--ph-surface))" }} />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-navy-200">No data available</div>
        )}
      </div>
    </div>
  );
}

// ─── Available variables (excluding non-numeric) ──────────────────────────────

const AVAILABLE_VARS = getAllVariables().filter(
  (v) => v.identifier !== "location" && v.identifier !== "deviceStatus"
);

// Variable units for display
const VAR_UNITS: Record<string, string> = {
  "Battery SoC": "%",
  "Battery Voltage": "V",
  "Flask Avg Temperature": "°C",
  "Heat Sink Temperature": "°C",
  "Fault Status": "",
  "TEC Current": "A",
  "HS Fan Current": "A",
  "CS Fan Current": "A",
  "PCB Temperature": "°C",
  "Flask Top Temperature": "°C",
  "Cold Sink Temperature": "°C",
  "Flask Down Temperature": "°C",
  "TEC Status": "",
  "HS Fan Status": "",
  "CS Fan Status": "",
  "TEC DutyCycle": "",
  "HS Fan DutyCycle": "",
  "CS Fan DutyCycle": "",
  "Battery Current": "A",
};

// Reference lines per variable
const VAR_REFLINES: Record<string, { y: number; label: string; color: string }[]> = {
  "Flask Avg Temperature": [{ y: 2, label: "2°C", color: "#00C9A7" }, { y: 8, label: "8°C", color: "#00C9A7" }],
  "Flask Top Temperature": [{ y: 2, label: "2°C", color: "#00C9A7" }, { y: 8, label: "8°C", color: "#00C9A7" }],
  "Flask Down Temperature": [{ y: 2, label: "2°C", color: "#00C9A7" }, { y: 8, label: "8°C", color: "#00C9A7" }],
  "Battery SoC": [{ y: 20, label: "20%", color: "#F59E0B" }],
};

// Default selected variables
const DEFAULT_SELECTED = ["Battery SoC", "Flask Avg Temperature"];
const COMBINED_CHART_ID = "combined-variables";

function variableLabel(name: string): string {
  return isDiagnosticVariable(name) ? "Diagnostic Code" : name;
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function UnitDetailPage() {
  const params = useParams();
  const unitNumber = parseInt(params.id as string);

  const [unit, setUnit] = useState<UnitSnapshot | null>(null);
  const [liveReadings, setLiveReadings] = useState<(LiveResponse & {
    unitNumber: number;
    nodeId: string;
  }) | null>(null);
  const [liveNow, setLiveNow] = useState(Date.now);
  const hasUnitSnapshot = unit?.unitNumber === unitNumber;
  const nodeId = hasUnitSnapshot ? unit.nodeId : "";
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [{ timeRange, chartWindow }, setChartPeriod] = useState<{ timeRange: TimeRange; chartWindow: HistoryWindow }>(
    () => ({ timeRange: "24h", chartWindow: recentHistoryWindow(RANGE_SECONDS["24h"]) })
  );
  const [rangeDialog, setRangeDialog] = useState<keyof typeof RANGE_DIALOG_LABELS | null>(null);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [exportMessage, setExportMessage] = useState("");

  // Variable selection & data
  const [selectedVars, setSelectedVars] = useState<string[]>(DEFAULT_SELECTED);
  const [combineCharts, setCombineCharts] = useState(false);
  const [expandedCharts, setExpandedCharts] = useState<string[]>([]);
  const chartGridRef = useRef<HTMLDivElement>(null);
  const previousChartPositions = useRef<{ tile: Element; bounds: DOMRect }[]>([]);
  const [varData, setVarData] = useState<Record<string, ChartPoint[]>>({});
  const [chartLoading, setChartLoading] = useState(false);
  const [showVarPicker, setShowVarPicker] = useState(false);
  const [eventSeries, setEventSeries] = useState<EventSeries[]>([]);
  const [hiddenEvents, setHiddenEvents] = useState<EventKind[]>([]);

  // Fetch unit snapshot from Supabase only. RLS returns nothing for a unit
  // the signed-in user does not own — that is the per-user ownership guard.
  const fetchSnapshot = useCallback(async () => {
    try {
      const snapshot = await getUnitSnapshotFromSupabase(unitNumber);
      setUnit(snapshot);
      setAccessDenied(!snapshot);
      return snapshot;
    } catch (err) {
      console.error("Failed to fetch unit data:", err);
      setAccessDenied(true);
      return null;
    } finally {
      setLoading(false);
    }
  }, [unitNumber]);

  useEffect(() => {
    void fetchSnapshot();
    const interval = setInterval(fetchSnapshot, REFRESH_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchSnapshot]);

  // All chart data and markers use the same requested window.
  useEffect(() => {
    if (!hasUnitSnapshot) return;
    const controller = new AbortController();
    const { signal } = controller;
    const { from, to } = chartWindow;
    const query = `unit=${unitNumber}&from=${from}&to=${to}`;
    const bucket = historyBucket(chartWindow);

    setChartLoading(true);
    setEventSeries([]);

    const events = fetch(`/api/events?${query}`, { signal })
      .then((response) => response.ok ? response.json() : { series: [] })
      .then((result) => (result.series ?? []) as EventSeries[])
      .catch(() => [] as EventSeries[]);

    async function loadHistory() {
      const chartVariables = AVAILABLE_VARS.filter(
        ({ name }) => selectedVars.includes(name) && !isDiagnosticVariable(name)
      );
      const results = await Promise.all(chartVariables.map(async ({ key, name }) => {
        let data: ChartPoint[] = [];
        try {
          const response = await fetch(
            `/api/telemetry?${query}&key=${encodeURIComponent(key)}&bucket=${bucket}`,
            { signal }
          );
          if (response.ok) data = (await response.json()).points ?? [];
          else console.error(`telemetry ${name}: HTTP ${response.status}`);
        } catch (err) {
          if (!signal.aborted) console.error(`telemetry ${name}:`, err);
        }
        data = sanitizeChartPoints(pointsInHistoryWindow(data, chartWindow), name);

        if (data.length > 4000) {
          const step = Math.ceil(data.length / 4000);
          data = data.filter((_, i) => i % step === 0 || i === data.length - 1);
        }
        return [name, data] as const;
      }));

      const markers = await events;
      if (signal.aborted) return;
      setVarData(Object.fromEntries(results));
      setEventSeries(markers);
      setChartLoading(false);
    }

    void loadHistory().catch((err) => {
      if (signal.aborted) return;
      console.error("Failed to fetch chart data:", err);
      setVarData({});
      setChartLoading(false);
    });
    return () => controller.abort();
  }, [chartWindow, hasUnitSnapshot, selectedVars, unitNumber]);

  // Poll the node's current readings independently of the selected history window.
  useEffect(() => {
    setLiveReadings(null);
    if (!hasUnitSnapshot) return;

    let request: AbortController | null = null;
    const refreshLiveReadings = async () => {
      setLiveNow(Date.now());
      request?.abort();
      const controller = new AbortController();
      request = controller;

      try {
        const response = await fetch("/api/live-readings?unit=" + unitNumber, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          if (!controller.signal.aborted && (response.status === 401 || response.status === 403)) {
            setLiveReadings(null);
          }
          return;
        }
        const result: LiveResponse = await response.json();
        if (!controller.signal.aborted) {
          setLiveReadings((previous) => ({
            ...result,
            unitNumber,
            nodeId,
            snapshot: latestLive(
              previous?.nodeId === nodeId && previous.unitNumber === unitNumber ? previous.snapshot : null,
              result.snapshot,
            ),
          }));
        }
      } catch {
        // Keep the last accepted capture. Its age still determines freshness.
      }
    };

    void refreshLiveReadings();
    const timer = setInterval(refreshLiveReadings, REFRESH_INTERVAL);
    return () => {
      clearInterval(timer);
      request?.abort();
    };
  }, [hasUnitSnapshot, nodeId, unitNumber]);

  async function exportHistory(format: "csv" | "pdf", period: HistoryWindow) {
    if (!unit || exporting !== null) return;
    setExportMessage("");

    // Open the report from the submit gesture so browser popup blockers allow it.
    const printWindow = format === "pdf" ? window.open("", "_blank") : null;
    if (format === "pdf" && !printWindow) {
      setExportMessage("Allow pop-ups for this site to generate the PDF report.");
      return;
    }
    if (printWindow) {
      printWindow.document.title = "Preparing Phloton report";
      printWindow.document.body.textContent = "Loading telemetry for the selected period?";
    }

    setExporting(format);
    try {
      const data = await fetchAllHistoryViaApi(unitNumber, period.from, period.to);
      if (Object.keys(data).length === 0) {
        printWindow?.close();
        setExportMessage("No telemetry is available in the selected period.");
        return;
      }
      if (format === "csv") {
        const start = toIstDateTimeInput(period.from).replace(/:/g, "-");
        const end = toIstDateTimeInput(period.to).replace(/:/g, "-");
        downloadFile(buildCsvFromHistory(data, unitNumber), `phloton_unit_${unitNumber}_${start}_to_${end}_IST.csv`);
      } else if (printWindow && !printWindow.closed) {
        generateUnitReport(unit, data, period, printWindow);
      }
    } catch (err) {
      printWindow?.close();
      console.error("Telemetry export failed:", err);
      setExportMessage("Could not export telemetry. Try again.");
    } finally {
      setExporting(null);
    }
  }

  function toggleChartExpansion(name: string) {
    const grid = chartGridRef.current;
    previousChartPositions.current = grid && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? Array.from(grid.children, (tile) => ({ tile, bounds: tile.getBoundingClientRect() }))
      : [];
    setExpandedCharts((current) =>
      current.includes(name) ? current.filter((chart) => chart !== name) : [...current, name]
    );
  }

  // Let the browser reflow the tiles, then animate each one from its old
  // position and size. The chart layout itself stays at its final dimensions.
  useLayoutEffect(() => {
    const previous = previousChartPositions.current;
    previousChartPositions.current = [];
    const animations: Animation[] = [];
    for (const { tile, bounds } of previous) {
      if (!tile.isConnected || typeof tile.animate !== "function") continue;
      const next = tile.getBoundingClientRect();
      if (!next.width || !next.height || !bounds.width || !bounds.height) continue;
      const x = bounds.left - next.left;
      const y = bounds.top - next.top;
      if (Math.abs(x) + Math.abs(y) + Math.abs(bounds.width - next.width) + Math.abs(bounds.height - next.height) < 1) continue;

      animations.push(tile.animate([
        { transformOrigin: "top left", transform: `translate(${x}px, ${y}px) scale(${bounds.width / next.width}, ${bounds.height / next.height})` },
        { transformOrigin: "top left", transform: "none" },
      ], {
        duration: 200,
        easing: "cubic-bezier(0.2, 0.72, 0.3, 1)",
      }));
    }
    return () => animations.forEach((animation) => animation.cancel());
  }, [expandedCharts]);

  const toggleVar = (varName: string) => {
    setSelectedVars((prev) =>
      prev.includes(varName) ? prev.filter((v) => v !== varName) : [...prev, varName]
    );
  };

  const selectedCharts = useMemo(() => selectedVars.filter((name) => !isDiagnosticVariable(name)).map((name): ChartSeries => {
    const index = AVAILABLE_VARS.findIndex((variable) => variable.name === name);
    return {
      name,
      points: varData[name] ?? [],
      color: CHART_COLORS[Math.max(index, 0) % CHART_COLORS.length],
      unitLabel: VAR_UNITS[name],
    };
  }), [selectedVars, varData]);
  const canCombine = selectedCharts.length >= 2;
  const combining = canCombine && combineCharts;
  const visibleEvents = eventSeries.filter((event) => !hiddenEvents.includes(event.kind));
  const chartGroups = useMemo(() => combining ? [selectedCharts] : selectedCharts.map((chart) => [chart]),
    [combining, selectedCharts]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-500" />
          <p className="text-sm text-navy-200">Loading unit data...</p>
        </div>
      </div>
    );
  }

  if (accessDenied || !unit) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="max-w-md rounded-2xl border border-navy-100 bg-surface p-10 text-center">
          <h1 className="text-lg font-bold text-navy-800">
            Unit {Number.isNaN(unitNumber) ? "" : unitNumber} not available
          </h1>
          <p className="mt-2 text-sm text-navy-200">
            This unit isn’t assigned to your account, or it doesn’t exist.
            If you believe this is a mistake, contact{" "}
            <a
              href="mailto:prerit@phloton.com"
              className="text-teal-600 hover:underline"
            >
              prerit@phloton.com
            </a>
            .
          </p>
          <a
            href="/"
            className="mt-6 inline-block rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-600"
          >
            Back to your devices
          </a>
        </div>
      </div>
    );
  }

  const currentLiveReadings = liveReadings?.unitNumber === unitNumber && liveReadings.nodeId === nodeId
    ? liveReadings : null;
  const snapshot = currentLiveReadings?.snapshot ?? null;
  const fresh = snapshot !== null && isLiveFresh(snapshot, liveNow);
  const online = fresh || unit.online === true;
  const currentAmbient = snapshot
    ? fresh ? snapshot.ambientTemp : null
    : currentLiveReadings?.ambientTemp ?? null;
  const currentUnitReadings = snapshot ? {
    flaskTemp: fresh ? liveFlaskTemperature(snapshot, unitNumber) : null,
    batterySoC: fresh ? snapshot.batterySoC : null,
    batteryVoltage: fresh ? snapshot.batteryVoltage : null,
  } : unit;
  const rangeLabel = timeRange === "custom" ? formatHistoryWindow(chartWindow) : RANGE_LABELS[timeRange];

  return (
    <div className="space-y-6">
      <div className="unit-hero space-y-6"
        style={{ "--ambient-color": ambientColor(currentAmbient) } as CSSProperties}>
        {/* Back + Header + Actions */}
        <div className="unit-hero-header flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <a href="/" className="flex h-9 w-9 items-center justify-center rounded-lg border border-navy-100 bg-surface text-navy-200 transition hover:bg-navy-50">
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </a>
            <div>
              <h1 className="text-2xl font-bold text-navy-800">Phloton Unit {unitNumber}</h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <div className={`h-2 w-2 rounded-full ${online ? "bg-emerald-400" : "bg-red-400"}`} />
                <span className="text-sm text-navy-200">{online ? "Online" : "Offline"}</span>
                <DiagnosticBadge value={snapshot ? (fresh ? snapshot.faultStatus : null) : unit.faultStatus} />
                {snapshot?.firmware ? (
                  <FirmwareBadge key={snapshot.firmware.sha256} firmware={snapshot.firmware}
                    capturedAtMs={snapshot.capturedAtMs} />
                ) : <span className="text-xs text-navy-400">Firmware unavailable</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setRangeDialog("csv")} disabled={exporting !== null}
              className="flex items-center gap-1.5 rounded-lg border border-navy-100 bg-surface px-3 py-2 text-xs font-medium text-navy-800 shadow-sm transition hover:bg-navy-50 disabled:opacity-50">
              {exporting === "csv" ? <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-teal-200 border-t-teal-500" /> :
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>}
              {exporting === "csv" ? "Exporting..." : "Download CSV"}
            </button>
            <button onClick={() => setRangeDialog("pdf")} disabled={exporting !== null}
              className="flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-teal-600 disabled:opacity-50">
              {exporting === "pdf" ? <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> :
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>}
              {exporting === "pdf" ? "Generating..." : "PDF Report"}
            </button>
          </div>
        </div>

        <div className="unit-readings-banner">
          <LiveReadings
            unit={currentUnitReadings}
            ambientTemp={currentAmbient}
            coolingActive={online && (snapshot ? fresh && snapshot.coolingActive : currentLiveReadings?.coolingActive === true)}
          />
          {snapshot && (
            <p className="mt-2 text-xs text-navy-200">
              {fresh ? "Captured " : "Stale readings · last captured "}
              <time dateTime={new Date(snapshot.capturedAtMs).toISOString()}>
                {new Date(snapshot.capturedAtMs).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium",
                })} IST
              </time>
              {fresh && snapshot.backfill && ` · ${snapshot.pendingRecords.toLocaleString("en-IN")} historical samples pending`}
            </p>
          )}
        </div>
      </div>

      {exportMessage && <p role="status" className="text-sm text-navy-700">{exportMessage}</p>}

      {rangeDialog && (
        <HistoryWindowDialog
          title={RANGE_DIALOG_LABELS[rangeDialog].title}
          confirmLabel={RANGE_DIALOG_LABELS[rangeDialog].confirm}
          initialWindow={chartWindow}
          onCancel={() => setRangeDialog(null)}
          onConfirm={(period) => {
            if (rangeDialog === "chart") {
              setChartPeriod({ timeRange: "custom", chartWindow: period });
            } else {
              void exportHistory(rangeDialog, period);
            }
            setRangeDialog(null);
          }}
        />
      )}

      {/* Time range + Variable selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(["1h", "6h", "12h", "24h", "7d", "30d", "all"] as const).map((range) => (
            <button key={range}
              type="button"
              aria-pressed={timeRange === range}
              onClick={() => setChartPeriod({ timeRange: range, chartWindow: recentHistoryWindow(RANGE_SECONDS[range]) })}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                timeRange === range ? "bg-teal-500 text-white" : "bg-surface text-navy-200 border border-navy-100 hover:bg-navy-50"
              }`}>
              {range === "all" ? "All" : range.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-pressed={timeRange === "custom"}
            onClick={() => setRangeDialog("chart")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${timeRange === "custom"
              ? "bg-teal-500 text-white"
              : "border border-navy-100 bg-surface text-navy-200 hover:bg-navy-50"}`}
          >
            Custom range
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] text-navy-200">{rangeLabel}</span>
          <button
            onClick={() => setShowVarPicker(!showVarPicker)}
            className="flex items-center gap-1.5 rounded-lg border border-navy-100 bg-surface px-3 py-1.5 text-xs font-medium text-navy-800 shadow-sm transition hover:bg-navy-50"
          >
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
            Variables ({selectedVars.length})
          </button>
          <button
            type="button"
            aria-pressed={combining}
            disabled={!canCombine}
            title={canCombine ? "Toggle a shared chart for the selected variables" : "Select at least two chart variables"}
            onClick={() => setCombineCharts((current) => !current)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${combining
              ? "border-teal-200 bg-teal-50 text-teal-800"
              : "border-navy-100 bg-surface text-navy-800 hover:bg-navy-50"}`}
          >
            <Layers size={14} aria-hidden="true" />
            Combine charts
          </button>
        </div>
      </div>

      {/* Lid / charging legend + toggles */}
      {EVENT_MARKERS.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-navy-200">Markers:</span>
          {EVENT_MARKERS.map((marker) => {
            const series = eventSeries.find((ev) => ev.kind === marker.kind);
            const hidden = hiddenEvents.includes(marker.kind);
            const count = chartLoading || !series ? "—" : series.transitions.filter((t) => t.on).length + "×";
            return (
              <button key={marker.kind}
                type="button"
                aria-pressed={!hidden}
                onClick={() => setHiddenEvents((h) => (hidden ? h.filter((k) => k !== marker.kind) : [...h, marker.kind]))}
                className={"flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition " + (
                  hidden ? "border-navy-100 bg-navy-50 text-navy-200" : "border-navy-100 bg-surface text-navy-800 shadow-sm"
                )}>
                <span className="inline-block h-3 w-4 rounded-sm"
                  style={{ background: hidden ? "rgb(var(--ph-navy-100))" : marker.color, opacity: hidden ? 1 : 0.35 }} />
                <span className="capitalize">{marker.label} {marker.onLabel}</span>
                <span className="text-navy-200">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Variable picker dropdown */}
      {showVarPicker && (
        <div className="rounded-xl border border-navy-100 bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-800">Select Variables to Display</h3>
            <div className="flex gap-2">
              <button onClick={() => setSelectedVars(AVAILABLE_VARS.map((v) => v.name))}
                className="text-[11px] text-teal-600 font-medium hover:underline">Select All</button>
              <button onClick={() => setSelectedVars(DEFAULT_SELECTED)}
                className="text-[11px] text-navy-200 font-medium hover:underline">Reset</button>
            </div>
          </div>
          <div className="unit-variable-grid">
            {AVAILABLE_VARS.map((v) => {
              const isSelected = selectedVars.includes(v.name);
              return (
                <button key={v.key} onClick={() => toggleVar(v.name)} aria-pressed={isSelected}
                  className={`flex min-h-11 min-w-0 items-center justify-center rounded-lg px-3 py-2 text-center text-xs font-medium transition ${
                    isSelected
                      ? "bg-teal-50 border border-teal-200 text-teal-800"
                      : "bg-navy-50 border border-navy-100 text-navy-200 hover:bg-surface"
                  }`}>
                  {variableLabel(v.name)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Loading indicator */}
      {chartLoading && (
        <div className="flex items-center justify-center gap-2 py-4">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-teal-200 border-t-teal-500" />
          <span className="text-sm text-navy-200">
            Loading history?
          </span>
        </div>
      )}

      {/* Charts and diagnostic history */}
      {(!chartLoading || selectedVars.some(isDiagnosticVariable)) && (
        <div ref={chartGridRef} className="unit-chart-grid">
          {!chartLoading && chartGroups.map((series) => {
            const chartId = combining ? COMBINED_CHART_ID : series[0].name;
            return (
              <VariableChart
                key={chartId}
                series={series}
                timeRange={timeRange}
                expanded={expandedCharts.includes(chartId)}
                onToggleExpand={() => toggleChartExpansion(chartId)}
                fromMs={chartWindow.from * 1000}
                toMs={chartWindow.to * 1000}
                events={visibleEvents}
              />
            );
          })}
          {selectedVars.filter(isDiagnosticVariable).map((name) => {
            const variable = AVAILABLE_VARS.find((item) => item.name === name);
            return variable ? (
              <DiagnosticHistory
                key={`${unitNumber}-${variable.key}-${chartWindow.from}-${chartWindow.to}`}
                unitNumber={unitNumber}
                variableKey={variable.key}
                from={chartWindow.from}
                to={chartWindow.to}
                rangeLabel={rangeLabel}
              />
            ) : null;
          })}
        </div>
      )}

      {selectedVars.length === 0 && !chartLoading && (
        <div className="rounded-xl border border-navy-100 bg-surface p-12 text-center">
          <p className="text-navy-200 text-sm">No variables selected. Click <strong>Variables</strong> above to pick which sensor data to view.</p>
        </div>
      )}

      {/* Map */}
      {unit.location && (
        <div className="rounded-xl border border-navy-100 bg-surface p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-navy-800">Device Location</h3>
          <div className="h-[300px] rounded-lg overflow-hidden">
            <SingleUnitMapInline lat={unit.location.lat} lng={unit.location.lng} unitNumber={unitNumber} />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Map component ────────────────────────────────────────────────────────────

function SingleUnitMapInline({ lat, lng, unitNumber }: { lat: number; lng: number; unitNumber: number }) {
  useEffect(() => {
    let mapInstance: any = null;
    import("leaflet").then((L) => {
      const container = document.getElementById(`unit-map-${unitNumber}`);
      if (!container) return;
      mapInstance = L.map(container, { center: [lat, lng], zoom: 14, attributionControl: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(mapInstance);
      const icon = L.divIcon({
        className: "custom-marker",
        html: `<div style="width:32px;height:32px;background:#00C9A7;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:11px;font-family:system-ui;">${unitNumber}</div>`,
        iconSize: [32, 32], iconAnchor: [16, 16],
      });
      L.marker([lat, lng], { icon }).addTo(mapInstance);
    });
    return () => { if (mapInstance) mapInstance.remove(); };
  }, [lat, lng, unitNumber]);

  return <div id={`unit-map-${unitNumber}`} className="h-full w-full" />;
}
