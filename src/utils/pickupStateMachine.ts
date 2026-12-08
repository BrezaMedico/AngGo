import { getAngGoConfig } from "@/constants/routes";
import { PICKUP_CONFIG, PLANNER_CONFIG } from "@/constants/transitConfig";
import type {
  LatLng,
  PassengerSample,
  PickupNotification,
  PickupSessionState,
  RouteData,
  VehicleSnapshot,
} from "@/types/transit";
import { type CorridorPair, findApproachingFromSimulator, predictVehicleArrivalSec } from "./fleetSimulator";
import { haversineLatLng } from "./geoDistance";
import { getWibMinutesOfDay } from "./operatingHours";
import { angularDiffDeg, buildTimingComparison, createInitialPickupSession, ingestPassengerGps } from "./pickupHelpers";
import { buildSearahReplanOptions } from "./pickupReplan";
import { slicePolyline, samplePointAlongPolyline } from "./polylineSample";
import { snapPointToPolyline } from "./polylineSnap";

export { applyManualBoarding, createInitialPickupSession } from "./pickupHelpers";

export interface SessionEngineInput {
  session: PickupSessionState;
  rawPassenger: PassengerSample;
  smoothedBuffer: PassengerSample[];
  destination: LatLng;
  routes: readonly RouteData[];
  pairs: readonly CorridorPair[];
  vehicles: readonly VehicleSnapshot[];
  simClockSec: number;
  wibMinutes?: number;
  dtSec: number;
  isVirtualSource?: boolean;
}

function stepAboardPhase(
  input: SessionEngineInput,
  smoothed: PassengerSample,
  poorAccuracy: boolean,
  nextBuffer: PassengerSample[]
): { session: PickupSessionState; smoothedBuffer: PassengerSample[] } {
  const { session, routes, pairs, vehicles, simClockSec } = input;
  const wibMin = input.wibMinutes ?? getWibMinutesOfDay();
  const leg = session.itinerary.legs[session.activeLegIndex]!;
  const passengerPos: LatLng = { lat: smoothed.lat, lng: smoothed.lng };
  const notifications: PickupNotification[] = [];

  const isManualRide = session.trackedVehicleId?.startsWith("manual-ride-");
  const realVeh = !isManualRide ? vehicles.find((v) => v.id === session.trackedVehicleId) : null;
  const route = routes.find((r) => r.id === leg.routeId);
  const speedMps = Math.max(4.8, (realVeh ?? session.trackedVehicle)?.speedMps ?? 6.2);
  let trackedVeh = realVeh ?? session.trackedVehicle;
  let remainAlongM: number;

  if (isManualRide && trackedVeh && route) {
    const nextDistAlong = Math.min(leg.alightingDistanceAlongM, trackedVeh.distanceAlongM + speedMps * input.dtSec);
    const pt = samplePointAlongPolyline(route.polyline, nextDistAlong);
    remainAlongM = Math.max(0, leg.alightingDistanceAlongM - nextDistAlong);
    trackedVeh = {
      ...trackedVeh,
      lat: Number(pt.lat.toFixed(6)),
      lng: Number(pt.lng.toFixed(6)),
      heading: Number(pt.bearing.toFixed(1)),
      distanceAlongM: Math.round(nextDistAlong),
      speedMps,
      recordedAt: new Date(simClockSec * 1000).toISOString(),
    };
  } else if (realVeh && realVeh.routeId === leg.routeId) {
    remainAlongM = Math.max(0, leg.alightingDistanceAlongM - realVeh.distanceAlongM);
  } else if (
    realVeh &&
    realVeh.routeId !== leg.routeId &&
    (session.distanceToAlightM <= 250 ||
      haversineLatLng({ lat: realVeh.lat, lng: realVeh.lng }, leg.alightingPoint) <= 150)
  ) {
    remainAlongM = 0;
  } else {
    remainAlongM = Math.max(0, session.distanceToAlightM - speedMps * input.dtSec);
  }

  const distToPickupM = trackedVeh
    ? Math.round(haversineLatLng({ lat: trackedVeh.lat, lng: trackedVeh.lng }, leg.boardingPoint))
    : Math.round(haversineLatLng(passengerPos, leg.boardingPoint));
  const boardedVeh = trackedVeh;
  const effectiveDistM = Math.round(remainAlongM);
  const etaAlightSec = Math.round(effectiveDistM / speedMps);

  if (effectiveDistM <= PICKUP_CONFIG.ALIGHT_HERE_RADIUS_M) {
    if (session.activeLegIndex + 1 < session.itinerary.legs.length) {
      notifications.push({
        id: `alight-${leg.routeId}-${Math.round(simClockSec)}`,
        kind: "alight_now",
        title: `Turun di ${leg.alightingStopName}`,
        message: `Lanjut segmen berikutnya: Angkot ${session.itinerary.legs[session.activeLegIndex + 1]!.routeCode}.`,
      });
      const nextSeg = createInitialPickupSession({
        itinerary: session.itinerary,
        activeLegIndex: session.activeLegIndex + 1,
        passengerPos: boardedVeh ? { lat: boardedVeh.lat, lng: boardedVeh.lng } : passengerPos,
        routes,
        pairs,
        simClockSec,
        wibMinutes: wibMin,
      });
      nextSeg.notifications = notifications;
      return { session: nextSeg, smoothedBuffer: nextBuffer };
    }
    notifications.push({
      id: `arrived-${Math.round(simClockSec)}`,
      kind: "arrived",
      title: `Turun di sini (${leg.alightingStopName})`,
      message: session.itinerary.walkFromAlightDistanceM > 60
        ? `Lanjut jalan kaki ${session.itinerary.walkFromAlightDistanceM} m ke tujuan — Sampai!`
        : "Sampai di tujuan Anda.",
    });
    const arrivedVeh = boardedVeh
      ? {
          ...boardedVeh,
          lat: leg.alightingPoint.lat,
          lng: leg.alightingPoint.lng,
          speedMps: 0,
          distanceAlongM: leg.alightingDistanceAlongM,
        }
      : null;
    return {
      session: {
        ...session,
        status: "SELESAI",
        trackedVehicle: arrivedVeh,
        etaSeconds: 0,
        distanceToVehicleM: 0,
        distanceToAlightM: 0,
        etaToAlightSeconds: 0,
        approachGeometry: [],
        notifications,
      },
      smoothedBuffer: nextBuffer,
    };
  }

  if (effectiveDistM <= PICKUP_CONFIG.ALIGHT_NEAR_RADIUS_M) {
    notifications.push({
      id: `soon-${leg.routeId}`,
      kind: "alight_soon",
      title: "Turun sebentar lagi",
      message: `±${effectiveDistM} m lagi menuju ${leg.alightingStopName}.`,
    });
  }

  const movingIntoRide = session.status === "SUDAH_NAIK" && (distToPickupM >= 35 || remainAlongM < leg.rideDistanceM - 30);
  return {
    session: {
      ...session,
      status: movingIntoRide ? "DI_PERJALANAN" : session.status,
      trackedVehicle: boardedVeh ?? null,
      distancePassengerToPickupM: distToPickupM,
      distanceToAlightM: effectiveDistM,
      etaToAlightSeconds: etaAlightSec,
      approachGeometry: [],
      poorGpsAccuracy: poorAccuracy,
      notifications,
    },
    smoothedBuffer: nextBuffer,
  };
}

export function stepPickupSession(input: SessionEngineInput): {
  session: PickupSessionState;
  smoothedBuffer: PassengerSample[];
} {
  const { session, rawPassenger, destination, routes, pairs, vehicles, simClockSec, dtSec } = input;
  const wibMin = input.wibMinutes ?? getWibMinutesOfDay();
  const leg = session.itinerary.legs[session.activeLegIndex];
  if (!leg || session.status === "SELESAI" || session.status === "BATAL") {
    return { session, smoothedBuffer: input.smoothedBuffer };
  }

  const { accepted, smoothed, poorAccuracy, nextBuffer } = input.isVirtualSource
    ? { accepted: true, smoothed: rawPassenger, poorAccuracy: false, nextBuffer: input.smoothedBuffer }
    : ingestPassengerGps(input.smoothedBuffer, rawPassenger);

  if (session.status === "SUDAH_NAIK" || session.status === "DI_PERJALANAN") {
    return stepAboardPhase(input, smoothed, poorAccuracy, nextBuffer);
  }

  const passengerPos: LatLng = { lat: smoothed.lat, lng: smoothed.lng };

  if (session.status === "TERTINGGAL") {
    if (session.awaitingManualChoiceAfterMiss) return { session, smoothedBuffer: nextBuffer };
    const nextMissCount = session.consecutiveMissedCount + 1;
    const replan = buildSearahReplanOptions({ passengerPos, destination, currentItinerary: session.itinerary, activeLegIndex: session.activeLegIndex, routes, pairs, vehicles, config: getAngGoConfig(), simClockSec, wibMinutes: wibMin, consecutiveMissedCount: nextMissCount, excludeVehicleId: session.trackedVehicleId ?? undefined });
    return {
      session: {
        ...session,
        status: "CARI_ULANG",
        consecutiveMissedCount: nextMissCount,
        replanOptions: replan.options,
        awaitingManualChoiceAfterMiss: !replan.shouldAutoSelect,
        notifications: [{ id: `retrying-${leg.routeId}-${Math.round(simClockSec)}`, kind: "retrying", title: "Mencari angkot searah berikutnya", message: replan.emptyReason ?? "Menyiapkan opsi rute searah terbaru." }],
      },
      smoothedBuffer: nextBuffer,
    };
  }

  if (session.status === "CARI_ULANG") {
    if (!session.awaitingManualChoiceAfterMiss && session.replanOptions[0]) {
      const restarted = createInitialPickupSession({ itinerary: session.replanOptions[0], activeLegIndex: 0, passengerPos, routes, pairs, simClockSec, wibMinutes: wibMin, consecutiveMissedCount: session.consecutiveMissedCount, excludeVehicleId: session.trackedVehicleId ?? undefined });
      restarted.replanOptions = session.replanOptions;
      return { session: restarted, smoothedBuffer: nextBuffer };
    }
    return { session, smoothedBuffer: nextBuffer };
  }

  const route = routes.find((r) => r.id === leg.routeId);
  const pair = pairs.find((p) => p.outbound.id === leg.routeId || p.inbound.id === leg.routeId);
  const notifications: PickupNotification[] = [];

  const corridorDistM = route ? snapPointToPolyline(passengerPos, route.polyline).distanceToRouteM : haversineLatLng(passengerPos, leg.boardingPoint);
  const distToPickupM = Math.round(haversineLatLng(passengerPos, leg.boardingPoint));
  const onRoute = corridorDistM <= PICKUP_CONFIG.RADIUS_DI_JALUR;
  const walkSec = onRoute ? 0 : Math.round(distToPickupM / PLANNER_CONFIG.DEFAULT_WALK_MPS);

  const trackedSeed = session.trackedVehicleId ? pair?.vehicles.find((s) => s.id === session.trackedVehicleId) : undefined;
  const trackedVeh = vehicles.find((v) => v.id === session.trackedVehicleId) ?? null;
  let etaSec: number | null = null;
  if (trackedSeed && pair && (trackedVeh?.operationalAlpha ?? 1) > 0.05) {
    const justPassed = Boolean(trackedVeh && trackedVeh.routeId === leg.routeId && trackedVeh.distanceAlongM > leg.boardingDistanceAlongM);
    etaSec = justPassed ? 0 : predictVehicleArrivalSec(trackedSeed, pair, leg.routeId, leg.boardingDistanceAlongM, simClockSec, wibMin);
  }

  const nextApproaching = (pair ? findApproachingFromSimulator(pair, leg.routeId, leg.boardingDistanceAlongM, simClockSec, wibMin, (etaSec ?? 0) + 15) : [])
    .filter((a) => a.vehicle.id !== session.trackedVehicleId);
  const deltaPassedM = trackedVeh && trackedVeh.routeId === leg.routeId ? trackedVeh.distanceAlongM - leg.boardingDistanceAlongM : -1;

  const passengerKmh = smoothed.speedMps * 3.6;
  const isMovingWith = (v: VehicleSnapshot) => {
    const vKmh = v.speedMps * 3.6;
    return haversineLatLng(passengerPos, { lat: v.lat, lng: v.lng }) <= PICKUP_CONFIG.RADIUS_NAIK &&
      passengerKmh >= PICKUP_CONFIG.KECEPATAN_MIN &&
      vKmh >= PICKUP_CONFIG.KECEPATAN_MIN &&
      Math.abs(passengerKmh - vKmh) <= PICKUP_CONFIG.SELISIH_KECEPATAN_MAKS &&
      angularDiffDeg(smoothed.heading, v.heading) <= PICKUP_CONFIG.SELISIH_ARAH_MAKS;
  };

  const matchingOnPlan = vehicles.find((v) => v.routeId === leg.routeId && (v.operationalAlpha ?? 1) > 0.05 && isMovingWith(v));
  const flippedOpposite = Boolean(
    trackedVeh &&
    route &&
    trackedVeh.routeId !== leg.routeId &&
    leg.boardingDistanceAlongM >= route.totalLengthM - 400 &&
    trackedVeh.distanceAlongM <= 400 &&
    !matchingOnPlan
  );
  const nextOverlap = accepted && matchingOnPlan ? session.boardingOverlapSec + dtSec : 0;
  if (matchingOnPlan && nextOverlap >= PICKUP_CONFIG.DURASI_BERSAMA) {
    notifications.push({
      id: `boarded-${matchingOnPlan.id}-${Math.round(simClockSec)}`,
      kind: "boarded",
      title: `Kamu sudah naik Angkot ${leg.routeCode}`,
      message: `Menuju ${leg.alightingStopName} · Tombol "Belum naik" selalu tersedia.`,
    });
    return {
      session: {
        ...session, status: "SUDAH_NAIK", trackedVehicleId: matchingOnPlan.id, trackedVehicle: matchingOnPlan,
        boardingOverlapSec: nextOverlap, atStopDwellSec: 0, missedGraceSec: 0, approachGeometry: [],
        consecutiveMissedCount: 0, notifications,
      },
      smoothedBuffer: nextBuffer,
    };
  }

  const wrongVeh = !matchingOnPlan && accepted
    ? vehicles.find((v) => v.routeCode !== leg.routeCode && (v.operationalAlpha ?? 1) > 0.05 && isMovingWith(v)) ?? null
    : null;

  if (etaSec !== null && etaSec > 0 && etaSec <= PICKUP_CONFIG.PERINGATAN_DINI && distToPickupM > PICKUP_CONFIG.RADIUS_NAIK && passengerKmh < 2) {
    notifications.push({
      id: `early-${leg.routeId}`,
      kind: "early",
      title: "Angkot hampir tiba, segera menuju titik jemput",
      message: `${leg.routeCode} diperkirakan tiba dalam ${Math.max(1, etaSec)} detik.`,
      vibrate: true,
    });
  }

  let atStopDwellSec = session.atStopDwellSec;
  let missedGraceSec = session.missedGraceSec;
  const arrivedOrPassing = trackedVeh !== null && ((etaSec !== null && etaSec <= 1) || deltaPassedM >= 0 || flippedOpposite);
  if (arrivedOrPassing && distToPickupM > PICKUP_CONFIG.RADIUS_NAIK && (passengerKmh < 2 || distToPickupM >= session.distancePassengerToPickupM - 0.5)) {
    atStopDwellSec += dtSec;
  } else if (!arrivedOrPassing) atStopDwellSec = 0;

  if (atStopDwellSec >= PICKUP_CONFIG.DURASI_DIAM || ((deltaPassedM > PICKUP_CONFIG.JARAK_LEWAT || flippedOpposite) && !matchingOnPlan)) {
    missedGraceSec += dtSec;
  } else if (deltaPassedM < 0 && (etaSec ?? 99) > 2) missedGraceSec = 0;

  if (missedGraceSec >= PICKUP_CONFIG.GRACE_TERTINGGAL) {
    notifications.push({
      id: `missed-${leg.routeId}-${Math.round(simClockSec)}`,
      kind: "missed",
      title: `Angkot ${leg.routeCode} sudah lewat`,
      message: "Mencari angkot searah berikutnya.",
    });
    return {
      session: { ...session, status: "TERTINGGAL", atStopDwellSec, missedGraceSec, notifications },
      smoothedBuffer: nextBuffer,
    };
  }

  return {
    session: {
      ...session,
      status: onRoute ? "MENUNGGU_DI_JALUR" : "MENUJU_TITIK_JEMPUT",
      trackedVehicle: trackedVeh,
      etaSeconds: etaSec,
      nextEtaSeconds: nextApproaching[0]?.etaSeconds ?? null,
      distanceToVehicleM: trackedVeh && trackedVeh.routeId === leg.routeId
        ? Math.max(0, Math.round(leg.boardingDistanceAlongM - trackedVeh.distanceAlongM))
        : etaSec !== null && trackedVeh ? Math.round(etaSec * Math.max(4.5, trackedVeh.speedMps)) : null,
      distancePassengerToPickupM: distToPickupM,
      walkToPickupSeconds: walkSec,
      approachGeometry: route && trackedVeh && trackedVeh.routeId === route.id && trackedVeh.distanceAlongM <= leg.boardingDistanceAlongM
        ? slicePolyline(route.polyline, trackedVeh.distanceAlongM, leg.boardingDistanceAlongM) : [],
      timingComparison: buildTimingComparison(etaSec !== null ? Math.max(0, Math.ceil(etaSec / 60)) : 0, Math.max(0, Math.ceil(walkSec / 60)), etaSec, walkSec),
      boardingOverlapSec: nextOverlap,
      atStopDwellSec,
      missedGraceSec,
      poorGpsAccuracy: poorAccuracy,
      wrongRouteCandidate: wrongVeh ? { routeId: wrongVeh.routeId, routeCode: wrongVeh.routeCode, vehicleId: wrongVeh.id, directionLabel: wrongVeh.directionLabel } : null,
      notifications,
    },
    smoothedBuffer: nextBuffer,
  };
}
