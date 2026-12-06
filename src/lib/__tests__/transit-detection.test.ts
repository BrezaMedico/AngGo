import { describe, expect, it } from "vitest";
import { buildTripSteps, checkTransitProximity } from "../transit-detection";
import type { MatchedItinerary } from "../types";

const TRANSFER_ITINERARY: MatchedItinerary = {
  id: "transfer-demo",
  kind: "TRANSFER",
  legs: [
    {
      routeId: "JAK.102-OUTBOUND",
      routeCode: "JAK.102",
      routeName: "Blok M - Lebak Bulus",
      direction: "OUTBOUND",
      directionLabel: "Blok M -> Lebak Bulus",
      boardingPoint: { lat: -6.2442, lng: 106.8012 },
      boardingStopName: "Terminal Blok M",
      boardingDistanceAlongM: 50,
      alightingPoint: { lat: -6.2891, lng: 106.7712 },
      alightingStopName: "Terminal Lebak Bulus",
      alightingDistanceAlongM: 6500,
      rideDistanceM: 6450,
      rideDurationSeconds: 1100,
      legGeometry: [],
      fullRouteGeometry: [],
      nearestVehicle: null,
    },
    {
      routeId: "JAK.95-OUTBOUND",
      routeCode: "JAK.95",
      routeName: "Lebak Bulus - Pasar Minggu",
      direction: "OUTBOUND",
      directionLabel: "Lebak Bulus -> Pasar Minggu",
      boardingPoint: { lat: -6.2891, lng: 106.7712 },
      boardingStopName: "Terminal Lebak Bulus",
      boardingDistanceAlongM: 20,
      alightingPoint: { lat: -6.2831, lng: 106.8437 },
      alightingStopName: "Terminal Pasar Minggu",
      alightingDistanceAlongM: 8100,
      rideDistanceM: 8080,
      rideDurationSeconds: 1400,
      legGeometry: [],
      fullRouteGeometry: [],
      nearestVehicle: null,
    },
  ],
  walkToBoardDistanceM: 210,
  walkToBoardDurationSeconds: 168,
  needsWalkingToBoard: true,
  walkToBoard: null,
  walkFromAlightDistanceM: 30,
  transfer: {
    name: "Terminal Lebak Bulus",
    lat: -6.2891,
    lng: 106.7712,
    distanceBetweenRoutesM: 42,
    firstRouteAlightAlongM: 6500,
    secondRouteBoardAlongM: 20,
  },
  totalEstimatedSeconds: 2800,
  totalEstimatedMinutes: 47,
  steps: [],
};

describe("transit detection & step builder", () => {
  it("builds sequential Indonesian steps including walking and transfer instructions", () => {
    const steps = buildTripSteps(TRANSFER_ITINERARY);
    expect(steps[0]).toContain("Jalan kaki 210 m");
    expect(steps[1]).toContain("Naik angkot JAK.102");
    expect(steps[1]).toContain("turun di Terminal Lebak Bulus");
    expect(steps[1]).toContain("lanjut angkot JAK.95");
  });

  it("triggers proximity alert inside configured radius and stays silent outside", () => {
    const far = checkTransitProximity(
      { lat: -6.27, lng: 106.78 },
      TRANSFER_ITINERARY,
      250
    );
    expect(far?.shouldAlert).toBe(false);

    // ~110 m north of Lebak Bulus
    const near = checkTransitProximity(
      { lat: -6.2881, lng: 106.7712 },
      TRANSFER_ITINERARY,
      250
    );
    expect(near?.shouldAlert).toBe(true);
    expect(near?.nextRouteCode).toBe("JAK.95");
    expect(near?.transferStopName).toBe("Terminal Lebak Bulus");
  });
});

