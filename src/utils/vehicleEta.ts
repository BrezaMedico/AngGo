import type { NearestVehicleInfo, RouteData, VehicleSnapshot } from "@/types/transit";

const DEFAULT_AVERAGE_SPEED_MPS = 5.6;
const BOARDING_PASS_TOLERANCE_M = 25;

export function findNearestApproachingVehicles(
  route: RouteData,
  vehicles: readonly VehicleSnapshot[],
  boardingDistanceAlongM: number
): NearestVehicleInfo[] {
  const candidates: NearestVehicleInfo[] = [];

  const expectedPhase = route.direction === "INBOUND" ? "INBOUND_DRIVE" : "OUTBOUND_DRIVE";
  for (const v of vehicles) {
    if (v.routeId !== route.id) continue;
    if ((v.operationalAlpha ?? 1) <= 0.05) continue;
    if (v.phase && v.phase !== expectedPhase && v.distanceAlongM > BOARDING_PASS_TOLERANCE_M) continue;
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

  candidates.sort((a, b) => a.etaSeconds - b.etaSeconds || a.distanceAlongPolylineM - b.distanceAlongPolylineM);
  return candidates;
}

