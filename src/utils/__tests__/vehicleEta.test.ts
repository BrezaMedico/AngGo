import { describe, expect, it } from "vitest";
import type { RouteData, VehicleSnapshot } from "@/types/transit";
import { buildCorridorPairs, findApproachingFromSimulator } from "../fleetSimulator";
import { polylineLengthMeters } from "../geoDistance";
import { findNearestApproachingVehicles } from "../vehicleEta";

const SAMPLE_ROUTE: RouteData = {
  id: "JAK.10-OUTBOUND",
  code: "JAK.10",
  name: "Tanah Abang - Kota",
  area: "Jakarta Pusat",
  direction: "OUTBOUND",
  directionLabel: "Tanah Abang -> Kota",
  originName: "Tanah Abang",
  destName: "Kota",
  fareIdr: 0,
  totalLengthM: 5000,
  polyline: [[106.81, -6.185], [106.81, -6.14]],
  waypoints: [],
  vehicles: [],
};

function makeVeh(id: string, routeId: string, distanceAlongM: number, speedMps = 5): VehicleSnapshot {
  return {
    id, routeId, routeCode: "JAK.10", directionLabel: "Tanah Abang -> Kota",
    code: id, plateNumber: `B ${id} JKL`, lat: -6.17, lng: 106.81,
    heading: 0, speedMps, distanceAlongM, source: "SIMULATION",
    recordedAt: new Date().toISOString(),
  };
}

describe("findNearestApproachingVehicles", () => {
  it("excludes vehicles that have already passed the boarding point or belong to opposite direction", () => {
    const vehicles: VehicleSnapshot[] = [
      makeVeh("passed", "JAK.10-OUTBOUND", 2300, 5),
      makeVeh("opposite", "JAK.10-INBOUND", 1900, 5),
      makeVeh("far-behind", "JAK.10-OUTBOUND", 500, 5),
      makeVeh("closest", "JAK.10-OUTBOUND", 1400, 5),
    ];

    const approaching = findNearestApproachingVehicles(SAMPLE_ROUTE, vehicles, 2000);
    expect(approaching.map((a) => a.vehicle.id)).toEqual(["closest", "far-behind"]);
    expect(approaching[0]!.distanceAlongPolylineM).toBe(600);
    expect(approaching[0]!.etaSeconds).toBe(120);
    expect(approaching[0]!.etaMinutes).toBe(2);
  });

  it("findApproachingFromSimulator ignores opposite-direction vehicles and sorts by searah ETA", () => {
    const outCoords = [[106.8, -6.25], [106.8, -6.20]] as const;
    const inCoords = [[106.8, -6.20], [106.8, -6.25]] as const;
    const len = polylineLengthMeters(outCoords);
    const outRoute: RouteData = {
      ...SAMPLE_ROUTE,
      totalLengthM: len,
      polyline: [...outCoords],
      operatingHours: { openWib: "05:00", closeWib: "22:00", timezone: "Asia/Jakarta", isEstimated: false },
      vehicles: [
        // Slot 0: in INBOUND phase at t=0 (halfway through cycle -> returning south!)
        { id: "v-opp", code: "V0", plateNumber: "B 1 ANG", fleetSlotIndex: 0, initialOffsetM: 0, phaseFrac: 0.65, speedMps: 6, dwellSec: 20 },
        // Slot 1: slow OUTBOUND near start
        { id: "v-slow", code: "V1", plateNumber: "B 2 ANG", fleetSlotIndex: 1, initialOffsetM: 0, phaseFrac: 0.02, speedMps: 4, dwellSec: 20 },
        // Slot 2: fast OUTBOUND slightly behind or ahead
        { id: "v-fast", code: "V2", plateNumber: "B 3 ANG", fleetSlotIndex: 2, initialOffsetM: 0, phaseFrac: 0.1, speedMps: 9, dwellSec: 20 },
      ],
    };
    const inRoute: RouteData = { ...SAMPLE_ROUTE, id: "JAK.10-INBOUND", direction: "INBOUND", directionLabel: "Kota -> Tanah Abang", totalLengthM: len, polyline: [...inCoords], vehicles: [] };
    const pair = buildCorridorPairs([outRoute, inRoute])[0]!;
    const approaching = findApproachingFromSimulator(pair, outRoute.id, len * 0.75, 0, 10 * 60, 0);

    expect(approaching.length).toBeGreaterThan(0);
    expect(approaching.every((a) => a.vehicle.routeId === outRoute.id)).toBe(true);
    expect(approaching.some((a) => a.vehicle.id === "v-opp")).toBe(false);
    expect(approaching[0]!.etaSeconds).toBeLessThanOrEqual(approaching[approaching.length - 1]!.etaSeconds);
  });
});

