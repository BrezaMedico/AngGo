import { describe, expect, it } from "vitest";
import type { VehicleSnapshot } from "@/types/transit";
import { buildBezierArc } from "../bezierArc";
import { haversineLatLng } from "../geoDistance";
import { buildPickupArcGeoJson } from "../mapGeoJson";
import { computeTargetVehicleOpacity, VehicleFadeTracker } from "../vehicleVisibility";

function makeSnap(id: string, slot: number, lat = -6.2088, lng = 106.827): VehicleSnapshot {
  return {
    id, routeId: "JAK.10-OUTBOUND", routeCode: "JAK.10", fleetSlotIndex: slot,
    directionLabel: "A -> B", code: id, plateNumber: `B ${1000 + slot} JKL`,
    lat, lng, heading: 0, speedMps: 6, distanceAlongM: 500, operationalAlpha: 1,
    source: "SIMULATION", recordedAt: new Date().toISOString(),
  };
}

describe("camera zoom visibility & pickup arc threshold", () => {
  const bounds = { west: 106.79, east: 106.86, south: -6.24, north: -6.17 };
  const center = { lat: -6.2088, lng: 106.827 };

  it("hides normal vehicles at zoom < 12 while always showing the tracked vehicle", () => {
    const vNormal = makeSnap("v1", 0);
    const vTracked = makeSnap("v2", 4);
    expect(computeTargetVehicleOpacity(vNormal, { zoom: 11.4, is3D: false, cameraCenter: center, bounds, trackedVehicleId: "v2", nowMs: 1000 })).toBe(0);
    expect(computeTargetVehicleOpacity(vTracked, { zoom: 11.4, is3D: false, cameraCenter: center, bounds, trackedVehicleId: "v2", nowMs: 1000 })).toBe(1);
  });

  it("deterministically samples <= N_PER_TRAYEK (4) vehicles at zoom 12..13.5 and scales cleanly", () => {
    const fleet = [0, 1, 2, 3, 4, 5].map((s) => makeSnap(`v-${s}`, s));
    const shownLow = fleet.filter((v) => computeTargetVehicleOpacity(v, { zoom: 12.6, is3D: false, cameraCenter: center, bounds, trackedVehicleId: null, nowMs: 1000 }) > 0);
    const shownFull = fleet.filter((v) => computeTargetVehicleOpacity(v, { zoom: 14.5, is3D: false, cameraCenter: center, bounds, trackedVehicleId: null, nowMs: 1000 }) > 0);
    expect(shownLow.map((v) => v.id)).toEqual(["v-0", "v-1", "v-2", "v-3"]);
    expect(shownFull).toHaveLength(6);
  });

  it("culls vehicles outside viewport + margin and supports 300ms fade tracker", () => {
    const tracker = new VehicleFadeTracker();
    const inside = makeSnap("in", 0);
    const outside = makeSnap("out", 0, -6.5, 107.1);
    const res1 = tracker.step([inside, outside], { zoom: 15, is3D: false, cameraCenter: center, bounds, trackedVehicleId: null, nowMs: 100 });
    expect(res1.map((x) => x.vehicle.id)).toEqual(["in"]);
  });

  it("draws Bezier pickup arc strictly when distance > 300m", () => {
    const a = { lat: -6.2088, lng: 106.827 };
    const closeB = { lat: -6.2072, lng: 106.827 }; // ~178m
    const farB = { lat: -6.204, lng: 106.827 }; // ~534m
    expect(buildPickupArcGeoJson(a, closeB, haversineLatLng(a, closeB), 300).features).toHaveLength(0);
    expect(buildPickupArcGeoJson(a, farB, haversineLatLng(a, farB), 300).features).toHaveLength(1);
    expect(buildBezierArc(a, farB).length).toBeGreaterThanOrEqual(20);
  });
});

