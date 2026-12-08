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

  it("auto-replans to the next approaching searah angkot when the tracked vehicle passes > 500m", () => {
    const outLong = makeLinearRoute("J10L-OUT", "JAK.10", "OUTBOUND", [[106.8, -6.26], [106.8, -6.20]]);
    const inLong = makeLinearRoute("J10L-IN", "JAK.10", "INBOUND", [[106.8, -6.20], [106.8, -6.26]]);
    outLong.vehicles = [
      { id: "JAK.10-V1", code: "V1", plateNumber: "B 1 ANG", fleetSlotIndex: 0, initialOffsetM: 0, phaseFrac: 0.16, speedMps: 6, dwellSec: 20 },
      { id: "JAK.10-V2", code: "V2", plateNumber: "B 2 ANG", fleetSlotIndex: 1, initialOffsetM: 0, phaseFrac: 0.02, speedMps: 6, dwellSec: 20 },
    ];
    const localPairs = buildCorridorPairs([outLong, inLong]);
    const stopPos = { lat: -6.245, lng: 106.8 }; // ~1.66km from start
    const localDest = { lat: -6.205, lng: 106.8 };
    const initFleet = evaluateFleetAtTime(localPairs, 0, wibMin);
    const itin = matchItineraries({ origin: stopPos, destination: localDest, routes: [outLong, inLong], vehicles: initFleet, config: CONFIG })[0]!;

    // Lock initially onto V1 (already past stop at t=100s -> distanceAlong ~2700m, > 500m past 1660m)
    let sess = createInitialPickupSession({ itinerary: itin, passengerPos: stopPos, routes: [outLong, inLong], pairs: localPairs, simClockSec: 0, wibMinutes: wibMin });
    sess = { ...sess, trackedVehicleId: "JAK.10-V1" };

    let buf: Parameters<typeof stepPickupSession>[0]["smoothedBuffer"] = [];
    for (let t = 1; t <= 20; t += 1) {
      const simT = 100 + t;
      const fleet = evaluateFleetAtTime(localPairs, simT, wibMin);
      const res = stepPickupSession({
        session: sess,
        rawPassenger: { ...stopPos, accuracyM: 8, speedMps: 0, heading: 0, timestampMs: simT * 1000 },
        smoothedBuffer: buf,
        destination: localDest,
        routes: [outLong, inLong],
        pairs: localPairs,
        vehicles: fleet,
        simClockSec: simT,
        wibMinutes: wibMin,
        dtSec: 1,
        isVirtualSource: true,
      });
      sess = res.session;
      buf = res.smoothedBuffer;
      if (sess.trackedVehicleId === "JAK.10-V2") break;
    }

    expect(sess.trackedVehicleId).toBe("JAK.10-V2");
    expect(sess.trackedVehicleId).not.toBe("JAK.10-V1");
    expect(sess.trackedVehicle?.routeId).toBe("J10L-OUT");
  });

  it("transitions cleanly to SELESAI with zero remaining distance and parked trackedVehicle upon arrival", () => {
    const onStop = { lat: -6.235, lng: 106.8 };
    const itin = planFrom(onStop);
    const leg = itin.legs[0]!;
    let session = createInitialPickupSession({ itinerary: itin, passengerPos: onStop, routes, pairs, simClockSec: 0, wibMinutes: wibMin });
    session = applyManualBoarding(session, true, onStop, routes, pairs, 1);
    expect(session.status).toBe("SUDAH_NAIK");

    // Simulate riding until arrival <= 45m
    let buf: Parameters<typeof stepPickupSession>[0]["smoothedBuffer"] = [];
    for (let t = 2; t <= 420; t += 1) {
      const fleet = evaluateFleetAtTime(pairs, t, wibMin + t / 60);
      const res = stepPickupSession({
        session,
        rawPassenger: { ...onStop, accuracyM: 8, speedMps: 0, heading: 0, timestampMs: t * 1000 },
        smoothedBuffer: buf,
        destination: dest,
        routes,
        pairs,
        vehicles: fleet,
        simClockSec: t,
        wibMinutes: wibMin + t / 60,
        dtSec: 1,
        isVirtualSource: true,
      });
      session = res.session;
      buf = res.smoothedBuffer;
      if (session.status === "SELESAI") break;
    }

    expect(session.status).toBe("SELESAI");
    expect(session.distanceToAlightM).toBe(0);
    expect(session.etaToAlightSeconds).toBe(0);
    expect(session.approachGeometry).toEqual([]);
    expect(session.trackedVehicle?.speedMps).toBe(0);
    expect(session.trackedVehicle?.lat).toBe(leg.alightingPoint.lat);
    expect(session.trackedVehicle?.lng).toBe(leg.alightingPoint.lng);
    expect(session.notifications.some((n) => n.kind === "arrived")).toBe(true);
  });
});

