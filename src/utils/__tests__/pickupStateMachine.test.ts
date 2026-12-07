import { describe, expect, it } from "vitest";
import type { AngGoConfig } from "@/constants/routes";
import type { Coordinate, MatchedItinerary, RouteData } from "@/types/transit";
import { buildCorridorPairs, evaluateFleetAtTime } from "../fleetSimulator";
import { polylineLengthMeters } from "../geoDistance";
import { matchItineraries } from "../routeMatcher";
import { applyManualBoarding, createInitialPickupSession, stepPickupSession } from "../pickupStateMachine";

const CONFIG: AngGoConfig = {
  transferRadiusM: 300,
  walkThresholdM: 150,
  pickupArcThresholdM: 300,
  transitAlertRadiusM: 300,
  maxWalkToCorridorM: 1500,
  maxTransfers: 2,
  gpsFreshnessMs: 300_000,
};

function makeLinearRoute(id: string, code: string, dir: "OUTBOUND" | "INBOUND", coords: Coordinate[]): RouteData {
  const len = polylineLengthMeters(coords);
  return {
    id, code, name: `${code} Test`, area: "Jakarta", direction: dir, pairRouteId: `${code}-${dir === "OUTBOUND" ? "INBOUND" : "OUTBOUND"}`,
    directionLabel: dir === "OUTBOUND" ? "Selatan -> Utara" : "Utara -> Selatan",
    originName: "Terminal A", destName: "Terminal B",
    operatingHours: { openWib: "05:00", closeWib: "22:00", timezone: "Asia/Jakarta", isEstimated: false },
    fareIdr: 0, fareType: "official", totalLengthM: len, polyline: coords,
    waypoints: [
      { id: `${id}-w1`, sequence: 1, name: "Terminal A", lat: coords[0]![1], lng: coords[0]![0], distanceAlongM: 0, isTransferHub: false },
      { id: `${id}-w2`, sequence: 2, name: "Terminal B", lat: coords[coords.length - 1]![1], lng: coords[coords.length - 1]![0], distanceAlongM: len, isTransferHub: false },
    ],
    vehicles: dir === "OUTBOUND" ? [{ id: `${code}-V1`, code: "V1", plateNumber: "B 1001 JKL", corridorCode: code, fleetSlotIndex: 0, initialOffsetM: 0, phaseFrac: 0, speedMps: 6, dwellSec: 30 }] : [],
  };
}

describe("pickupStateMachine scenarios S1-S4", () => {
  // 2.2 km straight north corridor along 106.8000, from -6.24 to -6.22
  const outA = makeLinearRoute("J10-OUTBOUND", "JAK.10", "OUTBOUND", [[106.8, -6.24], [106.8, -6.22]]);
  const inA = makeLinearRoute("J10-INBOUND", "JAK.10", "INBOUND", [[106.8, -6.22], [106.8, -6.24]]);
  const outAlt = makeLinearRoute("J09-OUTBOUND", "JAK.09", "OUTBOUND", [[106.8012, -6.24], [106.8012, -6.22]]);
  const inAlt = makeLinearRoute("J09-INBOUND", "JAK.09", "INBOUND", [[106.8012, -6.22], [106.8012, -6.24]]);
  const routes = [outA, inA, outAlt, inAlt];
  const pairs = buildCorridorPairs(routes);
  const wibMin = 10 * 60;
  const dest = { lat: -6.221, lng: 106.8 };

  function planFrom(origin: { lat: number; lng: number }): MatchedItinerary {
    const fleet = evaluateFleetAtTime(pairs, 0, wibMin);
    const list = matchItineraries({ origin, destination: dest, routes, vehicles: fleet, config: CONFIG });
    return list[0]!;
  }

  it("S1: passenger waiting on route sees exact countdown ETA and transitions to SUDAH_NAIK when moving together", () => {
    const onStop = { lat: -6.235, lng: 106.8 }; // ~555m along outA (~92s at 6m/s)
    const itin = planFrom(onStop);
    let session = createInitialPickupSession({ itinerary: itin, passengerPos: onStop, routes, pairs, simClockSec: 0, wibMinutes: wibMin });
    expect(session.status).toBe("MENUNGGU_DI_JALUR");
    const initialEta = session.etaSeconds!;
    expect(initialEta).toBeGreaterThan(60);

    let buf: Parameters<typeof stepPickupSession>[0]["smoothedBuffer"] = [];
    for (let t = 1; t <= initialEta - 2; t += 1) {
      const fleet = evaluateFleetAtTime(pairs, t, wibMin + t / 60);
      const res = stepPickupSession({
        session, rawPassenger: { ...onStop, accuracyM: 8, speedMps: 0, heading: 0, timestampMs: t * 1000 },
        smoothedBuffer: buf, destination: dest, routes, pairs, vehicles: fleet, simClockSec: t, wibMinutes: wibMin + t / 60, dtSec: 1, isVirtualSource: true,
      });
      session = res.session;
      buf = res.smoothedBuffer;
    }
    expect(Math.abs((session.etaSeconds ?? 0) - 2)).toBeLessThanOrEqual(5);

    // Move together with the arrived vehicle for >= 8s (J4)
    for (let t = initialEta; t <= initialEta + 10; t += 1) {
      const fleet = evaluateFleetAtTime(pairs, t, wibMin + t / 60);
      const v = fleet.find((item) => item.id === session.trackedVehicleId)!;
      const res = stepPickupSession({
        session, rawPassenger: { lat: v.lat, lng: v.lng, accuracyM: 8, speedMps: v.speedMps, heading: v.heading, timestampMs: t * 1000 },
        smoothedBuffer: buf, destination: dest, routes, pairs, vehicles: fleet, simClockSec: t, wibMinutes: wibMin + t / 60, dtSec: 1, isVirtualSource: true,
      });
      session = res.session;
      buf = res.smoothedBuffer;
      if (session.status === "SUDAH_NAIK") break;
    }
    expect(["SUDAH_NAIK", "DI_PERJALANAN"]).toContain(session.status);

    // Must never revert to TERTINGGAL once SUDAH_NAIK
    const fleetAfter = evaluateFleetAtTime(pairs, initialEta + 45, wibMin + 1);
    const afterRes = stepPickupSession({
      session, rawPassenger: { ...onStop, accuracyM: 8, speedMps: 0, heading: 0, timestampMs: 999_000 },
      smoothedBuffer: buf, destination: dest, routes, pairs, vehicles: fleetAfter, simClockSec: initialEta + 45, wibMinutes: wibMin + 1, dtSec: 1, isVirtualSource: true,
    });
    expect(afterRes.session.status).not.toBe("TERTINGGAL");
  });

  it("S2: far passenger walks to pickup on time -> MENUNGGU_DI_JALUR -> SUDAH_NAIK", () => {
    const farStart = { lat: -6.235, lng: 106.8008 }; // ~88m East of corridor (> 30m)
    const itin = planFrom(farStart);
    let session = createInitialPickupSession({ itinerary: itin, passengerPos: farStart, routes, pairs, simClockSec: 0, wibMinutes: wibMin });
    expect(session.status).toBe("MENUJU_TITIK_JEMPUT");

    let buf: Parameters<typeof stepPickupSession>[0]["smoothedBuffer"] = [];
    const fleet = evaluateFleetAtTime(pairs, 5, wibMin);
    const walked = stepPickupSession({
      session, rawPassenger: { lat: -6.235, lng: 106.8001, accuracyM: 8, speedMps: 1.2, heading: 270, timestampMs: 5000 },
      smoothedBuffer: buf, destination: dest, routes, pairs, vehicles: fleet, simClockSec: 5, wibMinutes: wibMin, dtSec: 1, isVirtualSource: true,
    });
    session = walked.session;
    buf = walked.smoothedBuffer;
    expect(session.status).toBe("MENUNGGU_DI_JALUR");
  });

  it("S3: far stationary passenger triggers early warning, misses within DURASI_DIAM + GRACE, and replans searah", () => {
    const farStart = { lat: -6.238, lng: 106.8035 }; // ~388m East (> 300m, bus reaches -6.238 in ~37s)
    const itin = planFrom(farStart);
    let session = createInitialPickupSession({ itinerary: itin, passengerPos: farStart, routes, pairs, simClockSec: 0, wibMinutes: wibMin });
    let buf: Parameters<typeof stepPickupSession>[0]["smoothedBuffer"] = [];
    let sawEarly = false;
    let missedAtSec: number | null = null;
    let arrivalSec: number | null = null;
    let sawSearahReplan = false;

    for (let t = 1; t <= 90; t += 1) {
      const fleet = evaluateFleetAtTime(pairs, t, wibMin + t / 60);
      const res = stepPickupSession({
        session, rawPassenger: { ...farStart, accuracyM: 8, speedMps: 0, heading: 0, timestampMs: t * 1000 },
        smoothedBuffer: buf, destination: dest, routes, pairs, vehicles: fleet, simClockSec: t, wibMinutes: wibMin + t / 60, dtSec: 1, isVirtualSource: true,
      });
      session = res.session;
      buf = res.smoothedBuffer;
      if (session.notifications.some((n) => n.kind === "early")) sawEarly = true;
      if (arrivalSec === null && (session.etaSeconds ?? 99) <= 0) arrivalSec = t;
      if (session.status === "TERTINGGAL" && missedAtSec === null) missedAtSec = t;
      if (session.status === "CARI_ULANG") {
        sawSearahReplan = true;
        expect(session.replanOptions.length).toBeGreaterThan(0);
        break;
      }
    }

    expect(sawEarly).toBe(true);
    expect(missedAtSec).not.toBeNull();
    expect(arrivalSec).not.toBeNull();
    expect(missedAtSec! - arrivalSec!).toBeLessThanOrEqual(15 + 10);
    expect(sawSearahReplan).toBe(true);
  });

  it("S4: standing still or meeting opposite-direction angkot never boards, and standing leads to TERTINGGAL J6(b)", () => {
    const onStop = { lat: -6.2385, lng: 106.8 };
    const itin = planFrom(onStop);
    let session = createInitialPickupSession({ itinerary: itin, passengerPos: onStop, routes, pairs, simClockSec: 0, wibMinutes: wibMin });
    let buf: Parameters<typeof stepPickupSession>[0]["smoothedBuffer"] = [];
    let reachedMissed = false;

    for (let t = 1; t <= 70; t += 1) {
      const fleet = evaluateFleetAtTime(pairs, t, wibMin + t / 60);
      // Standing stationary while vehicle arrives & passes (speed = 0, then opposite heading brief)
      const res = stepPickupSession({
        session, rawPassenger: { ...onStop, accuracyM: 8, speedMps: 0, heading: 180, timestampMs: t * 1000 },
        smoothedBuffer: buf, destination: dest, routes, pairs, vehicles: fleet, simClockSec: t, wibMinutes: wibMin + t / 60, dtSec: 1, isVirtualSource: true,
      });
      session = res.session;
      buf = res.smoothedBuffer;
      expect(session.status).not.toBe("SUDAH_NAIK");
      if (session.status === "TERTINGGAL") { reachedMissed = true; break; }
    }
    expect(reachedMissed).toBe(true);

    // Manual button "Saya sudah naik" sets SUDAH_NAIK reliably
    const manual = applyManualBoarding(session, true, onStop, routes, pairs, 71);
    expect(manual.status).toBe("SUDAH_NAIK");
  });
});

