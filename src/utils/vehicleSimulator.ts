import type { RouteData, VehicleSeedData, VehicleSnapshot } from "@/types/transit";
import { buildCorridorPairs, evaluateVehicleAtTime } from "./fleetSimulator";
import { getWibMinutesOfDay } from "./operatingHours";
import { samplePointAlongPolyline } from "./polylineSample";

export function computeSimulatedVehiclePosition(
  vehicle: VehicleSeedData,
  route: RouteData,
  nowMs: number = Date.now()
): VehicleSnapshot {
  const pair = buildCorridorPairs([route])[0];
  if (pair) {
    return evaluateVehicleAtTime(vehicle, pair, nowMs / 1000, getWibMinutesOfDay(nowMs));
  }
  const lengthM = Math.max(1, route.totalLengthM);
  const traveled = (vehicle.initialOffsetM + Math.max(0, nowMs / 1000) * vehicle.speedMps) % lengthM;
  const sampled = samplePointAlongPolyline(route.polyline, traveled);
  return {
    id: vehicle.id,
    routeId: route.id,
    routeCode: route.code,
    corridorColor: route.color,
    fleetSlotIndex: vehicle.fleetSlotIndex ?? 0,
    directionLabel: route.directionLabel,
    code: vehicle.code,
    plateNumber: vehicle.plateNumber,
    lat: Number(sampled.lat.toFixed(6)),
    lng: Number(sampled.lng.toFixed(6)),
    heading: Number(sampled.bearing.toFixed(1)),
    speedMps: vehicle.speedMps,
    distanceAlongM: Math.round(sampled.distanceAlongM),
    operationalAlpha: 1,
    source: "SIMULATION",
    recordedAt: new Date(nowMs).toISOString(),
  };
}
