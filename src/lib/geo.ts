import type { Coordinate, LatLng, SnapResult, WaypointData } from "./types";

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineMeters(a: Coordinate, b: Coordinate): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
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

export function interpolateBearing(
  fromDeg: number,
  toDeg: number,
  t: number
): number {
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
    if (prev && curr) {
      running += haversineMeters(prev, curr);
    }
    cum.push(running);
  }
  return cum;
}

export function polylineLengthMeters(polyline: readonly Coordinate[]): number {
  const cum = cumulativeDistances(polyline);
  return cum[cum.length - 1] ?? 0;
}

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
  let bestDist = Infinity;
  let bestAlong = 0;
  let bestCoord: Coordinate = first;
  let bestSegIdx = 0;
  let bestBearing = 0;
  let acc = 0;

  for (let i = 0; i < polyline.length - 1; i += 1) {
    const a = polyline[i]!;
    const b = polyline[i + 1]!;
    const segLen = haversineMeters(a, b);
    const ax = (a[0] - point.lng) * lonScale;
    const ay = (a[1] - point.lat) * latScale;
    const bx = (b[0] - point.lng) * lonScale;
    const by = (b[1] - point.lat) * latScale;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq)) : 0;

    const projLng = a[0] + t * (b[0] - a[0]);
    const projLat = a[1] + t * (b[1] - a[1]);
    const proj: Coordinate = [projLng, projLat];
    const dist = haversineMeters([point.lng, point.lat], proj);

    if (dist < bestDist) {
      bestDist = dist;
      bestAlong = acc + t * segLen;
      bestCoord = proj;
      bestSegIdx = i;
      bestBearing = computeBearing(a, b);
    }
    acc += segLen;
  }

  return {
    point: bestCoord,
    lat: bestCoord[1],
    lng: bestCoord[0],
    distanceToRouteM: bestDist,
    distanceAlongRouteM: bestAlong,
    segmentIndex: bestSegIdx,
    bearing: bestBearing,
  };
}

export function samplePointAlongPolyline(
  polyline: readonly Coordinate[],
  distanceM: number
): { lat: number; lng: number; bearing: number; distanceAlongM: number } {
  if (polyline.length === 0) {
    return { lat: -6.2088, lng: 106.8456, bearing: 0, distanceAlongM: 0 };
  }
  const first = polyline[0]!;
  if (polyline.length === 1) {
    return { lat: first[1], lng: first[0], bearing: 0, distanceAlongM: 0 };
  }

  const cum = cumulativeDistances(polyline);
  const total = cum[cum.length - 1] ?? 0;
  const target = Math.max(0, Math.min(total, distanceM));

  for (let i = 0; i < polyline.length - 1; i += 1) {
    const startD = cum[i] ?? 0;
    const endD = cum[i + 1] ?? startD;
    if (target <= endD || i === polyline.length - 2) {
      const a = polyline[i]!;
      const b = polyline[i + 1]!;
      const segLen = endD - startD;
      const ratio = segLen > 0 ? Math.max(0, Math.min(1, (target - startD) / segLen)) : 0;
      return {
        lng: a[0] + ratio * (b[0] - a[0]),
        lat: a[1] + ratio * (b[1] - a[1]),
        bearing: computeBearing(a, b),
        distanceAlongM: target,
      };
    }
  }

  const last = polyline[polyline.length - 1]!;
  const prev = polyline[polyline.length - 2]!;
  return {
    lng: last[0],
    lat: last[1],
    bearing: computeBearing(prev, last),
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
  const result: Coordinate[] = [[startPt.lng, startPt.lat]];

  for (let i = 0; i < polyline.length; i += 1) {
    const d = cum[i] ?? 0;
    if (d > start && d < end) {
      result.push(polyline[i]!);
    }
  }
  result.push([endPt.lng, endPt.lat]);
  return result;
}

export function nearestWaypointName(
  waypoints: readonly WaypointData[],
  distanceAlongM: number,
  fallbackName: string
): string {
  if (waypoints.length === 0) return fallbackName;
  let best = waypoints[0]!;
  let bestDelta = Math.abs(best.distanceAlongM - distanceAlongM);
  for (let i = 1; i < waypoints.length; i += 1) {
    const wp = waypoints[i]!;
    const delta = Math.abs(wp.distanceAlongM - distanceAlongM);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = wp;
    }
  }
  return best.name;
}

