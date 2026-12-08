import { describe, expect, it } from "vitest";
import type { AngGoConfig } from "@/constants/routes";
import type { Coordinate, RouteData, VehicleSnapshot } from "@/types/transit";
import { buildCorridorPairs, evaluateFleetAtTime } from "../fleetSimulator";
import { polylineLengthMeters } from "../geoDistance";
import { createInitialPickupSession } from "../pickupHelpers";
import { matchItineraries } from "../routeMatcher";

const CONFIG: AngGoConfig = {
  transferRadiusM: 300,
  walkThresholdM: 150,
  pickupArcThresholdM: 300,
  transitAlertRadiusM: 300,
  maxWalkToCorridorM: 1200,
  maxTransfers: 2,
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
      { id: `${id}-w1`, sequence: 1, name: "Titik Awal", lat: polyline[0]![1], lng: polyline[0]![0], distanceAlongM: 0, isTransferHub: false },
      { id: `${id}-w2`, sequence: 2, name: "Simpang Tengah", lat: polyline[1]![1], lng: polyline[1]![0], distanceAlongM: polylineLengthMeters(polyline.slice(0, 2)), isTransferHub: true },
      { id: `${id}-w3`, sequence: 3, name: "Titik Akhir", lat: polyline[polyline.length - 1]![1], lng: polyline[polyline.length - 1]![0], distanceAlongM: polylineLengthMeters(polyline), isTransferHub: false },
    ],
    vehicles: [],
  };
}

describe("route matching & walking threshold", () => {
  const routeNorth = makeRoute("R1-OUT", "JAK.10", "OUTBOUND", [[106.8, -6.24], [106.8, -6.22], [106.8, -6.2]]);
  const routeSouth = makeRoute("R1-IN", "JAK.10", "INBOUND", [[106.8, -6.2], [106.8, -6.22], [106.8, -6.24]]);
  const routeEast = makeRoute("R2-OUT", "JAK.48A", "OUTBOUND", [[106.79, -6.22], [106.8005, -6.22], [106.82, -6.22]]);

  const vehicles: VehicleSnapshot[] = [
    {
      id: "v1", routeId: "R1-OUT", routeCode: "JAK.10", directionLabel: "A -> B",
      code: "JAK10-1", plateNumber: "B 1001 JKL", lat: -6.238, lng: 106.8,
      heading: 0, speedMps: 6, distanceAlongM: 220, source: "SIMULATION",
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

  it("prefers a corridor with a real approaching searah angkot over an empty corridor", () => {
    const emptyNearRoute = makeRoute("R-EMPTY", "JAK.01", "OUTBOUND", [[106.8, -6.24], [106.8, -6.22], [106.8, -6.2]]);
    const activeRoute = makeRoute("R-ACTIVE", "JAK.02", "OUTBOUND", [[106.8015, -6.24], [106.8015, -6.22], [106.8015, -6.2]]);
    const activeFleet: VehicleSnapshot[] = [
      {
        id: "v-act", routeId: "R-ACTIVE", routeCode: "JAK.02", directionLabel: "A -> B",
        code: "JAK02-1", plateNumber: "B 2002 ANG", lat: -6.237, lng: 106.8015,
        heading: 0, speedMps: 6, distanceAlongM: 330, source: "SIMULATION",
        recordedAt: new Date().toISOString(),
      },
    ];
    const matches = matchItineraries({
      origin: { lat: -6.235, lng: 106.8 },
      destination: { lat: -6.205, lng: 106.8 },
      routes: [emptyNearRoute, activeRoute],
      vehicles: activeFleet,
      config: CONFIG,
    });
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(matches[0]!.legs[0]!.routeCode).toBe("JAK.02");
  });

  it("keeps the genuinely close approaching angkot instead of skipping to a distant (>3km) unit", () => {
    const out = makeRoute("J99-OUT", "JAK.99", "OUTBOUND", [[106.8, -6.26], [106.8, -6.22], [106.8, -6.18]]);
    const inb = makeRoute("J99-IN", "JAK.99", "INBOUND", [[106.8, -6.18], [106.8, -6.22], [106.8, -6.26]]);
    out.vehicles = [
      { id: "V-CLOSE", code: "V1", plateNumber: "B 1 ANG", corridorCode: "JAK.99", fleetSlotIndex: 0, initialOffsetM: 0, phaseFrac: 0.14, speedMps: 6, dwellSec: 20 },
      { id: "V-FAR", code: "V2", plateNumber: "B 2 ANG", corridorCode: "JAK.99", fleetSlotIndex: 1, initialOffsetM: 0, phaseFrac: 0.01, speedMps: 6, dwellSec: 20 },
    ];
    const pairs = buildCorridorPairs([out, inb]);
    const wibMin = 10 * 60;
    const fleet = evaluateFleetAtTime(pairs, 0, wibMin);
    const passengerOrigin = { lat: -6.225, lng: 106.8027 }; // ~300m walk -> walkSec = 240s, close bus ~1.1km away (eta ~180s), far bus ~3.7km away
    const itin = matchItineraries({
      origin: passengerOrigin,
      destination: { lat: -6.185, lng: 106.8 },
      routes: [out, inb],
      vehicles: fleet,
      config: CONFIG,
      simClockSec: 0,
    })[0]!;

    const session = createInitialPickupSession({
      itinerary: itin,
      passengerPos: passengerOrigin,
      routes: [out, inb],
      pairs,
      simClockSec: 0,
      wibMinutes: wibMin,
    });
    expect(session.trackedVehicleId).toBe("V-CLOSE");
    expect(session.distanceToVehicleM ?? 9999).toBeLessThan(2000);
  });

  it("prefers a nearby direct route over a >1.5km walk alternative and rejects degenerate 150m transfer hops", () => {
    const closeDirect = makeRoute("D-CLOSE", "JAK.13", "OUTBOUND", [[106.8, -6.24], [106.8, -6.22], [106.8, -6.20]]);
    const farRoute = makeRoute("D-FAR", "JAK.54", "OUTBOUND", [[106.814, -6.24], [106.814, -6.22], [106.814, -6.20]]);
    const shortHop = makeRoute("T-HOP", "JAK.12", "OUTBOUND", [[106.8, -6.241], [106.8, -6.2395]]);
    const farDestOnly = makeRoute("D-DEST", "JAK.99", "OUTBOUND", [[106.8015, -6.2395], [106.8015, -6.20]]);
    const fleet: VehicleSnapshot[] = [
      {
        id: "v-far-close", routeId: "D-FAR", routeCode: "JAK.54", directionLabel: "A -> B",
        code: "J54-1", plateNumber: "B 5401 ANG", lat: -6.236, lng: 106.814,
        heading: 0, speedMps: 6, distanceAlongM: 440, source: "SIMULATION",
        recordedAt: new Date().toISOString(),
      },
      {
        id: "v-hop", routeId: "T-HOP", routeCode: "JAK.12", directionLabel: "A -> B",
        code: "J12-1", plateNumber: "B 1201 ANG", lat: -6.2408, lng: 106.8,
        heading: 0, speedMps: 6, distanceAlongM: 22, source: "SIMULATION",
        recordedAt: new Date().toISOString(),
      },
    ];
    const farConfig = { ...CONFIG, maxWalkToCorridorM: 1800 };
    const matches = matchItineraries({
      origin: { lat: -6.235, lng: 106.8 },
      destination: { lat: -6.205, lng: 106.8 },
      routes: [closeDirect, farRoute],
      vehicles: fleet,
      config: farConfig,
    });
    expect(matches[0]!.legs[0]!.routeCode).toBe("JAK.13");
    expect(matches[0]!.walkToBoardDistanceM).toBeLessThan(50);

    // Ensure 166m transfer hop (< MIN_TRANSFER_LEG_RIDE_M 450m) is rejected
    const hopCheck = matchItineraries({
      origin: { lat: -6.241, lng: 106.8 },
      destination: { lat: -6.205, lng: 106.8015 },
      routes: [shortHop, farDestOnly],
      vehicles: fleet,
      config: { ...CONFIG, maxWalkToCorridorM: 120 },
    });
    expect(hopCheck.some((m) => m.kind === "TRANSFER" && m.legs[0]!.routeCode === "JAK.12")).toBe(false);
  });
});

