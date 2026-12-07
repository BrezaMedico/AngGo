import type { Coordinate } from "@/types/transit";

const METERS_PER_DEG_LAT = 111_320;

function pointToSegmentMeters(p: Coordinate, a: Coordinate, b: Coordinate): number {
  const cosLat = Math.cos((a[1] * Math.PI) / 180);
  const scaleLon = METERS_PER_DEG_LAT * cosLat;
  const px = (p[0] - a[0]) * scaleLon;
  const py = (p[1] - a[1]) * METERS_PER_DEG_LAT;
  const bx = (b[0] - a[0]) * scaleLon;
  const by = (b[1] - a[1]) * METERS_PER_DEG_LAT;
  const lenSq = bx * bx + by * by;
  if (lenSq <= 0) return Math.hypot(px, py);
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
  return Math.hypot(px - t * bx, py - t * by);
}

function dpRecursive(
  pts: readonly Coordinate[],
  start: number,
  end: number,
  toleranceM: number,
  keep: Uint8Array
): void {
  if (end <= start + 1) return;
  let maxDist = -1;
  let maxIdx = -1;
  const a = pts[start]!;
  const b = pts[end]!;
  for (let i = start + 1; i < end; i += 1) {
    const d = pointToSegmentMeters(pts[i]!, a, b);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > toleranceM && maxIdx > start) {
    keep[maxIdx] = 1;
    dpRecursive(pts, start, maxIdx, toleranceM, keep);
    dpRecursive(pts, maxIdx, end, toleranceM, keep);
  }
}

export function simplifyPolylineMeters(
  polyline: readonly Coordinate[],
  toleranceM: number
): Coordinate[] {
  if (toleranceM <= 0 || polyline.length <= 2) return [...polyline];
  const keep = new Uint8Array(polyline.length);
  keep[0] = 1;
  keep[polyline.length - 1] = 1;
  dpRecursive(polyline, 0, polyline.length - 1, toleranceM, keep);
  const out: Coordinate[] = [];
  for (let i = 0; i < polyline.length; i += 1) {
    if (keep[i]) out.push(polyline[i]!);
  }
  return out;
}

export type ZoomTier = "far" | "mid" | "near";

export function getZoomTier(zoom: number): ZoomTier {
  if (zoom < 12) return "far";
  if (zoom < 14) return "mid";
  return "near";
}

export function getSimplifyToleranceForTier(tier: ZoomTier): number {
  if (tier === "far") return 45;
  if (tier === "mid") return 18;
  return 0;
}

