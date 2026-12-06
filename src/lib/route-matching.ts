import type { AngGoConfig } from "./config";
import {
  haversineMeters,
  nearestWaypointName,
  slicePolyline,
  snapPointToPolyline,
} from "./geo";
import { buildTripSteps } from "./transit-detection";
import type {
  LatLng,
  MatchedItinerary,
  RouteData,
  RouteLeg,
  TransferPointInfo,
  VehicleSnapshot,
} from "./types";
import { findNearestApproachingVehicles } from "./vehicle-eta";

const MIN_RIDE_PROGRESS_M = 120;
const AVERAGE_WALK_SPEED_MPS = 1.25;
const AVERAGE_ANGKOT_SPEED_MPS = 5.6;
const TRANSFER_WAIT_SECONDS = 240;

interface MatchInput {
  origin: LatLng;
  destination: LatLng;
  routes: readonly RouteData[];
  vehicles: readonly VehicleSnapshot[];
  config: AngGoConfig;
  includeTransfersWhenDirectExists?: boolean;
}

function createLeg(
  route: RouteData,
  boardSnap: ReturnType<typeof snapPointToPolyline>,
  alightSnap: ReturnType<typeof snapPointToPolyline>,
  vehicles: readonly VehicleSnapshot[]
): RouteLeg {
  const rideDistanceM = Math.max(
    1,
    Math.round(alightSnap.distanceAlongRouteM - boardSnap.distanceAlongRouteM)
  );
  const approaching = findNearestApproachingVehicles(
    route,
    vehicles,
    boardSnap.distanceAlongRouteM
  );
  const nearest = approaching[0] ?? null;
  const speed = nearest?.vehicle.speedMps ?? AVERAGE_ANGKOT_SPEED_MPS;
  const rideDurationSeconds = Math.round(rideDistanceM / Math.max(3, speed));

  const boardingStopName = nearestWaypointName(
    route.waypoints,
    boardSnap.distanceAlongRouteM,
    route.originName
  );
  const alightingStopName = nearestWaypointName(
    route.waypoints,
    alightSnap.distanceAlongRouteM,
    route.destName
  );

  return {
    routeId: route.id,
    routeCode: route.code,
    routeName: route.name,
    direction: route.direction,
    directionLabel: route.directionLabel,
    boardingPoint: {
      lat: boardSnap.lat,
      lng: boardSnap.lng,
      label: boardingStopName,
    },
    boardingStopName,
    boardingDistanceAlongM: Math.round(boardSnap.distanceAlongRouteM),
    alightingPoint: {
      lat: alightSnap.lat,
      lng: alightSnap.lng,
      label: alightingStopName,
    },
    alightingStopName,
    alightingDistanceAlongM: Math.round(alightSnap.distanceAlongRouteM),
    rideDistanceM,
    rideDurationSeconds,
    legGeometry: slicePolyline(
      route.polyline,
      boardSnap.distanceAlongRouteM,
      alightSnap.distanceAlongRouteM
    ),
    fullRouteGeometry: route.polyline,
    nearestVehicle: nearest,
  };
}

function findBestTransferBetween(
  first: RouteData,
  second: RouteData,
  firstBoardAlongM: number,
  secondAlightAlongM: number,
  transferRadiusM: number
): TransferPointInfo | null {
  let best: TransferPointInfo | null = null;
  let bestDist = transferRadiusM;

  // Check sampled vertices of first route against second route polyline
  const step = first.polyline.length > 160 ? 2 : 1;
  for (let i = 0; i < first.polyline.length; i += step) {
    const coord = first.polyline[i]!;
    const snap1 = snapPointToPolyline(
      { lat: coord[1], lng: coord[0] },
      first.polyline
    );
    if (snap1.distanceAlongRouteM <= firstBoardAlongM + MIN_RIDE_PROGRESS_M) {
      continue;
    }

    const snap2 = snapPointToPolyline(
      { lat: coord[1], lng: coord[0] },
      second.polyline
    );
    if (snap2.distanceToRouteM > bestDist) continue;
    if (snap2.distanceAlongRouteM + MIN_RIDE_PROGRESS_M >= secondAlightAlongM) {
      continue;
    }

    const distBetween = Math.round(
      haversineMeters(coord, [snap2.lng, snap2.lat])
    );
    if (distBetween <= bestDist) {
      bestDist = distBetween;
      const stopName = nearestWaypointName(
        first.waypoints,
        snap1.distanceAlongRouteM,
        nearestWaypointName(
          second.waypoints,
          snap2.distanceAlongRouteM,
          `Titik Transit ${first.code}`
        )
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

export function matchItineraries(input: MatchInput): MatchedItinerary[] {
  const { origin, destination, routes, vehicles, config } = input;
  const snappedByRoute = routes.map((route) => ({
    route,
    board: snapPointToPolyline(origin, route.polyline),
    alight: snapPointToPolyline(destination, route.polyline),
  }));

  const directMatches: MatchedItinerary[] = [];

  for (const item of snappedByRoute) {
    const { route, board, alight } = item;
    if (board.distanceToRouteM > config.maxWalkToCorridorM) continue;
    if (alight.distanceToRouteM > config.maxWalkToCorridorM) continue;
    if (board.distanceAlongRouteM + MIN_RIDE_PROGRESS_M >= alight.distanceAlongRouteM) {
      continue;
    }

    const leg = createLeg(route, board, alight, vehicles);
    const walkToBoardDistanceM = Math.round(board.distanceToRouteM);
    const walkFromAlightDistanceM = Math.round(alight.distanceToRouteM);
    const walkToBoardDurationSeconds = Math.round(
      walkToBoardDistanceM / AVERAGE_WALK_SPEED_MPS
    );
    const waitSeconds = leg.nearestVehicle?.etaSeconds ?? 300;
    const totalEstimatedSeconds =
      walkToBoardDurationSeconds +
      waitSeconds +
      leg.rideDurationSeconds +
      Math.round(walkFromAlightDistanceM / AVERAGE_WALK_SPEED_MPS);

    const itinerary: MatchedItinerary = {
      id: `direct-${route.id}`,
      kind: "DIRECT",
      legs: [leg],
      walkToBoardDistanceM,
      walkToBoardDurationSeconds,
      needsWalkingToBoard: walkToBoardDistanceM > config.walkThresholdM,
      walkToBoard: null,
      walkFromAlightDistanceM,
      transfer: null,
      totalEstimatedSeconds,
      totalEstimatedMinutes: Math.max(1, Math.ceil(totalEstimatedSeconds / 60)),
      steps: [],
    };
    itinerary.steps = buildTripSteps(itinerary);
    directMatches.push(itinerary);
  }

  const transferMatches: MatchedItinerary[] = [];
  if (directMatches.length === 0 || input.includeTransfersWhenDirectExists) {
    const originCandidates = snappedByRoute.filter(
      (s) => s.board.distanceToRouteM <= config.maxWalkToCorridorM
    );
    const destCandidates = snappedByRoute.filter(
      (s) => s.alight.distanceToRouteM <= config.maxWalkToCorridorM
    );

    const seenPairs = new Set<string>();

    for (const first of originCandidates) {
      for (const second of destCandidates) {
        if (first.route.code === second.route.code) continue;
        const pairKey = `${first.route.code}->${second.route.code}`;
        if (seenPairs.has(pairKey)) continue;

        const transfer = findBestTransferBetween(
          first.route,
          second.route,
          first.board.distanceAlongRouteM,
          second.alight.distanceAlongRouteM,
          config.transferRadiusM
        );
        if (!transfer) continue;

        const leg1AlightSnap = snapPointToPolyline(
          { lat: transfer.lat, lng: transfer.lng },
          first.route.polyline
        );
        const leg2BoardSnap = snapPointToPolyline(
          { lat: transfer.lat, lng: transfer.lng },
          second.route.polyline
        );
        if (
          first.board.distanceAlongRouteM + MIN_RIDE_PROGRESS_M >=
          leg1AlightSnap.distanceAlongRouteM
        ) {
          continue;
        }
        if (
          leg2BoardSnap.distanceAlongRouteM + MIN_RIDE_PROGRESS_M >=
          second.alight.distanceAlongRouteM
        ) {
          continue;
        }

        const leg1 = createLeg(first.route, first.board, leg1AlightSnap, vehicles);
        leg1.alightingStopName = transfer.name;
        const leg2 = createLeg(second.route, leg2BoardSnap, second.alight, vehicles);
        leg2.boardingStopName = transfer.name;

        const walkToBoardDistanceM = Math.round(first.board.distanceToRouteM);
        const walkFromAlightDistanceM = Math.round(second.alight.distanceToRouteM);
        const walkToBoardDurationSeconds = Math.round(
          walkToBoardDistanceM / AVERAGE_WALK_SPEED_MPS
        );
        const wait1 = leg1.nearestVehicle?.etaSeconds ?? 300;
        const wait2 = leg2.nearestVehicle?.etaSeconds ?? TRANSFER_WAIT_SECONDS;
        const totalEstimatedSeconds =
          walkToBoardDurationSeconds +
          wait1 +
          leg1.rideDurationSeconds +
          Math.min(wait2, 420) +
          leg2.rideDurationSeconds +
          Math.round(walkFromAlightDistanceM / AVERAGE_WALK_SPEED_MPS);

        seenPairs.add(pairKey);
        const itinerary: MatchedItinerary = {
          id: `transfer-${first.route.id}-${second.route.id}`,
          kind: "TRANSFER",
          legs: [leg1, leg2],
          walkToBoardDistanceM,
          walkToBoardDurationSeconds,
          needsWalkingToBoard: walkToBoardDistanceM > config.walkThresholdM,
          walkToBoard: null,
          walkFromAlightDistanceM,
          transfer,
          totalEstimatedSeconds,
          totalEstimatedMinutes: Math.max(1, Math.ceil(totalEstimatedSeconds / 60)),
          steps: [],
        };
        itinerary.steps = buildTripSteps(itinerary);
        transferMatches.push(itinerary);
      }
    }
  }

  const combined =
    directMatches.length > 0 && !input.includeTransfersWhenDirectExists
      ? directMatches
      : [...directMatches, ...transferMatches];

  combined.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "DIRECT" ? -1 : 1;
    return a.totalEstimatedSeconds - b.totalEstimatedSeconds;
  });

  return combined.slice(0, 5);
}
