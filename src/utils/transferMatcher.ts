import type { RouteData, TransferPointInfo } from "@/types/transit";
import { haversineMeters } from "./geoDistance";
import { nearestWaypointName } from "./polylineSample";
import { snapPointToPolyline } from "./polylineSnap";

const MIN_RIDE_PROGRESS_M = 120;

export function findBestTransferBetween(
  first: RouteData,
  second: RouteData,
  firstBoardAlongM: number,
  secondMaxAlightAlongM: number,
  transferRadiusM: number
): TransferPointInfo | null {
  let best: TransferPointInfo | null = null;
  let bestDist = transferRadiusM;
  const step = first.polyline.length > 160 ? 2 : 1;

  for (let i = 0; i < first.polyline.length; i += step) {
    const coord = first.polyline[i]!;
    const snap1 = snapPointToPolyline({ lat: coord[1], lng: coord[0] }, first.polyline);
    if (snap1.distanceAlongRouteM <= firstBoardAlongM + MIN_RIDE_PROGRESS_M) continue;

    const snap2 = snapPointToPolyline({ lat: coord[1], lng: coord[0] }, second.polyline);
    if (snap2.distanceToRouteM > bestDist) continue;
    if (snap2.distanceAlongRouteM + MIN_RIDE_PROGRESS_M >= secondMaxAlightAlongM) continue;

    const distBetween = Math.round(haversineMeters(coord, [snap2.lng, snap2.lat]));
    if (distBetween <= bestDist) {
      bestDist = distBetween;
      const stopName = nearestWaypointName(
        first.waypoints,
        snap1.distanceAlongRouteM,
        nearestWaypointName(second.waypoints, snap2.distanceAlongRouteM, `Titik Transit ${first.code}`)
      );
      best = {
        name: stopName,
        lat: Number(((coord[1] + snap2.lat) / 2).toFixed(6)),
        lng: Number(((coord[0] + snap2.lng) / 2).toFixed(6)),
        distanceBetweenRoutesM: distBetween,
        firstRouteAlightAlongM: snap1.distanceAlongRouteM,
        secondRouteBoardAlongM: snap2.distanceAlongRouteM,
      };
    }
  }

  return best;
}

export function findPairTransferCandidates(
  first: RouteData,
  second: RouteData,
  firstBoardAlongM: number,
  transferRadiusM: number
): TransferPointInfo | null {
  return findBestTransferBetween(
    first,
    second,
    firstBoardAlongM,
    second.totalLengthM,
    transferRadiusM
  );
}
