import { describe, expect, it } from "vitest";
import rawSeedData from "@/data/mock/jabodetabek-routes.json";
import type { RouteData } from "@/types/transit";
import { buildCorridorPairs, evaluateVehicleAtTime, findApproachingFromSimulator, predictVehicleArrivalSec } from "../fleetSimulator";
import { haversineLatLng } from "../geoDistance";
import { snapPointToPolyline } from "../polylineSnap";

const ROUTES: RouteData[] = rawSeedData.routes.slice(0, 2).map((r) => ({
  ...r,
  direction: r.direction === "INBOUND" ? "INBOUND" : "OUTBOUND",
  fareType: r.fareType === "estimated" ? "estimated" : "official",
  polyline: r.polyline.map((pt) => [pt[0]!, pt[1]!] as const),
}));

describe("fleetSimulator acceptance criteria", () => {
  const pairs = buildCorridorPairs(ROUTES);
  const pair = pairs[0]!;
  const seed = pair.vehicles[0]!;

  it("keeps distance to route <= 5m and avoids position jumps over a 30-minute simulation", () => {
    let prev = evaluateVehicleAtTime(seed, pair, 0, 10 * 60);
    let sawTurnaround = false;

    for (let t = 1; t <= 1800; t += 1) {
      const curr = evaluateVehicleAtTime(seed, pair, t, 10 * 60 + t / 60);
      const route = curr.routeId === pair.outbound.id ? pair.outbound : pair.inbound;
      const snapOut = snapPointToPolyline({ lat: curr.lat, lng: curr.lng }, pair.outbound.polyline).distanceToRouteM;
      const snapIn = snapPointToPolyline({ lat: curr.lat, lng: curr.lng }, pair.inbound.polyline).distanceToRouteM;
      const snapSelf = snapPointToPolyline({ lat: curr.lat, lng: curr.lng }, route.polyline).distanceToRouteM;

      expect(Math.min(snapSelf, snapOut, snapIn)).toBeLessThanOrEqual(5);

      const stepM = haversineLatLng({ lat: prev.lat, lng: prev.lng }, { lat: curr.lat, lng: curr.lng });
      // Never exceed max speed (8.5 m/s * 1s) + small lane transition slack
      expect(stepM).toBeLessThanOrEqual(12);

      if (curr.phase === "TERMINAL_B_DWELL" || curr.phase === "TERMINAL_A_DWELL") {
        sawTurnaround = true;
      }
      prev = curr;
    }

    expect(sawTurnaround).toBe(true);
  });

  it("changes active fleet count gradually across opening/closing 15-minute ramps and peak windows", () => {
    const countsAt = (min: number) =>
      pair.vehicles.filter((v) => (evaluateVehicleAtTime(v, pair, min * 60, min).operationalAlpha ?? 0) > 0.05).length;

    expect(countsAt(4 * 60 + 30)).toBe(0); // Closed before 04:45 ramp
    const peakCount = countsAt(7 * 60 + 30); // Peak 07:30 WIB
    const offPeakCount = countsAt(12 * 60); // Off-peak 12:00 WIB
    expect(peakCount).toBeGreaterThan(offPeakCount);

    // Gradual opening from 0 -> off-peak count across terminal departures
    const openSteps = [4 * 60 + 30, 4 * 60 + 55, 5 * 60 + 20, 5 * 60 + 50].map(countsAt);
    expect(openSteps[0]).toBe(0);
    expect(openSteps[openSteps.length - 1]).toBe(offPeakCount);

    // Gradual close wind-down: active trips finish to terminal without dropping straight to 0 in 1s
    const closeSteps = [21 * 60 + 40, 22 * 60 + 5, 22 * 60 + 25, 22 * 60 + 55].map(countsAt);
    expect(closeSteps[0]!).toBeGreaterThan(0);
    expect(closeSteps[closeSteps.length - 1]!).toBe(0);
    expect(closeSteps.some((c, i) => i > 0 && i < closeSteps.length - 1 && c > 0 && c < closeSteps[0]!)).toBe(true);
  });

  it("matches predictVehicleArrivalSec ETA with actual arrival time within 1 second", () => {
    const startClock = 500;
    const wibMin = 10 * 60;
    const targetAlong = 2800;
    const predicted = predictVehicleArrivalSec(seed, pair, pair.outbound.id, targetAlong, startClock, wibMin);
    expect(predicted).not.toBeNull();

    const arrivedSnap = evaluateVehicleAtTime(seed, pair, startClock + predicted!, wibMin + predicted! / 60);
    expect(arrivedSnap.routeId).toBe(pair.outbound.id);
    expect(Math.abs(arrivedSnap.distanceAlongM - targetAlong)).toBeLessThanOrEqual(12);
  });

  it("reports distanceAlongM === 0 on outbound at TERMINAL_A_DWELL turnaround and surfaces it in findApproachingFromSimulator", () => {
    const singlePair = buildCorridorPairs([
      { ...ROUTES[0]!, vehicles: [{ ...seed, phaseFrac: 0 }] },
      ROUTES[1]!,
    ])[0]!;
    const s = singlePair.vehicles[0]!;
    // Find a clock tick where the vehicle is in TERMINAL_A_DWELL with routeId === outbound.id (tp >= 0.5)
    let foundClock: number | null = null;
    for (let t = 0; t <= 6500; t += 1) {
      const snap = evaluateVehicleAtTime(s, singlePair, t, 10 * 60);
      if (snap.phase === "TERMINAL_A_DWELL" && snap.routeId === singlePair.outbound.id) {
        expect(snap.distanceAlongM).toBe(0);
        foundClock = t;
        break;
      }
    }
    expect(foundClock).not.toBeNull();
    const candidates = findApproachingFromSimulator(singlePair, singlePair.outbound.id, 150, foundClock!, 10 * 60, 0);
    expect(candidates.some((c) => c.vehicle.id === s.id)).toBe(true);
  });
});
