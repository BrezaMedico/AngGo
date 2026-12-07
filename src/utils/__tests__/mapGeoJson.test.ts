import { describe, expect, it } from "vitest";
import type { RouteData } from "@/types/transit";
import { buildNetworkGeoJson } from "../mapGeoJson";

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

describe("buildNetworkGeoJson on-demand tracks", () => {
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
});

