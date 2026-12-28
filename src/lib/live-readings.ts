import type { UnitSnapshot } from "./anedya-config";
import { isValidReading } from "./sensor-bounds";

export const LIVE_KEY = "phloton_live";
const MIN_CAPTURE_MS = 1_704_067_200_000;
const MAX_FUTURE_MS = 30_000;

export interface FirmwareIdentity {
  version: string;
  releaseCounter: number;
  sha256: string;
}

export interface LiveSnapshot {
  captureId: string;
  capturedAtMs: number;
  pendingRecords: number;
  backfill: boolean;
  firmware: FirmwareIdentity | null;
  flaskBottom: number | null;
  flaskAverage: number | null;
  ambientTemp: number | null;
  heatSinkTemp: number | null;
  batterySoC: number | null;
  batteryVoltage: number | null;
  faultStatus: number | null;
  coolingActive: boolean;
  location: UnitSnapshot["location"];
}

export interface LiveResponse {
  snapshot: LiveSnapshot | null;
  ambientTemp: number | null;
  coolingActive: boolean;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reading(value: unknown, sensor: string): number | null {
  return typeof value === "number" && isValidReading(sensor, value) ? value : null;
}

function firmwareIdentity(value: unknown): FirmwareIdentity | null {
  if (!object(value) || typeof value.version !== "string" ||
      typeof value.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(value.sha256) ||
      typeof value.release_counter !== "number" || !Number.isInteger(value.release_counter) ||
      value.release_counter < 1 || value.release_counter > 0xffffffff) return null;

  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,5})(?:\+(\d{1,10}))?$/.exec(value.version);
  if (!parts || Number(parts[1]) > 0xff || Number(parts[2]) > 0xff ||
      Number(parts[3]) > 0xffff || (parts[4] !== undefined && Number(parts[4]) > 0xffffffff)) return null;

  return { version: value.version, releaseCounter: value.release_counter, sha256: value.sha256.toLowerCase() };
}

export function parseLiveValue(value: unknown, now = Date.now()): LiveSnapshot | null {
  if (typeof value !== "string") return null;
  let sample: unknown;
  try {
    sample = JSON.parse(value);
  } catch {
    return null;
  }
  if (!object(sample) || sample.version !== 1 || typeof sample.capture_id !== "string" ||
      !/^[0-9A-F]{16}:[0-9A-F]{16}$/.test(sample.capture_id) ||
      typeof sample.captured_at_ms !== "number" || !Number.isSafeInteger(sample.captured_at_ms) ||
      sample.captured_at_ms < MIN_CAPTURE_MS || sample.captured_at_ms > now + MAX_FUTURE_MS ||
      typeof sample.pending_records !== "number" || !Number.isSafeInteger(sample.pending_records) ||
      sample.pending_records < 0 || typeof sample.backfill !== "boolean" || !object(sample.readings)) {
    return null;
  }

  const readings = sample.readings;
  const location = readings.location;
  const fault = readings.Fault;
  return {
    captureId: sample.capture_id,
    capturedAtMs: sample.captured_at_ms,
    pendingRecords: sample.pending_records,
    backfill: sample.backfill,
    firmware: firmwareIdentity(sample.firmware),
    flaskBottom: reading(readings.FlaskDowmTemp, "Flask Down Temperature"),
    flaskAverage: reading(readings.FlaskAvgTemp, "Flask Avg Temperature"),
    ambientTemp: reading(readings.PCBTemp, "Ambient Temperature"),
    heatSinkTemp: reading(readings.HeatSinkTemp, "Heat Sink Temperature"),
    batterySoC: reading(readings.SOC, "Battery SoC"),
    batteryVoltage: reading(readings["BAttery-Voltage"], "Battery Voltage"),
    faultStatus: typeof fault === "number" && Number.isInteger(fault) && fault >= 0 ? fault : null,
    coolingActive: readings.HSFANstatus === 1,
    location: object(location) && typeof location.lat === "number" && typeof location.long === "number" &&
      Math.abs(location.lat) <= 90 && Math.abs(location.long) <= 180
      ? { lat: location.lat, lng: location.long }
      : null,
  };
}

export function latestLive(
  previous: LiveSnapshot | null,
  incoming: LiveSnapshot | null,
): LiveSnapshot | null {
  if (!incoming) return previous;
  if (!previous || incoming.capturedAtMs > previous.capturedAtMs) return incoming;
  if (incoming.capturedAtMs === previous.capturedAtMs && incoming.captureId === previous.captureId &&
      previous.backfill && !incoming.backfill && incoming.pendingRecords === 0) {
    return { ...previous, backfill: false, pendingRecords: 0 };
  }
  return previous;
}

export function isLiveFresh(snapshot: LiveSnapshot, now = Date.now()): boolean {
  const age = now - snapshot.capturedAtMs;
  return age >= -MAX_FUTURE_MS && age < (snapshot.backfill ? 120_000 : 720_000);
}

export function liveFlaskTemperature(snapshot: LiveSnapshot, unitNumber: number): number | null {
  return unitNumber === 35 ? snapshot.flaskBottom : snapshot.flaskAverage ?? snapshot.flaskBottom;
}

export function applyLiveToFleetUnit(unit: UnitSnapshot, snapshot: LiveSnapshot, now = Date.now()): UnitSnapshot {
  const fresh = isLiveFresh(snapshot, now);
  return {
    ...unit,
    online: fresh ? true : unit.online,
    batterySoC: fresh ? snapshot.batterySoC : null,
    batteryVoltage: fresh ? snapshot.batteryVoltage : null,
    flaskTemp: fresh ? liveFlaskTemperature(snapshot, unit.unitNumber) : null,
    // Fleet cards and CSV call this legacy field Heat Sink.
    ambientTemp: fresh ? snapshot.heatSinkTemp : null,
    faultStatus: fresh ? snapshot.faultStatus : null,
    location: fresh ? snapshot.location : null,
    lastUpdated: Math.floor(snapshot.capturedAtMs / 1000),
  };
}
