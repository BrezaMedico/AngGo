import { describe, expect, it } from "vitest";
import { EXCLUDED_EXTERNAL_TERMS, JABODETABEK_REGIONS, JABODETABEK_STRICT_BOUNDS } from "@/constants/regions";
import { getAngGoConfig } from "@/constants/routes";
import {
  getAllRoutes,
  getExcludedRoutesReport,
  getPendingGeometryRoutes,
  getRegionsManifest,
} from "@/services/transitRepoService";
import { buildCorridorPairs, evaluateFleetAtTime } from "../fleetSimulator";
import { matchItineraries } from "../routeMatcher";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsExcludedExternalTerm(text: string): string | null {
  for (const term of EXCLUDED_EXTERNAL_TERMS) {
    const rx = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
    if (rx.test(text)) return term;
  }
  return null;
}

function insideStrictBounds(lng: number, lat: number): boolean {
  return (
    lat >= JABODETABEK_STRICT_BOUNDS.minLat &&
    lat <= JABODETABEK_STRICT_BOUNDS.maxLat &&
    lng >= JABODETABEK_STRICT_BOUNDS.minLng &&
    lng <= JABODETABEK_STRICT_BOUNDS.maxLng
  );
}

describe("Jabodetabek route coverage & spatial integrity", () => {
  it("covers all 9 Jabodetabek regions with PEMERINTAH and SWASTA fleets", async () => {
    const manifest = getRegionsManifest();
    const allRoutes = await getAllRoutes();

    expect(manifest).not.toBeNull();
    expect(manifest!.regions).toHaveLength(9);

    for (const reg of JABODETABEK_REGIONS) {
      const entry = manifest!.regions.find((m) => m.slug === reg.slug);
      expect(entry, `Missing region ${reg.slug}`).toBeDefined();
      expect(entry!.corridorCount).toBeGreaterThan(0);
      expect(entry!.directionalRouteCount).toBe(entry!.corridorCount * 2);
    }

    expect(allRoutes).toHaveLength(manifest!.totalDirectionalRoutes);
    expect(allRoutes.some((r) => r.fleetCategory === "PEMERINTAH")).toBe(true);
    expect(allRoutes.some((r) => r.fleetCategory === "SWASTA")).toBe(true);
  });

  it("has zero duplicate (regionSlug, code, direction) keys and valid WGS84 coordinates inside Jabodetabek", async () => {
    const allRoutes = await getAllRoutes();
    const seenKeys = new Set<string>();

    for (const route of allRoutes) {
      const key = `${route.regionSlug ?? "default"}::${route.code}::${route.direction}`;
      expect(seenKeys.has(key), `Duplicate route key: ${key}`).toBe(false);
      seenKeys.add(key);

      expect(route.polyline.length).toBeGreaterThanOrEqual(2);
      expect(route.totalLengthM).toBeGreaterThan(0);
      expect(route.operatingHours?.openWib).toBeTruthy();
      expect(route.source).toBeTruthy();
      expect(route.license).toBeTruthy();

      let insideCount = 0;
      for (const [lng, lat] of route.polyline) {
        expect(Number.isFinite(lng) && Number.isFinite(lat)).toBe(true);
        expect(Math.abs(lat)).toBeLessThanOrEqual(90);
        expect(Math.abs(lng)).toBeLessThanOrEqual(180);
        if (insideStrictBounds(lng, lat)) insideCount += 1;
      }

      const ratio = insideCount / route.polyline.length;
      expect(ratio, `Out-of-bounds geometry on ${route.id}`).toBeGreaterThanOrEqual(0.95);

      const badTerm = containsExcludedExternalTerm(`${route.name} ${route.originName} ${route.destName}`);
      expect(badTerm, `Unexpected external term on ${route.id}`).toBeNull();
    }
  });

  it("preserves core Jakarta corridors and matches itineraries across Jakarta and Kota Bogor", async () => {
    const allRoutes = await getAllRoutes();
    const manifest = getRegionsManifest();
    const pairs = buildCorridorPairs(allRoutes);
    expect(pairs).toHaveLength(manifest!.totalCorridors);

    const coreJakarta = ["JAK.10", "JAK.07", "JAK.31", "JAK.95", "JAK.102"];
    for (const code of coreJakarta) {
      expect(allRoutes.some((r) => r.code === code)).toBe(true);
    }

    const vehicles = evaluateFleetAtTime(pairs, 1_700_000_000, 600);
    const config = getAngGoConfig();

    const jak10 = allRoutes.find((r) => r.code === "JAK.10" && r.direction === "OUTBOUND")!;
    const jakStart = jak10.polyline[1]!;
    const jakEnd = jak10.polyline[Math.max(2, jak10.polyline.length - 2)]!;
    const jakMatches = matchItineraries({
      origin: { lat: jakStart[1], lng: jakStart[0] },
      destination: { lat: jakEnd[1], lng: jakEnd[0] },
      routes: allRoutes,
      vehicles,
      config,
    });
    expect(jakMatches.length).toBeGreaterThan(0);

    const bogorRoute = allRoutes.find((r) => r.regionSlug === "kota-bogor" && r.direction === "OUTBOUND")!;
    const bStart = bogorRoute.polyline[0]!;
    const bEnd = bogorRoute.polyline[Math.max(1, Math.floor(bogorRoute.polyline.length * 0.7))]!;
    const bogorMatches = matchItineraries({
      origin: { lat: bStart[1], lng: bStart[0] },
      destination: { lat: bEnd[1], lng: bEnd[0] },
      routes: allRoutes,
      vehicles,
      config,
    });
    expect(bogorMatches.length).toBeGreaterThan(0);
    expect(bogorMatches.some((m) => m.legs.some((l) => l.routeCode === bogorRoute.code))).toBe(true);
  });

  it("records verified unmapped trayeks in pending_geometry without synthetic polylines and logs excluded externals", () => {
    const pending = getPendingGeometryRoutes();
    const excluded = getExcludedRoutesReport();

    expect(pending.length).toBeGreaterThan(0);
    for (const item of pending) {
      expect(item.status).toBe("pending_geometry");
      expect(item.reason.length).toBeGreaterThan(5);
      expect(item.sourceReference.length).toBeGreaterThan(3);
      expect("polyline" in item).toBe(false);
    }
    expect(excluded.length).toBeGreaterThan(0);
  });

  it("uses authentic Jabodetabek colors, regional plates, larger fleets, and varied speeds per corridor", async () => {
    const allRoutes = await getAllRoutes();
    const outRoutes = allRoutes.filter((r) => r.direction === "OUTBOUND");

    for (const r of outRoutes) {
      expect(r.vehicles.length).toBeGreaterThanOrEqual(5);
      const speeds = r.vehicles.map((v) => v.speedMps);
      const spread = Math.max(...speeds) - Math.min(...speeds);
      expect(spread, `Narrow speed spread on ${r.id}`).toBeGreaterThanOrEqual(3);
      if (r.regionSlug === "kota-bogor" || r.regionSlug === "kab-bogor") {
        expect(r.vehicles.every((v) => v.plateNumber.startsWith("F "))).toBe(true);
      }
    }

    const jak = outRoutes.find((r) => r.code === "JAK.10");
    const bogor = outRoutes.find((r) => r.regionSlug === "kota-bogor");
    const bekasi = outRoutes.find((r) => r.regionSlug === "kota-bekasi");
    const kwk = outRoutes.find((r) => r.code === "S14");

    expect(jak?.color).toBe("#0EA5E9");
    expect(jak?.vehicles.length).toBe(8);
    expect(bogor?.color).toBe("#15803D");
    expect(bekasi?.color).toBe("#EA580C");
    expect(kwk?.color).toBe("#B91C1C");
  });
});

