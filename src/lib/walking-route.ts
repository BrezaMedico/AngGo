import { haversineLatLng } from "./geo";
import { MemoryTtlCache, UpstreamMinIntervalGate } from "./rate-limit";
import type { Coordinate, LatLng, WalkSegment } from "./types";

const WALK_CACHE = new MemoryTtlCache<WalkSegment>(250, 15 * 60 * 1000);
const OSRM_GATE = new UpstreamMinIntervalGate(1050);
const STRAIGHT_FALLBACK_FACTOR = 1.25;
const WALK_SPEED_MPS = 1.25;

interface OsrmResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      type?: string;
      coordinates?: Array<[number, number]>;
    };
  }>;
}

function buildFallbackWalk(from: LatLng, to: LatLng): WalkSegment {
  const straight = haversineLatLng(from, to);
  const distanceM = Math.max(10, Math.round(straight * STRAIGHT_FALLBACK_FACTOR));
  const durationSeconds = Math.max(15, Math.round(distanceM / WALK_SPEED_MPS));
  const geometry: Coordinate[] = [
    [from.lng, from.lat],
    [to.lng, to.lat],
  ];
  return {
    from,
    to,
    distanceM,
    durationSeconds,
    geometry,
    isFallback: true,
  };
}

function cacheKey(from: LatLng, to: LatLng): string {
  return `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
}

export async function getWalkingRoute(from: LatLng, to: LatLng): Promise<WalkSegment> {
  const key = cacheKey(from, to);
  const cached = WALK_CACHE.get(key);
  if (cached) return cached;

  // shortcut: when OSRM demo server quota (1 req/s) is saturated or unreachable, degrade to dashed direct line marked isFallback=true
  if (!OSRM_GATE.canCallNow()) {
    const fb = buildFallbackWalk(from, to);
    WALK_CACHE.set(key, fb);
    return fb;
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, {
      headers: { "User-Agent": "AngGo-Jabodetabek/1.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      const fb = buildFallbackWalk(from, to);
      return fb;
    }
    const data = (await res.json()) as OsrmResponse;
    const first = data.routes?.[0];
    const coords = first?.geometry?.coordinates;
    if (
      data.code !== "Ok" ||
      !first ||
      !coords ||
      coords.length < 2 ||
      typeof first.distance !== "number"
    ) {
      return buildFallbackWalk(from, to);
    }

    const segment: WalkSegment = {
      from,
      to,
      distanceM: Math.round(first.distance),
      durationSeconds: Math.max(
        15,
        Math.round(
          typeof first.duration === "number"
            ? first.duration
            : first.distance / WALK_SPEED_MPS
        )
      ),
      geometry: coords.map((c) => [c[0], c[1]] as const),
      isFallback: false,
    };
    WALK_CACHE.set(key, segment);
    return segment;
  } catch {
    return buildFallbackWalk(from, to);
  }
}

