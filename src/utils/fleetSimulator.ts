import { DEFAULT_OPERATING_HOURS, SIMULATION_CONFIG } from "@/constants/transitConfig";
import type { NearestVehicleInfo, RouteData, VehicleSeedData, VehicleSnapshot } from "@/types/transit";
import { interpolateBearing } from "./geoDistance";
import { getRouteOperatingStatus, getWibMinutesOfDay, parseHmToMinutes } from "./operatingHours";
import {
  type CorridorBBox,
  type CorridorPair,
  computeOperationalAlpha,
  cycleTimings,
  offsetLeftMeters,
  preparePolyline,
  sampleFast,
  smoothedHeading,
} from "./fleetCycleMath";

export type { CorridorBBox, CorridorPair };

function computeBBox(outbound: RouteData, inbound: RouteData): CorridorBBox {
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [lng, lat] of [...outbound.polyline, ...inbound.polyline]) {
    if (lng < minLng) minLng = lng; if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
  }
  return { minLng, maxLng, minLat, maxLat };
}

export function buildCorridorPairs(routes: readonly RouteData[]): CorridorPair[] {
  const byKey = new Map<string, { out?: RouteData; in?: RouteData }>();
  for (const r of routes) {
    const key = `${r.regionSlug ?? "default"}::${r.code}`;
    const slot = byKey.get(key) ?? {};
    if (r.direction === "OUTBOUND") slot.out = r;
    else slot.in = r;
    byKey.set(key, slot);
  }
  const pairs: CorridorPair[] = [];
  for (const slot of byKey.values()) {
    const outbound = slot.out ?? slot.in;
    if (!outbound) continue;
    const inbound: RouteData = slot.in ?? {
      ...outbound,
      id: `${outbound.id.replace(/-OUTBOUND$/, "")}-INBOUND`,
      direction: "INBOUND",
      directionLabel: `${outbound.destName} -> ${outbound.originName}`,
      polyline: [...outbound.polyline].reverse(),
      vehicles: [],
    };
    const vehicles = outbound.vehicles.length > 0 ? outbound.vehicles : inbound.vehicles;
    pairs.push({
      code: outbound.code,
      color: outbound.color ?? "#395B64",
      regionSlug: outbound.regionSlug ?? "dki-jakarta",
      fleetCategory: outbound.fleetCategory ?? "PEMERINTAH",
      bbox: computeBBox(outbound, inbound),
      operatingHours: outbound.operatingHours ?? { ...DEFAULT_OPERATING_HOURS },
      outbound,
      inbound,
      outPrep: preparePolyline(outbound.polyline),
      inPrep: preparePolyline(inbound.polyline),
      vehicles,
    });
  }
  return pairs;
}

export function evaluateVehicleAtTime(
  seed: VehicleSeedData,
  pair: CorridorPair,
  simClockSec: number,
  wibMinutes: number = getWibMinutesOfDay()
): VehicleSnapshot {
  const { speed, dwell, tOut, tIn, totalSec, phaseOffsetSec } = cycleTimings(seed, pair);
  const t = ((simClockSec + phaseOffsetSec) % totalSec + totalSec) % totalSec;
  const turnSec = Math.min(SIMULATION_CONFIG.TURN_DURATION_SEC, dwell);
  const slotIdx = seed.fleetSlotIndex ?? 0;
  const totalSlots = Math.max(1, pair.vehicles.length);

  let route = pair.outbound;
  let lat = 0, lng = 0, heading = 0, distanceAlongM = 0, cyclePosM = 0, phaseElapsedSec = t;
  let phase: NonNullable<VehicleSnapshot["phase"]> = "OUTBOUND_DRIVE";

  if (t < tOut) {
    distanceAlongM = t * speed;
    const pt = sampleFast(pair.outPrep, distanceAlongM);
    lat = pt.lat; lng = pt.lng;
    heading = smoothedHeading(pair.outPrep, distanceAlongM);
    cyclePosM = distanceAlongM;
  } else if (t < tOut + dwell) {
    phase = "TERMINAL_B_DWELL"; phaseElapsedSec = t - tOut;
    distanceAlongM = pair.outPrep.totalLengthM;
    const endPt = sampleFast(pair.outPrep, distanceAlongM);
    lat = endPt.lat; lng = endPt.lng;
    const tp = Math.max(0, (phaseElapsedSec - (dwell - turnSec)) / turnSec);
    heading = interpolateBearing(smoothedHeading(pair.outPrep, distanceAlongM), smoothedHeading(pair.inPrep, 0), tp);
    cyclePosM = pair.outPrep.totalLengthM;
    route = tp >= 0.5 ? pair.inbound : pair.outbound;
  } else if (t < tOut + dwell + tIn) {
    phase = "INBOUND_DRIVE"; phaseElapsedSec = t - (tOut + dwell);
    distanceAlongM = phaseElapsedSec * speed;
    const pt = sampleFast(pair.inPrep, distanceAlongM);
    heading = smoothedHeading(pair.inPrep, distanceAlongM);
    const shifted = offsetLeftMeters(pt.lat, pt.lng, heading, 1.8);
    lat = shifted.lat; lng = shifted.lng;
    cyclePosM = pair.outPrep.totalLengthM + distanceAlongM;
    route = pair.inbound;
  } else {
    phase = "TERMINAL_A_DWELL"; phaseElapsedSec = t - (tOut + dwell + tIn);
    distanceAlongM = pair.inPrep.totalLengthM;
    const endPt = sampleFast(pair.inPrep, distanceAlongM);
    const hInEnd = smoothedHeading(pair.inPrep, distanceAlongM);
    const tp = Math.max(0, (phaseElapsedSec - (dwell - turnSec)) / turnSec);
    heading = interpolateBearing(hInEnd, smoothedHeading(pair.outPrep, 0), tp);
    const shifted = offsetLeftMeters(endPt.lat, endPt.lng, hInEnd, 1.8 * (1 - tp));
    lat = shifted.lat; lng = shifted.lng;
    cyclePosM = pair.outPrep.totalLengthM + pair.inPrep.totalLengthM;
    route = tp >= 0.5 ? pair.outbound : pair.inbound;
  }

  return {
    id: seed.id, routeId: route.id, routeCode: pair.code, corridorColor: pair.color,
    fleetSlotIndex: slotIdx, directionLabel: route.directionLabel, code: seed.code, plateNumber: seed.plateNumber,
    lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), heading: Number(heading.toFixed(1)),
    speedMps: phase === "OUTBOUND_DRIVE" || phase === "INBOUND_DRIVE" ? speed : 0,
    distanceAlongM: Math.round(distanceAlongM), cyclePosM: Math.round(cyclePosM), phase,
    operationalAlpha: Number(computeOperationalAlpha(pair, slotIdx, totalSlots, phase, phaseElapsedSec, wibMinutes).toFixed(2)),
    source: "SIMULATION", recordedAt: new Date(simClockSec * 1000).toISOString(),
  };
}

export function evaluateFleetAtTime(
  pairs: readonly CorridorPair[],
  simClockSec: number,
  wibMinutes: number = getWibMinutesOfDay()
): VehicleSnapshot[] {
  const out: VehicleSnapshot[] = [];
  for (const pair of pairs) {
    for (const seed of pair.vehicles) out.push(evaluateVehicleAtTime(seed, pair, simClockSec, wibMinutes));
  }
  return out;
}

export function evaluateVisibleFleetAtTime(
  pairs: readonly CorridorPair[],
  simClockSec: number,
  wibMinutes: number,
  bounds: { west: number; east: number; south: number; north: number },
  trackedVehicleId: string | null = null
): VehicleSnapshot[] {
  const pad = 0.02;
  const out: VehicleSnapshot[] = [];
  for (const pair of pairs) {
    const hasTracked = trackedVehicleId !== null && pair.vehicles.some((v) => v.id === trackedVehicleId);
    const overlaps =
      pair.bbox.maxLng >= bounds.west - pad &&
      pair.bbox.minLng <= bounds.east + pad &&
      pair.bbox.maxLat >= bounds.south - pad &&
      pair.bbox.minLat <= bounds.north + pad;
    if (!overlaps && !hasTracked) continue;
    for (const seed of pair.vehicles) out.push(evaluateVehicleAtTime(seed, pair, simClockSec, wibMinutes));
  }
  return out;
}

export function predictVehicleArrivalSec(
  seed: VehicleSeedData,
  pair: CorridorPair,
  targetRouteId: string,
  targetDistanceAlongM: number,
  simClockSec: number,
  wibMinutes: number = getWibMinutesOfDay()
): number | null {
  const status = getRouteOperatingStatus(pair.operatingHours, wibMinutes);
  const current = evaluateVehicleAtTime(seed, pair, simClockSec, wibMinutes);
  if ((current.operationalAlpha ?? 1) <= 0.05 && status !== "BEROPERASI") return null;

  const { speed, dwell, tOut, totalSec, phaseOffsetSec } = cycleTimings(seed, pair);
  const t = ((simClockSec + phaseOffsetSec) % totalSec + totalSec) % totalSec;
  const isTargetOutbound = targetRouteId === pair.outbound.id;
  const targetPrep = isTargetOutbound ? pair.outPrep : pair.inPrep;
  const clampedTargetM = Math.max(0, Math.min(targetPrep.totalLengthM, targetDistanceAlongM));
  const targetTimeInCycle = isTargetOutbound ? clampedTargetM / speed : tOut + dwell + clampedTargetM / speed;
  const rawDelta = targetTimeInCycle - t;
  const waitSec = rawDelta >= -1.5 ? Math.max(0, rawDelta) : rawDelta + totalSec;
  if (waitSec > totalSec * 1.2) return null;
  if (wibMinutes + waitSec / 60 > parseHmToMinutes(pair.operatingHours.closeWib) + 5) return null;
  return Math.round(waitSec);
}

export function findApproachingFromSimulator(
  pair: CorridorPair,
  targetRouteId: string,
  boardingDistanceAlongM: number,
  simClockSec: number,
  wibMinutes: number = getWibMinutesOfDay(),
  minEtaSec = 0
): NearestVehicleInfo[] {
  const results: NearestVehicleInfo[] = [];
  for (const seed of pair.vehicles) {
    const snap = evaluateVehicleAtTime(seed, pair, simClockSec, wibMinutes);
    if ((snap.operationalAlpha ?? 1) <= 0.05) continue;
    const etaSec = predictVehicleArrivalSec(seed, pair, targetRouteId, boardingDistanceAlongM, simClockSec, wibMinutes);
    if (etaSec === null || etaSec < minEtaSec) continue;
    results.push({
      vehicle: snap, distanceAlongPolylineM: Math.round(etaSec * seed.speedMps),
      etaSeconds: etaSec, etaMinutes: Math.max(1, Math.ceil(etaSec / 60)),
    });
  }
  results.sort((a, b) => a.etaSeconds - b.etaSeconds);
  return results;
}
