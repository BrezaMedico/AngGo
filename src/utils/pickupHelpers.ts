import { PICKUP_CONFIG, PLANNER_CONFIG } from "@/constants/transitConfig";
import type {
  LatLng,
  MatchedItinerary,
  PassengerSample,
  PickupSessionState,
  PickupTimingComparison,
  RouteData,
} from "@/types/transit";
import { bearingToCompassId } from "./bezierArc";
import { type CorridorPair, evaluateVehicleAtTime, findApproachingFromSimulator } from "./fleetSimulator";
import { haversineLatLng } from "./geoDistance";
import { getRouteOperatingStatus, getWibMinutesOfDay } from "./operatingHours";
import { samplePointAlongPolyline, slicePolyline } from "./polylineSample";
import { snapPointToPolyline } from "./polylineSnap";

export function angularDiffDeg(a: number, b: number): number {
  return Math.abs((((a - b) % 360) + 540) % 360 - 180);
}

export function ingestPassengerGps(
  buffer: PassengerSample[],
  sample: PassengerSample
): { accepted: boolean; smoothed: PassengerSample; poorAccuracy: boolean; nextBuffer: PassengerSample[] } {
  if (sample.accuracyM > PICKUP_CONFIG.AKURASI_MAKS) {
    return { accepted: false, smoothed: buffer[buffer.length - 1] ?? sample, poorAccuracy: true, nextBuffer: buffer };
  }
  const next = [...buffer, sample].slice(-3);
  const count = next.length;
  return {
    accepted: true,
    smoothed: {
      lat: next.reduce((s, p) => s + p.lat, 0) / count,
      lng: next.reduce((s, p) => s + p.lng, 0) / count,
      accuracyM: sample.accuracyM,
      speedMps: next.reduce((s, p) => s + p.speedMps, 0) / count,
      heading: sample.heading,
      timestampMs: sample.timestampMs,
    },
    poorAccuracy: false,
    nextBuffer: next,
  };
}

export function buildTimingComparison(
  angkotMin: number,
  walkMin: number,
  etaSec: number | null,
  walkSec: number
): PickupTimingComparison {
  if (etaSec === null) {
    return { angkotEtaMin: 0, walkEtaMin: walkMin, tone: "late", text: "Menunggu jadwal armada berikutnya" };
  }
  const margin = etaSec - walkSec;
  const tone = margin >= PICKUP_CONFIG.BUFFER_JEMPUT ? "ok" : margin >= 0 ? "warn" : "late";
  return {
    angkotEtaMin: angkotMin,
    walkEtaMin: walkMin,
    tone,
    text: `Angkot tiba ${angkotMin} mnt, kamu tiba ${walkMin} mnt`,
  };
}

export function createInitialPickupSession(params: {
  itinerary: MatchedItinerary;
  activeLegIndex?: number;
  passengerPos: LatLng;
  routes: readonly RouteData[];
  pairs: readonly CorridorPair[];
  simClockSec: number;
  wibMinutes?: number;
  consecutiveMissedCount?: number;
  excludeVehicleId?: string;
}): PickupSessionState {
  const activeLegIndex = params.activeLegIndex ?? 0;
  const leg = params.itinerary.legs[activeLegIndex]!;
  const route = params.routes.find((r) => r.id === leg.routeId);
  const pair = params.pairs.find(
    (p) => p.outbound.id === leg.routeId || p.inbound.id === leg.routeId
  );
  const wibMin = params.wibMinutes ?? getWibMinutesOfDay();

  const corridorDistM = route
    ? snapPointToPolyline(params.passengerPos, route.polyline).distanceToRouteM
    : haversineLatLng(params.passengerPos, leg.boardingPoint);
  const distToPickupM = Math.round(haversineLatLng(params.passengerPos, leg.boardingPoint));
  const onRoute = corridorDistM <= PICKUP_CONFIG.RADIUS_DI_JALUR;
  const walkSec = onRoute ? 0 : Math.round(distToPickupM / PLANNER_CONFIG.DEFAULT_WALK_MPS);
  const minEta = onRoute ? 0 : walkSec + PICKUP_CONFIG.BUFFER_JEMPUT;

  const allApproaching = (pair
    ? findApproachingFromSimulator(pair, leg.routeId, leg.boardingDistanceAlongM, params.simClockSec, wibMin, 0)
    : []
  ).filter((item) => item.vehicle.id !== params.excludeVehicleId);
  const approaching = (pair
    ? findApproachingFromSimulator(pair, leg.routeId, leg.boardingDistanceAlongM, params.simClockSec, wibMin, minEta)
    : []
  ).filter((item) => item.vehicle.id !== params.excludeVehicleId);
  const nearest = allApproaching[0] ?? null;
  const catchable = approaching[0] ?? null;
  const shouldWaitForNextCatchable =
    walkSec >= 90 &&
    nearest !== null &&
    nearest.etaSeconds < walkSec * 0.5 &&
    catchable !== null &&
    catchable.distanceAlongPolylineM <= 2000 &&
    catchable.etaSeconds - nearest.etaSeconds <= 240;
  const trackedInfo = shouldWaitForNextCatchable ? catchable : (nearest ?? catchable);
  const nextInfo =
    allApproaching.find((item) => item.vehicle.id !== trackedInfo?.vehicle.id) ??
    approaching.find((item) => item.vehicle.id !== trackedInfo?.vehicle.id) ??
    null;

  const opStatus = route?.operatingHours ? getRouteOperatingStatus(route.operatingHours, wibMin) : "BEROPERASI";
  const boardingBearing = route ? samplePointAlongPolyline(route.polyline, leg.boardingDistanceAlongM).bearing : 0;
  const etaSec = trackedInfo?.etaSeconds ?? null;

  return {
    status: onRoute ? "MENUNGGU_DI_JALUR" : "MENUJU_TITIK_JEMPUT",
    itinerary: params.itinerary,
    activeLegIndex,
    trackedVehicleId: trackedInfo?.vehicle.id ?? null,
    trackedVehicle: trackedInfo?.vehicle ?? null,
    etaSeconds: etaSec,
    nextEtaSeconds: nextInfo?.etaSeconds ?? null,
    distanceToVehicleM: trackedInfo?.distanceAlongPolylineM ?? null,
    distancePassengerToPickupM: distToPickupM,
    walkToPickupSeconds: walkSec,
    distanceToAlightM: leg.rideDistanceM,
    etaToAlightSeconds: Math.round(leg.rideDurationSeconds),
    approachGeometry:
      route && trackedInfo?.vehicle.routeId === route.id
        ? slicePolyline(route.polyline, Math.min(trackedInfo.vehicle.distanceAlongM, leg.boardingDistanceAlongM), leg.boardingDistanceAlongM)
        : [],
    comingFromCompass: bearingToCompassId((boardingBearing + 180) % 360),
    towardsLabel: route?.destName ?? leg.directionLabel,
    timingComparison: buildTimingComparison(
      etaSec !== null ? Math.max(0, Math.ceil(etaSec / 60)) : 0,
      Math.max(0, Math.ceil(walkSec / 60)),
      etaSec,
      walkSec
    ),
    boardingOverlapSec: 0,
    atStopDwellSec: 0,
    missedGraceSec: 0,
    consecutiveMissedCount: params.consecutiveMissedCount ?? 0,
    awaitingManualChoiceAfterMiss: false,
    replanOptions: [],
    poorGpsAccuracy: false,
    outsideOperatingHours: opStatus !== "BEROPERASI" && !trackedInfo,
    nextOpenTimeWib: route?.operatingHours?.openWib ?? "05:00",
    wrongRouteCandidate: null,
    notifications: [],
  };
}

export function applyManualBoarding(
  session: PickupSessionState,
  boarded: boolean,
  passengerPos: LatLng,
  routes: readonly RouteData[],
  pairs: readonly CorridorPair[],
  simClockSec: number
): PickupSessionState {
  const leg = session.itinerary.legs[session.activeLegIndex];
  if (!leg) return session;
  if (boarded) {
    const route = routes.find((r) => r.id === leg.routeId);
    const pair = pairs.find((p) => p.outbound.id === leg.routeId || p.inbound.id === leg.routeId);
    let nextTrackedId = session.trackedVehicleId;
    let nextTrackedVeh = session.trackedVehicle;
    const isNearBoardOnLeg = (dist: number, rId: string) =>
      rId === leg.routeId &&
      dist >= leg.boardingDistanceAlongM - 60 &&
      dist <= Math.min(leg.alightingDistanceAlongM - 120, leg.boardingDistanceAlongM + 1800);

    if (pair && (!nextTrackedVeh || !isNearBoardOnLeg(nextTrackedVeh.distanceAlongM, nextTrackedVeh.routeId))) {
      const wibMin = getWibMinutesOfDay();
      const onLeg = pair.vehicles
        .map((seed) => evaluateVehicleAtTime(seed, pair, simClockSec, wibMin))
        .filter((v) => (v.operationalAlpha ?? 1) > 0.05 && isNearBoardOnLeg(v.distanceAlongM, v.routeId))
        .sort((a, b) => Math.abs(a.distanceAlongM - leg.boardingDistanceAlongM) - Math.abs(b.distanceAlongM - leg.boardingDistanceAlongM));
      if (onLeg[0]) {
        nextTrackedId = onLeg[0].id;
        nextTrackedVeh = onLeg[0];
      } else if (route) {
        const pt = samplePointAlongPolyline(route.polyline, leg.boardingDistanceAlongM);
        const speedMps = Math.max(5.0, nextTrackedVeh?.speedMps ?? 6.2);
        nextTrackedId = `manual-ride-${leg.routeId}`;
        nextTrackedVeh = {
          id: nextTrackedId,
          routeId: leg.routeId,
          routeCode: leg.routeCode,
          corridorColor: leg.routeColor,
          directionLabel: leg.directionLabel,
          code: leg.routeCode,
          plateNumber: nextTrackedVeh?.plateNumber ?? `${leg.routeCode}`,
          lat: pt.lat,
          lng: pt.lng,
          heading: pt.bearing,
          speedMps,
          distanceAlongM: leg.boardingDistanceAlongM,
          operationalAlpha: 1,
          source: "SIMULATION",
          recordedAt: new Date(simClockSec * 1000).toISOString(),
        };
      }
    }

    const startRemainM =
      nextTrackedVeh && nextTrackedVeh.routeId === leg.routeId
        ? Math.max(0, leg.alightingDistanceAlongM - nextTrackedVeh.distanceAlongM)
        : leg.rideDistanceM;

    return {
      ...session,
      status: "SUDAH_NAIK",
      trackedVehicleId: nextTrackedId,
      trackedVehicle: nextTrackedVeh,
      distanceToAlightM: Math.round(startRemainM),
      etaToAlightSeconds: Math.round(startRemainM / Math.max(4.5, nextTrackedVeh?.speedMps ?? 6.2)),
      atStopDwellSec: 0,
      missedGraceSec: 0,
      consecutiveMissedCount: 0,
      approachGeometry: [],
      notifications: [
        {
          id: `manual-board-${Math.round(simClockSec)}`,
          kind: "boarded",
          title: `Kamu sudah naik Angkot ${leg.routeCode}`,
          message: `Konfirmasi manual aktif · Menuju ${leg.alightingStopName}.`,
        },
      ],
    };
  }
  const route = routes.find((r) => r.id === leg.routeId);
  const corridorDistM = route
    ? snapPointToPolyline(passengerPos, route.polyline).distanceToRouteM
    : haversineLatLng(passengerPos, leg.boardingPoint);
  const restarted = createInitialPickupSession({
    itinerary: session.itinerary,
    activeLegIndex: session.activeLegIndex,
    passengerPos,
    routes,
    pairs,
    simClockSec,
  });
  return {
    ...restarted,
    status: corridorDistM <= PICKUP_CONFIG.RADIUS_DI_JALUR ? "MENUNGGU_DI_JALUR" : "MENUJU_TITIK_JEMPUT",
    notifications: [],
  };
}

