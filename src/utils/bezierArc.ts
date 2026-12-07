import { JABODETABEK_BOUNDS } from "@/constants/transitConfig";
import type { Coordinate, LatLng } from "@/types/transit";
import { haversineLatLng } from "./geoDistance";

export function isInsideJabodetabek(lat: number, lng: number): boolean {
  return (
    lat >= JABODETABEK_BOUNDS.minLat &&
    lat <= JABODETABEK_BOUNDS.maxLat &&
    lng >= JABODETABEK_BOUNDS.minLng &&
    lng <= JABODETABEK_BOUNDS.maxLng
  );
}

export function buildBezierArc(from: LatLng, to: LatLng, steps = 24): Coordinate[] {
  const distM = haversineLatLng(from, to);
  if (distM < 1) return [[from.lng, from.lat], [to.lng, to.lat]];

  const midLng = (from.lng + to.lng) / 2;
  const midLat = (from.lat + to.lat) / 2;
  const cosLat = Math.cos((midLat * Math.PI) / 180);
  const dx = (to.lng - from.lng) * cosLat;
  const dy = to.lat - from.lat;
  const len = Math.hypot(dx, dy) || 1;
  // Gentle northward-biased perpendicular bulge proportional to segment length
  const rawPerpX = -dy / len;
  const rawPerpY = dx / len;
  const sign = rawPerpY >= 0 ? 1 : -1;
  const arcOffsetDeg = Math.min(len * 0.28, 0.0032);
  const ctrlLng = midLng + (sign * rawPerpX * arcOffsetDeg) / Math.max(0.2, cosLat);
  const ctrlLat = midLat + sign * rawPerpY * arcOffsetDeg;

  const coords: Coordinate[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const lng = inv * inv * from.lng + 2 * inv * t * ctrlLng + t * t * to.lng;
    const lat = inv * inv * from.lat + 2 * inv * t * ctrlLat + t * t * to.lat;
    coords.push([Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
  }
  return coords;
}

const COMPASS_LABELS = [
  "Utara",
  "Timur Laut",
  "Timur",
  "Tenggara",
  "Selatan",
  "Barat Daya",
  "Barat",
  "Barat Laut",
] as const;

export function bearingToCompassId(bearingDeg: number): string {
  const normalized = ((bearingDeg % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return COMPASS_LABELS[idx] ?? "Utara";
}

