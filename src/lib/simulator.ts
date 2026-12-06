import { samplePointAlongPolyline } from "./geo";
import type { RouteData, VehicleSeedData, VehicleSnapshot } from "./types";

/**
 * Computes deterministic vehicle position along real route geometry.
 * Labeled SIMULATION so real GPS ingest can override it seamlessly.
 */
export function computeSimulatedVehiclePosition(
  vehicle: VehicleSeedData,
  route: RouteData,
  nowMs: number = Date.now()
): VehicleSnapshot {
  const lengthM = Math.max(1, route.totalLengthM);
  const elapsedSec = Math.max(0, nowMs / 1000);
  const traveled = (vehicle.initialOffsetM + elapsedSec * vehicle.speedMps) % lengthM;
  const sampled = samplePointAlongPolyline(route.polyline, traveled);

  return {
    id: vehicle.id,
    routeId: route.id,
    routeCode: route.code,
    directionLabel: route.directionLabel,
    code: vehicle.code,
    plateNumber: vehicle.plateNumber,
    lat: Number(sampled.lat.toFixed(6)),
    lng: Number(sampled.lng.toFixed(6)),
    heading: Number(sampled.bearing.toFixed(1)),
    speedMps: vehicle.speedMps,
    distanceAlongM: Math.round(sampled.distanceAlongM),
    source: "SIMULATION",
    recordedAt: new Date(nowMs).toISOString(),
  };
}

