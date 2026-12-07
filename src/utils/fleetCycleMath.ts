import { SIMULATION_CONFIG } from "@/constants/transitConfig";
import type { Coordinate, OperatingHoursInfo, RouteData, VehicleSeedData, VehicleSnapshot } from "@/types/transit";
import { computeBearing, cumulativeDistances, toRad } from "./geoDistance";
import { parseHmToMinutes } from "./operatingHours";

export interface PreparedPolyline {
  coords: readonly Coordinate[];
  cumDistM: readonly number[];
  totalLengthM: number;
}

export interface CorridorBBox {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

export interface CorridorPair {
  code: string;
  color: string;
  regionSlug: string;
  fleetCategory: "PEMERINTAH" | "SWASTA";
  bbox: CorridorBBox;
  operatingHours: OperatingHoursInfo;
  outbound: RouteData;
  inbound: RouteData;
  outPrep: PreparedPolyline;
  inPrep: PreparedPolyline;
  vehicles: readonly VehicleSeedData[];
}

export function preparePolyline(coords: readonly Coordinate[]): PreparedPolyline {
  const cum = cumulativeDistances(coords);
  return { coords, cumDistM: cum, totalLengthM: Math.max(1, cum[cum.length - 1] ?? 1) };
}

export function sampleFast(prep: PreparedPolyline, distanceM: number): { lat: number; lng: number; bearing: number } {
  const { coords, cumDistM, totalLengthM } = prep;
  if (coords.length === 0) return { lat: -6.2088, lng: 106.827, bearing: 0 };
  if (coords.length === 1) return { lat: coords[0]![1], lng: coords[0]![0], bearing: 0 };
  const s = Math.max(0, Math.min(totalLengthM, distanceM));
  let lo = 0;
  let hi = coords.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const d0 = cumDistM[mid]!;
    const d1 = cumDistM[mid + 1]!;
    if (s < d0) hi = mid - 1;
    else if (s > d1) lo = mid + 1;
    else { lo = mid; break; }
  }
  const idx = Math.max(0, Math.min(coords.length - 2, lo));
  const a = coords[idx]!;
  const b = coords[idx + 1]!;
  const span = (cumDistM[idx + 1] ?? 0) - (cumDistM[idx] ?? 0);
  const t = span > 0 ? Math.max(0, Math.min(1, (s - (cumDistM[idx] ?? 0)) / span)) : 0;
  return { lng: a[0] + t * (b[0] - a[0]), lat: a[1] + t * (b[1] - a[1]), bearing: computeBearing(a, b) };
}

export function smoothedHeading(prep: PreparedPolyline, s: number): number {
  const half = SIMULATION_CONFIG.HEADING_SAMPLE_SPAN_M;
  const pBack = sampleFast(prep, Math.max(0, s - half));
  const pFwd = sampleFast(prep, Math.min(prep.totalLengthM, s + half));
  if (Math.abs(pBack.lat - pFwd.lat) + Math.abs(pBack.lng - pFwd.lng) < 1e-7) return sampleFast(prep, s).bearing;
  return computeBearing([pBack.lng, pBack.lat], [pFwd.lng, pFwd.lat]);
}

export function offsetLeftMeters(lat: number, lng: number, bearingDeg: number, meters: number): { lat: number; lng: number } {
  if (meters <= 0) return { lat, lng };
  const leftRad = toRad((bearingDeg - 90 + 360) % 360);
  const cosLat = Math.cos(toRad(lat));
  return {
    lat: lat + (meters * Math.cos(leftRad)) / 111_320,
    lng: lng + (meters * Math.sin(leftRad)) / (111_320 * Math.max(0.2, cosLat)),
  };
}

export function cycleTimings(seed: VehicleSeedData, pair: CorridorPair) {
  const speed = Math.max(4.17, Math.min(8.33, seed.speedMps));
  const dwell = Math.max(SIMULATION_CONFIG.MIN_DWELL_SEC, Math.min(SIMULATION_CONFIG.MAX_DWELL_SEC, seed.dwellSec ?? 32));
  const tOut = pair.outPrep.totalLengthM / speed;
  const tIn = pair.inPrep.totalLengthM / speed;
  const totalSec = tOut + dwell + tIn + dwell;
  const baseFrac = seed.phaseFrac ?? (pair.outPrep.totalLengthM > 0 ? seed.initialOffsetM / (pair.outPrep.totalLengthM + pair.inPrep.totalLengthM) : 0);
  return { speed, dwell, tOut, tIn, totalSec, phaseOffsetSec: (((baseFrac % 1) + 1) % 1) * totalSec };
}

function isPeakMinute(min: number): boolean {
  return (min >= 6 * 60 - 15 && min <= 9 * 60) || (min >= 16 * 60 - 15 && min <= 19 * 60);
}

export function computeOperationalAlpha(
  pair: CorridorPair,
  slotIdx: number,
  totalSlots: number,
  phase: VehicleSnapshot["phase"],
  elapsedInPhaseSec: number,
  wibMinutes: number
): number {
  const openMin = parseHmToMinutes(pair.operatingHours.openWib);
  const closeMin = parseHmToMinutes(pair.operatingHours.closeWib);
  const spread = totalSlots > 1 ? (slotIdx / (totalSlots - 1)) * 14 : 0;
  const staggerOpenMin = openMin - 15 + spread;
  const staggerCloseMin = closeMin - 15 + (14 - spread);
  const offPeakAllowed = slotIdx < Math.ceil(totalSlots * 0.67);

  if (phase === "OUTBOUND_DRIVE" || phase === "INBOUND_DRIVE") {
    const legStartedMin = wibMinutes - elapsedInPhaseSec / 60;
    const withinHours = legStartedMin >= staggerOpenMin && legStartedMin < staggerCloseMin;
    const allowedAtStart = offPeakAllowed || isPeakMinute(legStartedMin);
    return withinHours && allowedAtStart ? 1 : 0;
  }

  const withinHours = wibMinutes >= staggerOpenMin && wibMinutes < staggerCloseMin;
  const allowedNow = offPeakAllowed || isPeakMinute(wibMinutes);
  if (withinHours && allowedNow) return 1;
  if (wibMinutes >= staggerOpenMin && elapsedInPhaseSec < 10) {
    return Math.max(0, 1 - elapsedInPhaseSec / 10);
  }
  return 0;
}
