import type { Coordinate, LatLng, SnapResult } from "@/types/transit";
import { computeBearing, haversineMeters, toRad } from "./geoDistance";

export function snapPointToPolyline(
  point: LatLng,
  polyline: readonly Coordinate[]
): SnapResult {
  if (polyline.length === 0) {
    return {
      point: [point.lng, point.lat],
      lat: point.lat,
      lng: point.lng,
      distanceToRouteM: Infinity,
      distanceAlongRouteM: 0,
      segmentIndex: 0,
      bearing: 0,
    };
  }
  const first = polyline[0]!;
  if (polyline.length === 1) {
    return {
      point: first,
      lat: first[1],
      lng: first[0],
      distanceToRouteM: haversineMeters([point.lng, point.lat], first),
      distanceAlongRouteM: 0,
      segmentIndex: 0,
      bearing: 0,
    };
  }

  const lonScale = Math.cos(toRad(point.lat)) * 111_320;
  const latScale = 111_320;
  let best = { dist: Infinity, along: 0, coord: first as Coordinate, segIdx: 0, bearing: 0 };
  let acc = 0;

  for (let i = 0; i < polyline.length - 1; i += 1) {
    const a = polyline[i]!;
    const b = polyline[i + 1]!;
    const segLen = haversineMeters(a, b);
    const dx = (b[0] - a[0]) * lonScale;
    const dy = (b[1] - a[1]) * latScale;
    const ax = (a[0] - point.lng) * lonScale;
    const ay = (a[1] - point.lat) * latScale;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq)) : 0;
    const proj: Coordinate = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const dist = haversineMeters([point.lng, point.lat], proj);
    if (dist < best.dist) {
      best = { dist, along: acc + t * segLen, coord: proj, segIdx: i, bearing: computeBearing(a, b) };
    }
    acc += segLen;
  }

  return {
    point: best.coord,
    lat: best.coord[1],
    lng: best.coord[0],
    distanceToRouteM: best.dist,
    distanceAlongRouteM: best.along,
    segmentIndex: best.segIdx,
    bearing: best.bearing,
  };
}
