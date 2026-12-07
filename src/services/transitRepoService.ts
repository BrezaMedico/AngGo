import fs from "node:fs";
import path from "node:path";
import rawLegacyData from "@/data/mock/jabodetabek-routes.json";
import { JABODETABEK_REGIONS } from "@/constants/regions";
import { DEFAULT_OPERATING_HOURS } from "@/constants/transitConfig";
import type {
  Coordinate,
  ExcludedRouteNote,
  FleetCategory,
  PendingGeometryRoute,
  RegionsManifest,
  RouteData,
} from "@/types/transit";
import { getPrismaClient } from "./prismaClient";

const REGIONS_DIR = path.resolve(process.cwd(), "src/data/regions");
const regionCache = new Map<string, RouteData[]>();
let manifestCache: (RegionsManifest & { excluded?: Array<{ code?: string; name?: string; region?: string; reason: string }> }) | null = null;
let pendingCache: PendingGeometryRoute[] | null = null;

function normalizeRoutes(rawList: readonly RouteData[]): RouteData[] {
  return rawList.map((raw) => ({
    ...raw,
    direction: raw.direction === "INBOUND" ? "INBOUND" : "OUTBOUND",
    operatingHours: raw.operatingHours ?? { ...DEFAULT_OPERATING_HOURS },
    fareType: raw.fareType ?? "official",
    polyline: Array.isArray(raw.polyline) ? (raw.polyline as Coordinate[]) : [],
  }));
}

export function getRegionsManifest(): RegionsManifest | null {
  if (manifestCache) return manifestCache;
  const manifestPath = path.join(REGIONS_DIR, "manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  manifestCache = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as RegionsManifest & {
    excluded?: Array<{ code?: string; name?: string; region?: string; reason: string }>;
  };
  return manifestCache;
}

export function getPendingGeometryRoutes(): PendingGeometryRoute[] {
  if (pendingCache) return pendingCache;
  const pendingPath = path.join(REGIONS_DIR, "pending-geometry.json");
  if (!fs.existsSync(pendingPath)) return [];
  const parsed = JSON.parse(fs.readFileSync(pendingPath, "utf8")) as { routes?: PendingGeometryRoute[] };
  pendingCache = parsed.routes ?? [];
  return pendingCache;
}

export function getExcludedRoutesReport(): readonly ExcludedRouteNote[] {
  const m = manifestCache ?? (getRegionsManifest() as (RegionsManifest & {
    excluded?: Array<{ code?: string; name?: string; region?: string; reason: string }>;
  }) | null);
  if (m?.excluded?.length) {
    return m.excluded.map((e) => ({
      area: `${e.code ?? ""} ${e.name ?? e.region ?? "Luar Jabodetabek"}`.trim(),
      reason: e.reason,
    }));
  }
  return (rawLegacyData as { excludedRoutes?: ExcludedRouteNote[] }).excludedRoutes ?? [];
}

function readRegionFromDisk(slug: string): RouteData[] {
  const cached = regionCache.get(slug);
  if (cached) return cached;
  const filePath = path.join(REGIONS_DIR, `${slug}.json`);
  if (!fs.existsSync(filePath)) return [];
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as { routes?: RouteData[] };
  const normalized = normalizeRoutes(parsed.routes ?? []);
  regionCache.set(slug, normalized);
  return normalized;
}

export async function getStorageMode(): Promise<"neon" | "seed-fallback"> {
  const prisma = getPrismaClient();
  if (!prisma) return "seed-fallback";
  try {
    await prisma.$queryRaw`SELECT 1`;
    return "neon";
  } catch {
    return "seed-fallback";
  }
}

export async function getRoutesByRegions(
  regionSlugs?: readonly string[],
  category?: FleetCategory
): Promise<RouteData[]> {
  const targetSlugs =
    regionSlugs && regionSlugs.length > 0
      ? regionSlugs.filter((s) => JABODETABEK_REGIONS.some((r) => r.slug === s))
      : JABODETABEK_REGIONS.map((r) => r.slug);

  let routes: RouteData[] = [];
  for (const slug of targetSlugs) {
    routes.push(...readRegionFromDisk(slug));
  }

  if (routes.length === 0) {
    routes = normalizeRoutes((rawLegacyData as unknown as { routes: RouteData[] }).routes);
  }

  if (category) {
    routes = routes.filter((r) => (r.fleetCategory ?? "PEMERINTAH") === category);
  }
  return routes;
}

export async function getAllRoutes(): Promise<RouteData[]> {
  return getRoutesByRegions();
}
