import { describe, expect, it } from "vitest";
import { findNearestApproachingVehicles } from "../vehicle-eta";
import type { RouteData, VehicleSnapshot } from "../types";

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
  polyline: [
    [106.81, -6.185],
    [106.81, -6.14],
  ],
  waypoints: [],
  vehicles: [],
};

function makeVeh(
  id: string,
  routeId: string,
  distanceAlongM: number,
  speedMps = 5
): VehicleSnapshot {
  return {
    id,
    routeId,
    routeCode: "JAK.10",
    directionLabel: "Tanah Abang -> Kota",
    code: id,
    plateNumber: `B ${id} JKL`,
    lat: -6.17,
    lng: 106.81,
    heading: 0,
    speedMps,
    distanceAlongM,
    source: "SIMULATION",
    recordedAt: new Date().toISOString(),
  };
}

describe("findNearestApproachingVehicles", () => {
  it("excludes vehicles that have already passed the boarding point or belong to opposite direction", () => {
    const vehicles: VehicleSnapshot[] = [
      makeVeh("passed", "JAK.10-OUTBOUND", 2300, 5), // passed 2000 m boarding point
      makeVeh("opposite", "JAK.10-INBOUND", 1900, 5), // wrong direction
      makeVeh("far-behind", "JAK.10-OUTBOUND", 500, 5), // 1500 m away -> 300 s -> 5 min
      makeVeh("closest", "JAK.10-OUTBOUND", 1400, 5), // 600 m away -> 120 s -> 2 min
    ];

    const approaching = findNearestApproachingVehicles(
      SAMPLE_ROUTE,
      vehicles,
      2000
    );

    expect(approaching.map((a) => a.vehicle.id)).toEqual([
      "closest",
      "far-behind",
    ]);
    expect(approaching[0]!.distanceAlongPolylineM).toBe(600);
    expect(approaching[0]!.etaSeconds).toBe(120);
    expect(approaching[0]!.etaMinutes).toBe(2);
  });
});

