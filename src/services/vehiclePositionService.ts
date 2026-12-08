import { getAngGoConfig } from "@/constants/routes";
import type { RouteData, VehicleSnapshot } from "@/types/transit";
import { buildCorridorPairs, evaluateFleetAtTime } from "@/utils/fleetSimulator";
import { getWibMinutesOfDay } from "@/utils/operatingHours";
import { snapPointToPolyline } from "@/utils/polylineSnap";
import { getPrismaClient } from "./prismaClient";
import { getAllRoutes } from "./transitRepoService";

const memoryGpsPositions = new Map<string, VehicleSnapshot>();

export async function getLiveVehicles(routeIds?: readonly string[], nowMs: number = Date.now()): Promise<VehicleSnapshot[]> {
  const config = getAngGoConfig();
  const routes = await getAllRoutes();
  const routeMap = new Map(routes.map((r) => [r.id, r]));
  const filterSet = routeIds && routeIds.length > 0 ? new Set(routeIds) : null;
  const prisma = getPrismaClient();
  const latestGps = new Map<string, VehicleSnapshot>();

  if (prisma) {
    try {
      const cutoff = new Date(nowMs - config.gpsFreshnessMs);
      const gpsRows = await prisma.vehiclePosition.findMany({
        where: { source: "GPS", recordedAt: { gte: cutoff } },
        orderBy: { recordedAt: "desc" },
        distinct: ["vehicleId"],
        include: { vehicle: true },
      });
      for (const row of gpsRows) {
        const route = routeMap.get(row.vehicle.routeId);
        if (!route) continue;
        latestGps.set(row.vehicleId, {
          id: row.vehicleId, routeId: route.id, routeCode: route.code, directionLabel: route.directionLabel,
          code: row.vehicle.code, plateNumber: row.vehicle.plateNumber, lat: row.lat, lng: row.lng,
          heading: row.heading, speedMps: row.speedMps, distanceAlongM: row.distanceAlongM,
          source: "GPS", recordedAt: row.recordedAt.toISOString(),
        });
      }
    } catch { /* Fallback to simulator/memory */ }
  }

  for (const [id, snap] of memoryGpsPositions.entries()) {
    if (nowMs - new Date(snap.recordedAt).getTime() <= config.gpsFreshnessMs && !latestGps.has(id)) {
      latestGps.set(id, snap);
    }
  }

  const pairs = buildCorridorPairs(routes);
  const simFleet = evaluateFleetAtTime(pairs, nowMs / 1000, getWibMinutesOfDay(nowMs));
  const snapshots: VehicleSnapshot[] = [];
  for (const simSnap of simFleet) {
    const effective = latestGps.get(simSnap.id) ?? simSnap;
    if (filterSet && !filterSet.has(effective.routeId)) continue;
    snapshots.push(effective);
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
    if (v) { matchedRoute = route; matchedVehicle = v; break; }
  }
  if (!matchedRoute || !matchedVehicle) return { ok: false, error: `Unknown vehicleId: ${input.vehicleId}` };

  const snap = snapPointToPolyline({ lat: input.lat, lng: input.lng }, matchedRoute.polyline);
  const recordedDate = input.recordedAt ? new Date(input.recordedAt) : new Date();
  const snapshot: VehicleSnapshot = {
    id: matchedVehicle.id, routeId: matchedRoute.id, routeCode: matchedRoute.code,
    directionLabel: matchedRoute.directionLabel, code: matchedVehicle.code, plateNumber: matchedVehicle.plateNumber,
    lat: Number(input.lat.toFixed(6)), lng: Number(input.lng.toFixed(6)),
    heading: Number((input.heading ?? snap.bearing).toFixed(1)), speedMps: input.speedMps ?? matchedVehicle.speedMps,
    distanceAlongM: Math.round(snap.distanceAlongRouteM), source: "GPS", recordedAt: recordedDate.toISOString(),
  };

  memoryGpsPositions.set(matchedVehicle.id, snapshot);
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.vehiclePosition.create({ data: { vehicleId: matchedVehicle.id, lat: snapshot.lat, lng: snapshot.lng, heading: snapshot.heading, speedMps: snapshot.speedMps, distanceAlongM: snapshot.distanceAlongM, source: "GPS", recordedAt: recordedDate } });
    } catch { /* Non-fatal in fallback mode */ }
  }
  return { ok: true, snapshot };
}
