import type { NearestVehicleInfo, RouteData, VehicleSnapshot } from "./types";

const DEFAULT_AVERAGE_SPEED_MPS = 5.6;
const BOARDING_PASS_TOLERANCE_M = 25;

/**
 * Selects only vehicles on the target route direction that have not yet passed
 * the passenger's boarding point, computing distance and ETA along the polyline.
 */
export function findNearestApproachingVehicles(
  route: RouteData,
  vehicles: readonly VehicleSnapshot[],
  boardingDistanceAlongM: number
): NearestVehicleInfo[] {
  const candidates: NearestVehicleInfo[] = [];

  for (const v of vehicles) {
    if (v.routeId !== route.id) continue;
    if (v.distanceAlongM > boardingDistanceAlongM + BOARDING_PASS_TOLERANCE_M) {
      continue;
    }

    const distanceAlongPolylineM = Math.max(
      0,
      Math.round(boardingDistanceAlongM - v.distanceAlongM)
    );
    const effectiveSpeed = v.speedMps > 1.5 ? v.speedMps : DEFAULT_AVERAGE_SPEED_MPS;
    const etaSeconds = Math.round(distanceAlongPolylineM / effectiveSpeed);

    candidates.push({
      vehicle: v,
      distanceAlongPolylineM,
      etaSeconds,
      etaMinutes: Math.max(1, Math.ceil(etaSeconds / 60)),
    });
  }

  candidates.sort((a, b) => a.distanceAlongPolylineM - b.distanceAlongPolylineM);
  return candidates;
}

