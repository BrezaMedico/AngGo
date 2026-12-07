import type { RouteData, RouteLeg, SnapResult, VehicleSnapshot } from "@/types/transit";
import { computeLegFare } from "./fareEstimator";
import { type CorridorPair, findApproachingFromSimulator } from "./fleetSimulator";
import { getWibMinutesOfDay } from "./operatingHours";
import { nearestWaypointName, slicePolyline } from "./polylineSample";
import { findNearestApproachingVehicles } from "./vehicleEta";

const ANGKOT_MPS = 5.6;

export function createRouteLeg(
  route: RouteData,
  board: SnapResult,
  alight: SnapResult,
  vehicles: readonly VehicleSnapshot[],
  pair?: CorridorPair,
  simClockSec?: number
): RouteLeg {
  const rideDistanceM = Math.max(1, Math.round(alight.distanceAlongRouteM - board.distanceAlongRouteM));
  let nearest = findNearestApproachingVehicles(route, vehicles, board.distanceAlongRouteM)[0] ?? null;
  if (!nearest && pair) {
    const clock = simClockSec ?? Math.floor(Date.now() / 1000);
    nearest = findApproachingFromSimulator(pair, route.id, board.distanceAlongRouteM, clock, getWibMinutesOfDay(clock * 1000), 0)[0] ?? null;
  }
  const speed = nearest?.vehicle.speedMps ?? ANGKOT_MPS;
  const boardingStopName = nearestWaypointName(route.waypoints, board.distanceAlongRouteM, route.originName);
  const alightingStopName = nearestWaypointName(route.waypoints, alight.distanceAlongRouteM, route.destName);
  const fare = computeLegFare(route, rideDistanceM);

  return {
    routeId: route.id,
    routeCode: route.code,
    routeName: route.name,
    routeColor: route.color,
    direction: route.direction,
    directionLabel: route.directionLabel,
    boardingPoint: { lat: board.lat, lng: board.lng, label: boardingStopName },
    boardingStopName,
    boardingDistanceAlongM: Math.round(board.distanceAlongRouteM),
    alightingPoint: { lat: alight.lat, lng: alight.lng, label: alightingStopName },
    alightingStopName,
    alightingDistanceAlongM: Math.round(alight.distanceAlongRouteM),
    rideDistanceM,
    rideDurationSeconds: Math.round(rideDistanceM / Math.max(3, speed)),
    legGeometry: slicePolyline(route.polyline, board.distanceAlongRouteM, alight.distanceAlongRouteM),
    fullRouteGeometry: route.polyline,
    nearestVehicle: nearest,
    fare,
  };
}
