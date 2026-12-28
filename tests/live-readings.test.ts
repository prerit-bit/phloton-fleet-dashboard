import assert from "node:assert/strict";
import { test } from "node:test";
import type { UnitSnapshot } from "../src/lib/anedya-config";
import { applyLiveToFleetUnit, isLiveFresh, latestLive, liveFlaskTemperature, parseLiveValue } from "../src/lib/live-readings";

const now = 1_800_000_000_000;
const firmware = { version: "3.0.1", release_counter: 4, sha256: "AB".repeat(32) };
const payload = (changes = {}) => JSON.stringify({
  version: 1,
  capture_id: "0000000000000007:0000000000001388",
  captured_at_ms: now - 1_000,
  pending_records: 20_000,
  backfill: true,
  readings: {
    FlaskDowmTemp: 5,
    FlaskAvgTemp: 6,
    PCBTemp: 26,
    HeatSinkTemp: 35,
    SOC: 0,
    "BAttery-Voltage": 11.2,
    Fault: 0,
    HSFANstatus: 1,
    location: { lat: 12.9, long: 77.5 },
  },
  ...changes,
});

const legacyUnit: UnitSnapshot = {
  unitNumber: 35, nodeId: "node-u35", online: false, batterySoC: 50, batteryVoltage: 12,
  flaskTemp: 4, ambientTemp: 37, faultStatus: 104, location: { lat: 10, lng: 70 },
  lastUpdated: 1_799_900_000,
};

test("reads U35's PC4 value, keeps ambient and heat sink separate, and accepts zero", () => {
  const snapshot = parseLiveValue(payload(), now)!;
  assert.equal(liveFlaskTemperature(snapshot, 35), 5);
  assert.equal(liveFlaskTemperature(snapshot, 36), 6);
  assert.equal(snapshot.ambientTemp, 26);
  assert.equal(snapshot.heatSinkTemp, 35);
  assert.equal(snapshot.batterySoC, 0);
  assert.equal(snapshot.faultStatus, 0);
  assert.equal(snapshot.coolingActive, true);
  assert.deepEqual(snapshot.location, { lat: 12.9, lng: 77.5 });
});

test("invalid or missing probes clear the latest cards and never fall back to older history", () => {
  const snapshot = parseLiveValue(payload({ readings: {
    FlaskDowmTemp: null, FlaskAvgTemp: 6, PCBTemp: null, SOC: 101,
    "BAttery-Voltage": "11.2", HSFANstatus: 99, location: { lat: 99, long: 77 },
  } }), now)!;
  const unit = applyLiveToFleetUnit(legacyUnit, snapshot, now);
  assert.equal(unit.flaskTemp, null);
  assert.equal(unit.batterySoC, null);
  assert.equal(unit.batteryVoltage, null);
  assert.equal(unit.faultStatus, null);
  assert.equal(unit.location, null);
  assert.equal(snapshot.ambientTemp, null);
  assert.equal(snapshot.coolingActive, false);
});

test("a fresh capture marks a unit online until it expires, even during backfill", () => {
  const backfill = parseLiveValue(payload({ pending_records: 10_688 }), now)!;
  const normal = { ...backfill, pendingRecords: 0, backfill: false };

  for (const [snapshot, maxAge] of [[backfill, 120_000], [normal, 720_000]] as const) {
    const expiresAt = snapshot.capturedAtMs + maxAge;
    for (const online of [false, null, true] as const) {
      const unit = { ...legacyUnit, online };
      assert.equal(applyLiveToFleetUnit(unit, snapshot, expiresAt - 1).online, true);
      assert.equal(applyLiveToFleetUnit(unit, snapshot, expiresAt).online, online);
    }
  }
});

test("stale preview data is blanked at the exact refresh age, with the original last-seen time", () => {
  const snapshot = parseLiveValue(payload(), now)!;
  assert.equal(isLiveFresh(snapshot, snapshot.capturedAtMs + 119_999), true);
  const stale = applyLiveToFleetUnit(legacyUnit, snapshot, snapshot.capturedAtMs + 120_000);
  assert.equal(stale.flaskTemp, null);
  assert.equal(stale.online, false);
  assert.equal(stale.lastUpdated, Math.floor(snapshot.capturedAtMs / 1000));
  assert.equal(isLiveFresh({ ...snapshot, backfill: false }, snapshot.capturedAtMs + 719_999), true);
  assert.equal(isLiveFresh({ ...snapshot, backfill: false }, snapshot.capturedAtMs + 720_000), false);
});

test("late responses and same-capture retries never roll live cards backward", () => {
  const snapshot = parseLiveValue(payload(), now)!;
  const older = parseLiveValue(payload({ captured_at_ms: now - 2_000 }), now)!;
  const final = parseLiveValue(payload({ backfill: false, pending_records: 0 }), now)!;
  assert.strictEqual(latestLive(snapshot, older), snapshot);
  assert.strictEqual(latestLive(snapshot, null), snapshot);
  const completed = latestLive(snapshot, final)!;
  assert.equal(completed.pendingRecords, 0);
  assert.equal(completed.backfill, false);
  assert.strictEqual(latestLive(completed, snapshot), completed);
});

test("rejects malformed, incompatible, and implausible timestamps", () => {
  for (const value of [
    null, "{", payload({ version: 2 }), payload({ capture_id: "bad" }),
    payload({ captured_at_ms: now + 30_001 }), payload({ captured_at_ms: 1_800_000_000 }),
    payload({ pending_records: -1 }), payload({ readings: [] }),
  ]) {
    assert.equal(parseLiveValue(value, now), null);
  }
});

test("validates firmware metadata independently of the sensor readings", () => {
  const sample = parseLiveValue(payload({ firmware }), now)!;
  assert.deepEqual(sample.firmware, { version: "3.0.1", releaseCounter: 4, sha256: "ab".repeat(32) });
  assert.equal(parseLiveValue(payload(), now)?.firmware, null);

  for (const invalid of [
    { ...firmware, version: "latest" }, { ...firmware, version: "256.0.1" },
    { ...firmware, version: "3.0.1+4294967296" }, { ...firmware, release_counter: 0 },
    { ...firmware, release_counter: "4" }, { ...firmware, release_counter: 0x1_0000_0000 },
    { ...firmware, sha256: "abc" }, { ...firmware, sha256: "z".repeat(64) },
  ]) {
    const usable = parseLiveValue(payload({ firmware: invalid }), now)!;
    assert.equal(usable.firmware, null);
    assert.equal(usable.flaskBottom, 5);
  }
  const maximum = { ...firmware, version: "255.255.65535+4294967295", release_counter: 0xffffffff };
  assert.equal(parseLiveValue(payload({ firmware: maximum }), now)?.firmware?.version, maximum.version);
});

test("a newer capture can report a rolled-back firmware version", () => {
  const current = parseLiveValue(payload({ firmware }), now)!;
  const rollback = parseLiveValue(payload({
    captured_at_ms: now, capture_id: "0000000000000008:0000000000001388",
    firmware: { ...firmware, version: "3.0.0", release_counter: 3, sha256: "cd".repeat(32) },
  }), now)!;
  assert.equal(latestLive(current, rollback)?.firmware?.version, "3.0.0");
  assert.strictEqual(latestLive(rollback, current), rollback);
});
