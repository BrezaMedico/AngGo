import rawSeedData from "@/data/jabodetabek-routes.json";
import { getAngGoConfig } from "./config";
import { snapPointToPolyline } from "./geo";
import { getPrismaClient } from "./prisma";
import { computeSimulatedVehiclePosition } from "./simulator";
import type {
  Coordinate,
  RouteData,
  VehicleSnapshot,
} from "./types";

function normalizeSeedRoute(raw: (typeof rawSeedData.routes)[number]): RouteData {
  return {
    id: raw.id,
    code: raw.code,
    name: raw.name,
    area: raw.area,
    direction: raw.direction === "INBOUND" ? "INBOUND" : "OUTBOUND",
    directionLabel: raw.directionLabel,
    originName: raw.originName,
    destName: raw.destName,
    fareIdr: raw.fareIdr,
    totalLengthM: raw.totalLengthM,
    polyline: parsePolylineJson(raw.polyline),
    waypoints: raw.waypoints,
    vehicles: raw.vehicles,
  };
}

const seedRoutes: RouteData[] = rawSeedData.routes.map(normalizeSeedRoute);

// In-memory GPS overrides when running without Neon DATABASE_URL configured
const memoryGpsPositions = new Map<string, VehicleSnapshot>();

function parsePolylineJson(value: unknown): Coordinate[] {
  if (!Array.isArray(value)) return [];
  const coords: Coordinate[] = [];
  for (const item of value) {
    if (
      Array.isArray(item) &&
      item.length >= 2 &&
      typeof item[0] === "number" &&
      typeof item[1] === "number"
    ) {
      coords.push([item[0], item[1]]);
    }
  }
  return coords;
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

export async function getAllRoutes(): Promise<RouteData[]> {
  const prisma = getPrismaClient();
  if (!prisma) {
    // shortcut: seed-fallback active when DATABASE_URL is unset; configure Neon DATABASE_URL in .env for PostgreSQL persistence
    return seedRoutes;
  }

  try {
    const dbRoutes = await prisma.route.findMany({
      orderBy: [{ code: "asc" }, { direction: "asc" }],
      include: {
        waypoints: { orderBy: { sequence: "asc" } },
        vehicles: { where: { isActive: true }, orderBy: { id: "asc" } },
      },
    });
    if (dbRoutes.length === 0) return seedRoutes;

    return dbRoutes.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      area: r.area,
      direction: r.direction,
      directionLabel: r.directionLabel,
      originName: r.originName,
      destName: r.destName,
      fareIdr: r.fareIdr,
      totalLengthM: r.totalLengthM,
      polyline: parsePolylineJson(r.polyline),
      waypoints: r.waypoints.map((w) => ({
        id: w.id,
        sequence: w.sequence,
        name: w.name,
        lat: w.lat,
        lng: w.lng,
        distanceAlongM: w.distanceAlongM,
        isTransferHub: w.isTransferHub,
      })),
      vehicles: r.vehicles.map((v) => ({
        id: v.id,
        code: v.code,
        plateNumber: v.plateNumber,
        initialOffsetM: v.initialOffsetM,
        speedMps: v.speedMps,
      })),
    }));
  } catch {
    return seedRoutes;
  }
}

export async function getLiveVehicles(
  routeIds?: readonly string[],
  nowMs: number = Date.now()
): Promise<VehicleSnapshot[]> {
  const config = getAngGoConfig();
  const routes = await getAllRoutes();
  const routeMap = new Map(routes.map((r) => [r.id, r]));
  const filterSet =
    routeIds && routeIds.length > 0 ? new Set(routeIds) : null;

  const prisma = getPrismaClient();
  const latestGpsByVehicle = new Map<string, VehicleSnapshot>();

  if (prisma) {
    try {
      const cutoff = new Date(nowMs - config.gpsFreshnessMs);
      const gpsRows = await prisma.vehiclePosition.findMany({
        where: {
          source: "GPS",
          recordedAt: { gte: cutoff },
        },
        orderBy: { recordedAt: "desc" },
        distinct: ["vehicleId"],
        include: {
          vehicle: true,
        },
      });
      for (const row of gpsRows) {
        const route = routeMap.get(row.vehicle.routeId);
        if (!route) continue;
        latestGpsByVehicle.set(row.vehicleId, {
          id: row.vehicleId,
          routeId: route.id,
          routeCode: route.code,
          directionLabel: route.directionLabel,
          code: row.vehicle.code,
          plateNumber: row.vehicle.plateNumber,
          lat: row.lat,
          lng: row.lng,
          heading: row.heading,
          speedMps: row.speedMps,
          distanceAlongM: row.distanceAlongM,
          source: "GPS",
          recordedAt: row.recordedAt.toISOString(),
        });
      }
    } catch {
      // Fallback to simulator/in-memory if Neon cold start or transient failure occurs
    }
  }

  for (const [id, snap] of memoryGpsPositions.entries()) {
    const age = nowMs - new Date(snap.recordedAt).getTime();
    if (age <= config.gpsFreshnessMs && !latestGpsByVehicle.has(id)) {
      latestGpsByVehicle.set(id, snap);
    }
  }

  const snapshots: VehicleSnapshot[] = [];
  for (const route of routes) {
    if (filterSet && !filterSet.has(route.id)) continue;
    for (const vehicle of route.vehicles) {
      const gps = latestGpsByVehicle.get(vehicle.id);
      if (gps) {
        snapshots.push(gps);
      } else {
        snapshots.push(computeSimulatedVehiclePosition(vehicle, route, nowMs));
      }
    }
  }

  return snapshots;
}

export interface IngestPositionInput {
  vehicleId: string;
  lat: number;
  lng: number;
  heading?: number;
  speedMps?: number;
  recordedAt?: string;
}

export async function recordVehicleGpsPosition(
  input: IngestPositionInput
): Promise<{ ok: true; snapshot: VehicleSnapshot } | { ok: false; error: string }> {
  const routes = await getAllRoutes();
  let matchedRoute: RouteData | null = null;
  let matchedVehicle: RouteData["vehicles"][number] | null = null;

  for (const route of routes) {
    const v = route.vehicles.find((item) => item.id === input.vehicleId);
    if (v) {
      matchedRoute = route;
      matchedVehicle = v;
      break;
    }
  }

  if (!matchedRoute || !matchedVehicle) {
    return { ok: false, error: `Unknown vehicleId: ${input.vehicleId}` };
  }

  const snap = snapPointToPolyline(
    { lat: input.lat, lng: input.lng },
    matchedRoute.polyline
  );
  const recordedDate = input.recordedAt
    ? new Date(input.recordedAt)
    : new Date();
  const heading = input.heading ?? snap.bearing;
  const speedMps = input.speedMps ?? matchedVehicle.speedMps;

  const snapshot: VehicleSnapshot = {
    id: matchedVehicle.id,
    routeId: matchedRoute.id,
    routeCode: matchedRoute.code,
    directionLabel: matchedRoute.directionLabel,
    code: matchedVehicle.code,
    plateNumber: matchedVehicle.plateNumber,
    lat: Number(input.lat.toFixed(6)),
    lng: Number(input.lng.toFixed(6)),
    heading: Number(heading.toFixed(1)),
    speedMps,
    distanceAlongM: Math.round(snap.distanceAlongRouteM),
    source: "GPS",
    recordedAt: recordedDate.toISOString(),
  };

  memoryGpsPositions.set(matchedVehicle.id, snapshot);

  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.vehiclePosition.create({
        data: {
          vehicleId: matchedVehicle.id,
          lat: snapshot.lat,
          lng: snapshot.lng,
          heading: snapshot.heading,
          speedMps: snapshot.speedMps,
          distanceAlongM: snapshot.distanceAlongM,
          source: "GPS",
          recordedAt: recordedDate,
        },
      });
    } catch {
      // Non-fatal if DB unavailable in seed-fallback demo mode
    }
  }

  return { ok: true, snapshot };
}
