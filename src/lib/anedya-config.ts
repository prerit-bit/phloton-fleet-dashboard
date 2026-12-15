/**
 * Client-safe half of the Anedya client: shared types and the public
 * variable config (NEXT_PUBLIC_VARIABLES_IDENTIFIER). No API key and no
 * network calls, so browser code may import this file.
 *
 * Everything that talks to Anedya lives in ./anedya.ts, which is
 * server-only. Browser code reaches Anedya data through /api/telemetry
 * and /api/events and must never import ./anedya.ts.
 */

// ─── Types ─────────────────────────────────────────────────────────────────

export interface UnitStatus {
  unitNumber: number;
  nodeId: string;
  online: boolean | null;
}

export interface LatestDataResult {
  isSuccess: boolean;
  data: number | Record<string, number> | null;
  timestamp: number | null;
}

export interface UnitSnapshot {
  unitNumber: number;
  nodeId: string;
  online: boolean | null;
  batterySoC: number | null;
  batteryVoltage: number | null;
  flaskTemp: number | null;
  ambientTemp: number | null;
  faultStatus: number | string | null;
  location: { lat: number; lng: number } | null;
  lastUpdated: number | null;
}

export interface HistoricalPoint {
  datetime: string;
  value: number;
}

// ─── Variable config ───────────────────────────────────────────────────────

export function getVariablesConfig(): Record<
  string,
  { identifier: string; name: string }
> {
  try {
    return JSON.parse(process.env.NEXT_PUBLIC_VARIABLES_IDENTIFIER || "{}");
  } catch {
    return {};
  }
}

export function getVariableIdentifier(variableKey: string): string {
  const vars = getVariablesConfig();
  return vars[variableKey]?.identifier || "";
}

export function getVariableName(variableKey: string): string {
  const vars = getVariablesConfig();
  return vars[variableKey]?.name || variableKey;
}

/**
 * Returns all variable keys and their configs for iteration.
 */
export function getAllVariables(): { key: string; identifier: string; name: string }[] {
  const vars = getVariablesConfig();
  return Object.entries(vars).map(([key, val]) => ({
    key,
    identifier: val.identifier,
    name: val.name,
  }));
}
