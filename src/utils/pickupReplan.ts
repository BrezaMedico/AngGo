import type { AngGoConfig } from "@/constants/routes";
import { PICKUP_CONFIG, PLANNER_CONFIG } from "@/constants/transitConfig";
import type { CorridorPair } from "@/utils/fleetSimulator";
import { findApproachingFromSimulator } from "@/utils/fleetSimulator";
import { getWibMinutesOfDay } from "@/utils/operatingHours";
import { snapPointToPolyline } from "@/utils/polylineSnap";
import { createRouteLeg } from "@/utils/routeLegBuilder";
import { matchItineraries } from "@/utils/routeMatcher";
import { buildTripSteps } from "@/utils/transitSteps";
import { haversineLatLng } from "@/utils/geoDistance";
import type {
  LatLng,
  MatchedItinerary,
  RouteData,
  VehicleSnapshot,
} from "@/types/transit";

export interface SearahReplanResult {
  options: MatchedItinerary[];
  shouldAutoSelect: boolean;
  emptyReason: string | null;
}

export function buildSearahReplanOptions(params: {
  passengerPos: LatLng;
  destination: LatLng;
  currentItinerary: MatchedItinerary;
  activeLegIndex: number;
  routes: readonly RouteData[];
  pairs: readonly CorridorPair[];
  vehicles: readonly VehicleSnapshot[];
  config: AngGoConfig;
  simClockSec: number;
  wibMinutes?: number;
  consecutiveMissedCount: number;
  excludeVehicleId?: string;
}): SearahReplanResult {
  const {
    passengerPos,
    destination,
    currentItinerary,
    activeLegIndex,
    routes,
    pairs,
    vehicles,
    config,
    simClockSec,
    consecutiveMissedCount,
  } = params;
  const wibMin = params.wibMinutes ?? getWibMinutesOfDay();
  const activeLeg = currentItinerary.legs[activeLegIndex];
  const pairMap = new Map<string, CorridorPair>();
  for (const p of pairs) {
    pairMap.set(p.outbound.id, p);
    pairMap.set(p.inbound.id, p);
  }
  const options: MatchedItinerary[] = [];

  // Priority 1: Next approaching vehicle on the SAME trayek & direction that still gets us closer
  if (activeLeg) {
    const route = routes.find((r) => r.id === activeLeg.routeId);
    const pair = pairMap.get(activeLeg.routeId);
    if (route && pair) {
      const snapOrigin = snapPointToPolyline(passengerPos, route.polyline);
      const walkSec =
        snapOrigin.distanceToRouteM <= PICKUP_CONFIG.RADIUS_DI_JALUR
          ? 0
          : Math.round(snapOrigin.distanceToRouteM / PLANNER_CONFIG.DEFAULT_WALK_MPS);
      const minEta = walkSec === 0 ? 5 : walkSec + PICKUP_CONFIG.BUFFER_JEMPUT;
      const upcoming = findApproachingFromSimulator(
        pair,
        route.id,
        snapOrigin.distanceAlongRouteM,
        simClockSec,
        wibMin,
        minEta
      ).filter((u) => u.vehicle.id !== params.excludeVehicleId);
      const isForward = snapOrigin.distanceAlongRouteM + 120 < activeLeg.alightingDistanceAlongM;
      const isCloser =
        haversineLatLng(activeLeg.alightingPoint, destination) <
        haversineLatLng({ lat: snapOrigin.lat, lng: snapOrigin.lng }, destination);

      if (upcoming[0] && isForward && isCloser && snapOrigin.distanceToRouteM <= config.maxWalkToCorridorM) {
        const snapAlight = snapPointToPolyline(activeLeg.alightingPoint, route.polyline);
        const leg0 = createRouteLeg(route, snapOrigin, snapAlight, upcoming.map((u) => u.vehicle));
        leg0.nearestVehicle = upcoming[0];
        const remainingLegs = [leg0, ...currentItinerary.legs.slice(activeLegIndex + 1)];
        const totalSec =
          walkSec +
          upcoming[0].etaSeconds +
          remainingLegs.reduce((acc, l) => acc + l.rideDurationSeconds, 0);
        const cloned: MatchedItinerary = {
          ...currentItinerary,
          id: `replan-same-${route.id}-${Math.round(simClockSec)}`,
          legs: remainingLegs,
          walkToBoardDistanceM: Math.round(snapOrigin.distanceToRouteM),
          walkToBoardDurationSeconds: walkSec,
          needsWalkingToBoard: snapOrigin.distanceToRouteM > config.walkThresholdM,
          walkToBoard: null,
          totalEstimatedSeconds: totalSec,
          totalEstimatedMinutes: Math.max(1, Math.ceil(totalSec / 60)),
          steps: [],
        };
        cloned.steps = buildTripSteps(cloned);
        options.push(cloned);
      }
    }
  }

  // Priority 2: Alternative searah routes from passenger's current position to final destination
  const alt = matchItineraries({
    origin: passengerPos,
    destination,
    routes,
    vehicles,
    config,
    includeTransfersWhenDirectExists: true,
    searahOnly: true,
    simClockSec,
  });

  const usedKeys = new Set(options.map((o) => o.legs.map((l) => l.routeId).join(">")));
  const altSorted = alt
    .map((item) => {
      const l0 = item.legs[0];
      if (l0 && l0.nearestVehicle?.vehicle.id === params.excludeVehicleId) {
        return { ...item, legs: [{ ...l0, nearestVehicle: null }, ...item.legs.slice(1)] };
      }
      return item;
    })
    .sort((a, b) => (a.legs[0]?.nearestVehicle ? 0 : 1) - (b.legs[0]?.nearestVehicle ? 0 : 1));
  for (const item of altSorted) {
    const key = item.legs.map((l) => l.routeId).join(">");
    if (usedKeys.has(key)) continue;
    usedKeys.add(key);
    options.push(item);
    if (options.length >= PLANNER_CONFIG.MAX_OPTIONS) break;
  }

  return {
    options: options.slice(0, PLANNER_CONFIG.MAX_OPTIONS),
    shouldAutoSelect: options.length > 0 && consecutiveMissedCount < PICKUP_CONFIG.MAKS_CARI_ULANG,
    emptyReason:
      options.length === 0
        ? "Belum ada angkot searah aktif menuju tujuan dari posisi ini. Coba geser titik naik atau ubah tujuan."
        : null,
  };
}

