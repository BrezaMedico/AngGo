import type { Coordinate, WaypointData } from "@/types/transit";
import { computeBearing, cumulativeDistances } from "./geoDistance";

export function samplePointAlongPolyline(
  polyline: readonly Coordinate[],
  distanceM: number
): { lat: number; lng: number; bearing: number; distanceAlongM: number } {
  if (polyline.length === 0) return { lat: -6.2088, lng: 106.8456, bearing: 0, distanceAlongM: 0 };
  const first = polyline[0]!;
  if (polyline.length === 1) return { lat: first[1], lng: first[0], bearing: 0, distanceAlongM: 0 };

  const cum = cumulativeDistances(polyline);
  const total = cum[cum.length - 1] ?? 0;
  const target = Math.max(0, Math.min(total, distanceM));

  for (let i = 0; i < polyline.length - 1; i += 1) {
    const startD = cum[i] ?? 0;
    const endD = cum[i + 1] ?? startD;
    if (target <= endD || i === polyline.length - 2) {
      const a = polyline[i]!;
      const b = polyline[i + 1]!;
      const ratio = endD > startD ? Math.max(0, Math.min(1, (target - startD) / (endD - startD))) : 0;
      return {
        lng: a[0] + ratio * (b[0] - a[0]),
        lat: a[1] + ratio * (b[1] - a[1]),
        bearing: computeBearing(a, b),
        distanceAlongM: target,
      };
    }
  }
  const last = polyline[polyline.length - 1]!;
  return {
    lng: last[0],
    lat: last[1],
    bearing: computeBearing(polyline[polyline.length - 2]!, last),
    distanceAlongM: total,
  };
}

export function slicePolyline(
  polyline: readonly Coordinate[],
  startDistM: number,
  endDistM: number
): Coordinate[] {
  if (polyline.length < 2) return [...polyline];
  const cum = cumulativeDistances(polyline);
  const total = cum[cum.length - 1] ?? 0;
  const start = Math.max(0, Math.min(total, startDistM));
  const end = Math.max(start, Math.min(total, endDistM));
  const startPt = samplePointAlongPolyline(polyline, start);
  const endPt = samplePointAlongPolyline(polyline, end);
  const out: Coordinate[] = [[startPt.lng, startPt.lat]];
  for (let i = 0; i < polyline.length; i += 1) {
    const d = cum[i] ?? 0;
    if (d > start && d < end) out.push(polyline[i]!);
  }
  out.push([endPt.lng, endPt.lat]);
  return out;
}

export function nearestWaypointName(
  waypoints: readonly WaypointData[],
  distanceAlongM: number,
  fallback: string
): string {
  if (waypoints.length === 0) return fallback;
  let best = waypoints[0]!;
  for (let i = 1; i < waypoints.length; i += 1) {
    const wp = waypoints[i]!;
    if (Math.abs(wp.distanceAlongM - distanceAlongM) < Math.abs(best.distanceAlongM - distanceAlongM)) {
      best = wp;
    }
  }
  return best.name;
}

