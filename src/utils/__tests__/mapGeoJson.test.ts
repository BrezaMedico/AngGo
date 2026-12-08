import { describe, expect, it } from "vitest";
import { MAP_COLORS } from "@/constants/palette";
import type { MatchedItinerary, RouteData } from "@/types/transit";
import { buildNetworkGeoJson, buildSplitRideGeoJson } from "../mapGeoJson";

function mockRoute(id: string, code: string, regionSlug: string): RouteData {
  return {
    id,
    code,
    name: `${regionSlug} ${code}`,
    area: regionSlug,
    regionSlug,
    direction: "OUTBOUND",
    directionLabel: "A -> B",
    originName: "A",
    destName: "B",
    fareIdr: 0,
    totalLengthM: 1000,
    polyline: [[106.8, -6.2], [106.81, -6.21]],
    waypoints: [],
    vehicles: [],
  };
}

describe("buildNetworkGeoJson & buildSplitRideGeoJson", () => {
  const routes = [
    mockRoute("DKI-JAK10-OUTBOUND", "JAK.10", "dki-jakarta"),
    mockRoute("KOTA-BOGOR-01-OUTBOUND", "01", "kota-bogor"),
    mockRoute("KAB-BOGOR-01-OUTBOUND", "01", "kab-bogor"),
  ];

  it("returns empty GeoJSON when no corridor or vehicle is selected", () => {
    expect(buildNetworkGeoJson(routes, 12.5, null).features).toHaveLength(0);
  });

  it("returns only matching composite region::code track", () => {
    const fc = buildNetworkGeoJson(routes, 12.5, "kota-bogor::01");
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]?.properties?.routeId).toBe("KOTA-BOGOR-01-OUTBOUND");
    expect(fc.features[0]?.properties?.isHighlighted).toBe(1);
  });

  it("returns only matching single route code or routeId", () => {
    const fc = buildNetworkGeoJson(routes, 12.5, "JAK.10");
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]?.properties?.code).toBe("JAK.10");
  });

  it("splits active ride geometry cleanly into faded blue passed & bright light-blue remaining", () => {
    const poly = [[106.8, -6.24], [106.8, -6.22], [106.8, -6.2]] as const;
    const itinerary: MatchedItinerary = {
      id: "test-itin",
      kind: "DIRECT",
      legs: [
        {
          routeId: "DKI-JAK10-OUTBOUND",
          routeCode: "JAK.10",
          routeName: "Koridor Test",
          routeColor: "#0EA5E9",
          direction: "OUTBOUND",
          directionLabel: "A -> B",
          boardingPoint: { lat: -6.24, lng: 106.8 },
          boardingStopName: "Halte A",
          boardingDistanceAlongM: 0,
          alightingPoint: { lat: -6.2, lng: 106.8 },
          alightingStopName: "Halte B",
          alightingDistanceAlongM: 4400,
          rideDistanceM: 4400,
          rideDurationSeconds: 700,
          legGeometry: [...poly],
          fullRouteGeometry: [...poly],
          nearestVehicle: null,
          fare: { routeCode: "JAK.10", fareType: "official", minIdr: 0, maxIdr: 0, label: "Gratis" },
        },
      ],
      transferCount: 0,
      walkToBoardDistanceM: 0,
      walkToBoardDurationSeconds: 0,
      needsWalkingToBoard: false,
      walkToBoard: null,
      walkFromAlightDistanceM: 0,
      transfer: null,
      totalFareLabel: "Gratis",
      totalEstimatedSeconds: 700,
      totalEstimatedMinutes: 12,
      steps: [],
    };

    const atStart = buildSplitRideGeoJson(itinerary, 0, poly, 0);
    expect(atStart.passed.features).toHaveLength(0);
    expect(atStart.remaining.features).toHaveLength(1);
    expect(atStart.remaining.features[0]?.properties?.color).toBe(MAP_COLORS.routeRemaining);

    const mid = buildSplitRideGeoJson(itinerary, 0, poly, 2200);
    expect(mid.passed.features).toHaveLength(1);
    expect(mid.remaining.features).toHaveLength(1);
    expect(mid.passed.features[0]?.properties?.color).toBe(MAP_COLORS.routePassed);
    expect(mid.remaining.features[0]?.properties?.color).toBe(MAP_COLORS.routeRemaining);

    const atEnd = buildSplitRideGeoJson(itinerary, 0, poly, 4400);
    expect(atEnd.passed.features).toHaveLength(1);
    expect(atEnd.remaining.features).toHaveLength(0);
  });
});
