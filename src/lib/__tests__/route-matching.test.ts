import { describe, expect, it } from "vitest";
import { polylineLengthMeters } from "../geo";
import { matchItineraries } from "../route-matching";
import type { AngGoConfig } from "../config";
import type { Coordinate, RouteData, VehicleSnapshot } from "../types";

const CONFIG: AngGoConfig = {
  transferRadiusM: 300,
  walkThresholdM: 150,
  transitAlertRadiusM: 250,
  maxWalkToCorridorM: 1200,
  gpsFreshnessMs: 300_000,
};

function makeRoute(
  id: string,
  code: string,
  direction: "OUTBOUND" | "INBOUND",
  polyline: Coordinate[]
): RouteData {
  return {
    id,
    code,
    name: `${code} Test`,
    area: "Jakarta",
    direction,
    directionLabel: direction === "OUTBOUND" ? "A -> B" : "B -> A",
    originName: "Halte Awal",
    destName: "Halte Akhir",
    fareIdr: 0,
    totalLengthM: polylineLengthMeters(polyline),
    polyline,
    waypoints: [
      {
        id: `${id}-w1`,
        sequence: 1,
        name: "Titik Awal",
        lat: polyline[0]![1],
        lng: polyline[0]![0],
        distanceAlongM: 0,
        isTransferHub: false,
      },
      {
        id: `${id}-w2`,
        sequence: 2,
        name: "Simpang Tengah",
        lat: polyline[1]![1],
        lng: polyline[1]![0],
        distanceAlongM: polylineLengthMeters(polyline.slice(0, 2)),
        isTransferHub: true,
      },
      {
        id: `${id}-w3`,
        sequence: 3,
        name: "Titik Akhir",
        lat: polyline[polyline.length - 1]![1],
        lng: polyline[polyline.length - 1]![0],
        distanceAlongM: polylineLengthMeters(polyline),
        isTransferHub: false,
      },
    ],
    vehicles: [],
  };
}

describe("route matching & walking threshold", () => {
  // Route A runs south -> north along lng 106.80
  const routeNorth = makeRoute("R1-OUT", "JAK.10", "OUTBOUND", [
    [106.8, -6.24],
    [106.8, -6.22],
    [106.8, -6.2],
  ]);
  // Reverse route runs north -> south
  const routeSouth = makeRoute("R1-IN", "JAK.10", "INBOUND", [
    [106.8, -6.2],
    [106.8, -6.22],
    [106.8, -6.24],
  ]);
  // Route B runs west -> east crossing Simpang Tengah (-6.22, 106.80)
  const routeEast = makeRoute("R2-OUT", "JAK.48A", "OUTBOUND", [
    [106.79, -6.22],
    [106.8005, -6.22],
    [106.82, -6.22],
  ]);

  const vehicles: VehicleSnapshot[] = [
    {
      id: "v1",
      routeId: "R1-OUT",
      routeCode: "JAK.10",
      directionLabel: "A -> B",
      code: "JAK10-1",
      plateNumber: "B 1001 JKL",
      lat: -6.238,
      lng: 106.8,
      heading: 0,
      speedMps: 6,
      distanceAlongM: 220,
      source: "SIMULATION",
      recordedAt: new Date().toISOString(),
    },
  ];

  it("matches only the forward-direction route for a direct trip", () => {
    const matches = matchItineraries({
      origin: { lat: -6.235, lng: 106.8 },
      destination: { lat: -6.205, lng: 106.8 },
      routes: [routeNorth, routeSouth],
      vehicles,
      config: CONFIG,
    });

    expect(matches).toHaveLength(1);
    expect(matches[0]!.kind).toBe("DIRECT");
    expect(matches[0]!.legs[0]!.routeId).toBe("R1-OUT");
    expect(matches[0]!.needsWalkingToBoard).toBe(false);
  });

  it("flags needsWalkingToBoard when passenger is farther than walkThresholdM (150 m)", () => {
    // 0.003 deg east is ~332 m away (> 150 m threshold)
    const matches = matchItineraries({
      origin: { lat: -6.235, lng: 106.803 },
      destination: { lat: -6.205, lng: 106.8 },
      routes: [routeNorth],
      vehicles,
      config: CONFIG,
    });

    expect(matches).toHaveLength(1);
    expect(matches[0]!.needsWalkingToBoard).toBe(true);
    expect(matches[0]!.walkToBoardDistanceM).toBeGreaterThan(250);
  });

  it("finds a 1x transfer itinerary within transferRadiusM when no direct route exists", () => {
    const matches = matchItineraries({
      origin: { lat: -6.235, lng: 106.8 },
      destination: { lat: -6.22, lng: 106.818 },
      routes: [routeNorth, routeSouth, routeEast],
      vehicles,
      config: CONFIG,
    });

    expect(matches.length).toBeGreaterThan(0);
    const best = matches[0]!;
    expect(best.kind).toBe("TRANSFER");
    expect(best.legs.map((l) => l.routeCode)).toEqual(["JAK.10", "JAK.48A"]);
    expect(best.transfer).not.toBeNull();
    expect(best.transfer!.distanceBetweenRoutesM).toBeLessThanOrEqual(300);
    expect(best.steps.some((s) => s.includes("lanjut angkot JAK.48A"))).toBe(true);
  });
});

