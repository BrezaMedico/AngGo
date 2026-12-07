import type { Coordinate, LatLng } from "@/types/transit";

const EARTH_RADIUS_M = 6_371_000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineMeters(a: Coordinate, b: Coordinate): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function haversineLatLng(a: LatLng, b: LatLng): number {
  return haversineMeters([a.lng, a.lat], [b.lng, b.lat]);
}

export function computeBearing(from: Coordinate, to: Coordinate): number {
  const lat1 = toRad(from[1]);
  const lat2 = toRad(to[1]);
  const dLon = toRad(to[0] - from[0]);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateBearing(fromDeg: number, toDeg: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const diff = ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
  return (fromDeg + diff * clamped + 360) % 360;
}

export function cumulativeDistances(polyline: readonly Coordinate[]): number[] {
  if (polyline.length === 0) return [];
  const cum: number[] = [0];
  let running = 0;
  for (let i = 1; i < polyline.length; i += 1) {
    const prev = polyline[i - 1];
    const curr = polyline[i];
    if (prev && curr) running += haversineMeters(prev, curr);
    cum.push(running);
  }
  return cum;
}

export function polylineLengthMeters(polyline: readonly Coordinate[]): number {
  const cum = cumulativeDistances(polyline);
  return cum[cum.length - 1] ?? 0;
}

