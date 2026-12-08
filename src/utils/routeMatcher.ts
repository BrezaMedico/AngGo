import type { AngGoConfig } from "@/constants/routes";
import { PLANNER_CONFIG } from "@/constants/transitConfig";
import type {
  Coordinate,
  LatLng,
  MatchedItinerary,
  NearestBoardingSuggestion,
  RouteData,
  RouteLeg,
  TransferPointInfo,
  VehicleSnapshot,
} from "@/types/transit";
import { formatTotalFareSummary } from "./fareEstimator";
import { buildCorridorPairs, type CorridorPair } from "./fleetSimulator";
import { haversineLatLng } from "./geoDistance";
import { nearestWaypointName } from "./polylineSample";
import { snapPointToPolyline } from "./polylineSnap";
import { createRouteLeg } from "./routeLegBuilder";
import { findBestTransferBetween, findPairTransferCandidates } from "./transferMatcher";
import { buildTripSteps } from "./transitSteps";

const MIN_PROGRESS_M = 120;
const MIN_TRANSFER_LEG_RIDE_M = 450;
const WALK_MPS = PLANNER_CONFIG.DEFAULT_WALK_MPS;
const TRANSFER_WAIT_FALLBACK_SEC = 210;

interface BBox { minLng: number; maxLng: number; minLat: number; maxLat: number; }
const bboxCache = new WeakMap<readonly Coordinate[], BBox>();

function getBBox(coords: readonly Coordinate[]): BBox {
  let box = bboxCache.get(coords);
  if (box) return box;
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng; if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
  }
  box = { minLng, maxLng, minLat, maxLat };
  bboxCache.set(coords, box);
  return box;
}

function nearBBox(coords: readonly Coordinate[], pt: LatLng, padDeg: number): boolean {
  const b = getBBox(coords);
  return pt.lng >= b.minLng - padDeg && pt.lng <= b.maxLng + padDeg && pt.lat >= b.minLat - padDeg && pt.lat <= b.maxLat + padDeg;
}

function boxesOverlap(a: readonly Coordinate[], b: readonly Coordinate[], padDeg = 0.006): boolean {
  const ba = getBBox(a);
  const bb = getBBox(b);
  return ba.maxLng + padDeg >= bb.minLng && ba.minLng - padDeg <= bb.maxLng && ba.maxLat + padDeg >= bb.minLat && ba.minLat - padDeg <= bb.maxLat;
}

interface MatchInput {
  origin: LatLng;
  destination: LatLng;
  routes: readonly RouteData[];
  vehicles: readonly VehicleSnapshot[];
  config: AngGoConfig;
  includeTransfersWhenDirectExists?: boolean;
  searahOnly?: boolean;
  simClockSec?: number;
}

function buildItinerary(
  id: string,
  originWalkM: number,
  destWalkM: number,
  legs: RouteLeg[],
  transfers: TransferPointInfo[],
  config: AngGoConfig
): MatchedItinerary {
  const walkToBoardDistanceM = Math.round(originWalkM);
  const walkToBoardDurationSeconds = Math.round(walkToBoardDistanceM / WALK_MPS);
  const walkFromAlightDistanceM = Math.round(destWalkM);
  const waitSec = legs.reduce(
    (acc, leg, idx) => acc + (leg.nearestVehicle?.etaSeconds ?? (idx === 0 ? 900 : TRANSFER_WAIT_FALLBACK_SEC)),
    0
  );
  const rideSec = legs.reduce((acc, leg) => acc + leg.rideDurationSeconds, 0);
  const transferPenaltySec = transfers.length * 240;
  const totalEstimatedSeconds =
    walkToBoardDurationSeconds + waitSec + rideSec + transferPenaltySec + Math.round(walkFromAlightDistanceM / WALK_MPS);
  const fareSummary = formatTotalFareSummary(legs);

  const item: MatchedItinerary = {
    id,
    kind: transfers.length === 0 ? "DIRECT" : "TRANSFER",
    legs,
    transferCount: transfers.length,
    walkToBoardDistanceM,
    walkToBoardDurationSeconds,
    needsWalkingToBoard: walkToBoardDistanceM > config.walkThresholdM,
    walkToBoard: null,
    walkFromAlightDistanceM,
    transfer: transfers[0] ?? null,
    transfers,
    totalFareLabel: fareSummary.label,
    fareIsEstimated: fareSummary.isEstimated,
    totalEstimatedSeconds,
    totalEstimatedMinutes: Math.max(1, Math.ceil(totalEstimatedSeconds / 60)),
    steps: [],
  };
  item.steps = buildTripSteps(item);
  return item;
}

function passesSearahCheck(leg: RouteLeg, destination: LatLng): boolean {
  const dBoard = haversineLatLng(leg.boardingPoint, destination);
  const dAlight = haversineLatLng(leg.alightingPoint, destination);
  return leg.alightingDistanceAlongM > leg.boardingDistanceAlongM + MIN_PROGRESS_M && dAlight < dBoard;
}

export function findNearestBoardingSuggestion(
  origin: LatLng,
  routes: readonly RouteData[]
): NearestBoardingSuggestion | null {
  let best: NearestBoardingSuggestion | null = null;
  for (const route of routes) {
    const snap = snapPointToPolyline(origin, route.polyline);
    const dist = Math.round(snap.distanceToRouteM);
    if (!best || dist < best.distanceM) {
      best = {
        routeCode: route.code,
        routeName: route.name,
        stopName: nearestWaypointName(route.waypoints, snap.distanceAlongRouteM, route.originName),
        lat: snap.lat,
        lng: snap.lng,
        distanceM: dist,
      };
    }
  }
  return best;
}

export function matchItineraries(input: MatchInput): MatchedItinerary[] {
  const { origin, destination, routes, vehicles, config } = input;
  const enforceSearah = input.searahOnly ?? true;
  const pairByCode = new Map<string, CorridorPair>(buildCorridorPairs(routes).map((p) => [`${p.regionSlug}::${p.code}`, p]));
  const maxTransfers = Math.max(0, Math.min(2, config.maxTransfers ?? PLANNER_CONFIG.MAKS_TRANSIT));
  const padDeg = Math.max(0.022, config.maxWalkToCorridorM / 90000);
  const origins: Array<{ route: RouteData; board: ReturnType<typeof snapPointToPolyline> }> = [];
  const dests: Array<{ route: RouteData; alight: ReturnType<typeof snapPointToPolyline> }> = [];
  const direct: MatchedItinerary[] = [];

  for (const route of routes) {
    const mayBoard = nearBBox(route.polyline, origin, padDeg);
    const mayAlight = nearBBox(route.polyline, destination, padDeg);
    if (!mayBoard && !mayAlight) continue;
    const board = mayBoard ? snapPointToPolyline(origin, route.polyline) : null;
    const alight = mayAlight ? snapPointToPolyline(destination, route.polyline) : null;
    const validBoard = board && board.distanceToRouteM <= config.maxWalkToCorridorM ? board : null;
    const validAlight = alight && alight.distanceToRouteM <= config.maxWalkToCorridorM ? alight : null;
    if (validBoard) origins.push({ route, board: validBoard });
    if (validAlight) dests.push({ route, alight: validAlight });

    if (validBoard && validAlight && validBoard.distanceAlongRouteM + MIN_PROGRESS_M < validAlight.distanceAlongRouteM) {
      const leg = createRouteLeg(route, validBoard, validAlight, vehicles, pairByCode.get(`${route.regionSlug ?? "default"}::${route.code}`), input.simClockSec);
      if (!enforceSearah || passesSearahCheck(leg, destination)) {
        direct.push(buildItinerary(`direct-${route.id}`, validBoard.distanceToRouteM, validAlight.distanceToRouteM, [leg], [], config));
      }
    }
  }

  const transfers: MatchedItinerary[] = [];
  const seen = new Set<string>();

  if (maxTransfers >= 1 && (direct.length < PLANNER_CONFIG.MAX_OPTIONS || input.includeTransfersWhenDirectExists)) {
    for (const first of origins) {
      for (const second of dests) {
        const key = `${first.route.code}->${second.route.code}`;
        if (first.route.code === second.route.code || seen.has(key)) continue;
        if (!boxesOverlap(first.route.polyline, second.route.polyline)) continue;
        const t1 = findBestTransferBetween(first.route, second.route, first.board.distanceAlongRouteM, second.alight.distanceAlongRouteM, config.transferRadiusM);
        if (!t1) continue;
        const l1Alight = snapPointToPolyline({ lat: t1.lat, lng: t1.lng }, first.route.polyline);
        const l2Board = snapPointToPolyline({ lat: t1.lat, lng: t1.lng }, second.route.polyline);
        if (first.board.distanceAlongRouteM + MIN_TRANSFER_LEG_RIDE_M >= l1Alight.distanceAlongRouteM) continue;
        if (l2Board.distanceAlongRouteM + MIN_TRANSFER_LEG_RIDE_M >= second.alight.distanceAlongRouteM) continue;
        const leg1 = createRouteLeg(first.route, first.board, l1Alight, vehicles, pairByCode.get(`${first.route.regionSlug ?? "default"}::${first.route.code}`), input.simClockSec);
        const leg2 = createRouteLeg(second.route, l2Board, second.alight, vehicles, pairByCode.get(`${second.route.regionSlug ?? "default"}::${second.route.code}`), input.simClockSec);
        leg1.alightingStopName = t1.name;
        leg2.boardingStopName = t1.name;
        if (enforceSearah && !passesSearahCheck(leg1, destination)) continue;
        seen.add(key);
        transfers.push(
          buildItinerary(`transfer1-${first.route.id}-${second.route.id}`, first.board.distanceToRouteM, second.alight.distanceToRouteM, [leg1, leg2], [t1], config)
        );
      }
    }
  }

  // Two-transfer fallback only when direct + 1-transfer didn't produce 3 options
  if (maxTransfers >= 2 && direct.length + transfers.length < 2) {
    for (const first of origins) {
      for (const mid of routes) {
        if (mid.code === first.route.code || !boxesOverlap(first.route.polyline, mid.polyline)) continue;
        const t1 = findPairTransferCandidates(first.route, mid, first.board.distanceAlongRouteM, config.transferRadiusM);
        if (!t1) continue;
        const l1Alight = snapPointToPolyline({ lat: t1.lat, lng: t1.lng }, first.route.polyline);
        const l2Board = snapPointToPolyline({ lat: t1.lat, lng: t1.lng }, mid.polyline);
        if (first.board.distanceAlongRouteM + MIN_TRANSFER_LEG_RIDE_M >= l1Alight.distanceAlongRouteM) continue;

        for (const last of dests) {
          const key = `${first.route.code}->${mid.code}->${last.route.code}`;
          if (last.route.code === mid.code || last.route.code === first.route.code || seen.has(key)) continue;
          if (!boxesOverlap(mid.polyline, last.route.polyline)) continue;
          const t2 = findBestTransferBetween(mid, last.route, l2Board.distanceAlongRouteM, last.alight.distanceAlongRouteM, config.transferRadiusM);
          if (!t2) continue;
          const l2Alight = snapPointToPolyline({ lat: t2.lat, lng: t2.lng }, mid.polyline);
          const l3Board = snapPointToPolyline({ lat: t2.lat, lng: t2.lng }, last.route.polyline);
          if (l2Board.distanceAlongRouteM + MIN_TRANSFER_LEG_RIDE_M >= l2Alight.distanceAlongRouteM) continue;
          if (l3Board.distanceAlongRouteM + MIN_TRANSFER_LEG_RIDE_M >= last.alight.distanceAlongRouteM) continue;
          const leg1 = createRouteLeg(first.route, first.board, l1Alight, vehicles, pairByCode.get(`${first.route.regionSlug ?? "default"}::${first.route.code}`), input.simClockSec);
          const leg2 = createRouteLeg(mid, l2Board, l2Alight, vehicles, pairByCode.get(`${mid.regionSlug ?? "default"}::${mid.code}`), input.simClockSec);
          const leg3 = createRouteLeg(last.route, l3Board, last.alight, vehicles, pairByCode.get(`${last.route.regionSlug ?? "default"}::${last.route.code}`), input.simClockSec);
          leg1.alightingStopName = t1.name;
          leg2.boardingStopName = t1.name;
          leg2.alightingStopName = t2.name;
          leg3.boardingStopName = t2.name;
          if (enforceSearah && !passesSearahCheck(leg1, destination)) continue;
          seen.add(key);
          transfers.push(
            buildItinerary(`transfer2-${first.route.id}-${mid.id}-${last.route.id}`, first.board.distanceToRouteM, last.alight.distanceToRouteM, [leg1, leg2, leg3], [t1, t2], config)
          );
          if (transfers.length >= 6) break;
        }
        if (transfers.length >= 6) break;
      }
      if (transfers.length >= 6) break;
    }
  }

  const combined = [...direct, ...transfers];
  // Balance fast pickup ETA against excessive walking so nearby corridors aren't displaced by 2km detours
  const rankScore = (item: MatchedItinerary) => {
    const excessWalkM = Math.max(0, item.walkToBoardDistanceM - 400);
    const missingPenalty = item.legs[0]?.nearestVehicle ? 0 : 900;
    return item.totalEstimatedSeconds + excessWalkM * 2.5 + missingPenalty;
  };
  combined.sort((a, b) => {
    const aNear = a.walkToBoardDistanceM <= 500 ? 0 : 1;
    const bNear = b.walkToBoardDistanceM <= 500 ? 0 : 1;
    if (aNear !== bNear) return aNear - bNear;
    const ds = rankScore(a) - rankScore(b);
    if (Math.abs(ds) > 60) return ds;
    return (
      (a.transferCount ?? 0) - (b.transferCount ?? 0) ||
      (a.legs[0]?.nearestVehicle?.distanceAlongPolylineM ?? Infinity) -
        (b.legs[0]?.nearestVehicle?.distanceAlongPolylineM ?? Infinity) ||
      ds
    );
  });

  // Deduplicate by corridor sequence so the same pair doesn't appear twice
  const out: MatchedItinerary[] = [];
  const usedCorridorSeq = new Set<string>();
  for (const item of combined) {
    const seqKey = item.legs.map((l) => l.routeCode).join(">");
    if (usedCorridorSeq.has(seqKey)) continue;
    usedCorridorSeq.add(seqKey);
    out.push(item);
    if (out.length >= PLANNER_CONFIG.MAX_OPTIONS) break;
  }
  return out;
}
