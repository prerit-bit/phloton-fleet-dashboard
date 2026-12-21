import type { CSSProperties, ReactNode } from "react";
import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Snowflake,
  Sun,
  Zap,
} from "lucide-react";
import type { UnitSnapshot } from "@/lib/anedya-config";
import styles from "./LiveReadings.module.css";

const FLASK_MIN = 2;
const FLASK_MAX = 8;

const AMBIENT_STOPS = [
  { temperature: 10, color: [172, 223, 202] },
  { temperature: 20, color: [255, 234, 157] },
  { temperature: 27, color: [255, 190, 98] },
  { temperature: 35, color: [255, 165, 61] },
  { temperature: 45, color: [255, 127, 39] },
];

function finiteReading(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

export function ambientColor(value: number | null): string {
  if (value === null) return "#D8E0E3";

  const temperature = Math.max(10, Math.min(45, value));
  const upperIndex = AMBIENT_STOPS.findIndex((stop) => temperature <= stop.temperature);
  const upper = AMBIENT_STOPS[upperIndex];

  if (upperIndex === 0) {
    return `rgb(${upper.color.join(", ")})`;
  }

  const lower = AMBIENT_STOPS[upperIndex - 1];
  const fraction = (temperature - lower.temperature) / (upper.temperature - lower.temperature);
  const color = lower.color.map((channel, index) =>
    Math.round(channel + (upper.color[index] - channel) * fraction)
  );
  return `rgb(${color.join(", ")})`;
}

function flaskStatus(value: number | null) {
  if (value === null) {
    return { state: "unknown", label: "No reading", Icon: CircleHelp };
  }
  if (value < FLASK_MIN) {
    return { state: "cold", label: "Below range", Icon: CircleAlert };
  }
  if (value > FLASK_MAX) {
    return { state: "hot", label: "Above range", Icon: CircleAlert };
  }
  return { state: "normal", label: "In range", Icon: CircleCheck };
}

function ReadingValue({ value, unit }: { value: number | null; unit: string }) {
  return (
    <span className={styles.readingValue}>
      <span>{value === null ? "—" : value.toFixed(1)}</span>
      <span className={styles.readingUnit}>{unit}</span>
    </span>
  );
}

function BatteryChargeIcon({ value }: { value: number | null }) {
  const charge = Math.max(0, Math.min(100, value ?? 0));
  const barWidth = 3.6;

  return (
    <svg className={styles.batteryIcon} viewBox="0 0 32 18" aria-hidden="true">
      <rect x="1.5" y="2.5" width="26" height="13" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M30 6.5v5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {Array.from({ length: 5 }, (_, index) => {
        const x = 4 + index * 4.4;
        const fraction = Math.max(0, Math.min(1, (charge - index * 20) / 20));
        const filledWidth = barWidth * fraction;

        return (
          <g key={index}>
            <rect x={x} y="5" width={barWidth} height="8" rx="0.5" fill="currentColor" opacity="0.18" />
            <rect x={x} y="5" width={filledWidth} height="8" rx={Math.min(0.5, filledWidth / 2)} fill="currentColor" />
          </g>
        );
      })}
    </svg>
  );
}

function Metric({
  label,
  value,
  unit,
  icon,
}: {
  label: string;
  value: number | null;
  unit: string;
  icon: ReactNode;
}) {
  return (
    <div className={styles.metric}>
      <div className={styles.metricLabel}>
        {icon}
        <span>{label}</span>
      </div>
      <ReadingValue value={value} unit={unit} />
    </div>
  );
}

export default function LiveReadings({
  unit,
  ambientTemp,
  coolingActive = false,
}: {
  unit: Pick<UnitSnapshot, "flaskTemp" | "batterySoC" | "batteryVoltage">;
  ambientTemp: number | null;
  coolingActive?: boolean;
}) {
  const flask = finiteReading(unit.flaskTemp);
  const ambient = finiteReading(ambientTemp);
  const batterySoC = finiteReading(unit.batterySoC);
  const voltage = finiteReading(unit.batteryVoltage);
  const { state, label, Icon: StatusIcon } = flaskStatus(flask);

  return (
    <section aria-label="Live readings" className={styles.card + " ambient-surface"}
      style={{ "--ambient-color": ambientColor(ambient) } as CSSProperties}>
      <div className={styles.flaskArea} data-state={state} data-cooling={coolingActive ? "active" : "idle"}>
        <div className={styles.flaskFrame}>
          <span className={styles.flaskRing + " " + styles.ringOuter} aria-hidden="true" />
          <span className={styles.flaskRing + " " + styles.ringSoft} aria-hidden="true" />
          <span className={styles.flaskRing + " " + styles.ringHalo} aria-hidden="true" />
          <span className={styles.flaskRing + " " + styles.ringInner} aria-hidden="true" />
          <div className={styles.flaskDial}>
            <div className={styles.metricLabel}>
              <Snowflake aria-hidden="true" />
              <span>Flask</span>
            </div>
            <ReadingValue value={flask} unit="°C" />
            <div className={styles.flaskStatus}>
              <span>
                <StatusIcon aria-hidden="true" />
                {label}
              </span>
              <span>Range {FLASK_MIN}–{FLASK_MAX} °C</span>
              {coolingActive && <span className={styles.coolingLabel}>Cooling active</span>}
            </div>
          </div>
        </div>
      </div>
      <div className={styles.secondary}>
        <Metric label="Ambient" value={ambient} unit="°C" icon={<Sun aria-hidden="true" />} />
        <Metric label="Battery SoC" value={batterySoC} unit="%" icon={<BatteryChargeIcon value={batterySoC} />} />
        <Metric label="Voltage" value={voltage} unit="V" icon={<Zap aria-hidden="true" />} />
      </div>
    </section>
  );
}
