import { PALETTE } from "@/constants/palette";
import { PLANNER_CONFIG } from "@/constants/transitConfig";
import type { Coordinate, LatLng, MatchedItinerary, RouteData } from "@/types/transit";
import { buildBezierArc } from "./bezierArc";
import { getSimplifyToleranceForTier, getZoomTier, simplifyPolylineMeters } from "./polylineSimplify";

export type FeatureCollection = GeoJSON.FeatureCollection<GeoJSON.Geometry>;

export function emptyCollection(): FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

const simplifyCache = new Map<string, Coordinate[]>();

function getSimplifiedCoords(routeId: string, coords: readonly Coordinate[], toleranceM: number): Coordinate[] {
  if (toleranceM <= 0) return coords.map(([lng, lat]) => [lng, lat]);
  const key = `${routeId}:${toleranceM}`;
  let cached = simplifyCache.get(key);
  if (!cached) {
    cached = simplifyPolylineMeters(coords, toleranceM);
    simplifyCache.set(key, cached);
  }
  return cached;
}

export function buildNetworkGeoJson(
  routes: readonly RouteData[],
  zoom = 12.5,
  highlightedCode: string | null = null
): FeatureCollection {
  if (!highlightedCode) return emptyCollection();
  const toleranceM = getSimplifyToleranceForTier(getZoomTier(zoom));
  const selectedRoutes = routes.filter((r) => {
    const compositeKey = `${r.regionSlug ?? "dki"}::${r.code}`;
    return r.id === highlightedCode || r.code === highlightedCode || compositeKey === highlightedCode;
  });
  return {
    type: "FeatureCollection",
    features: selectedRoutes.map((r) => ({
      type: "Feature",
      properties: {
        code: r.code,
        routeId: r.id,
        direction: r.direction,
        color: r.color ?? PALETTE.primary,
        isDimmed: 0,
        isHighlighted: 1,
      },
      geometry: {
        type: "LineString",
        coordinates: getSimplifiedCoords(r.id, r.polyline, toleranceM).map(([lng, lat]) => [lng, lat]),
      },
    })),
  };
}

export function buildFullCorridorGeoJson(itinerary: MatchedItinerary | null): FeatureCollection {
  if (!itinerary) return emptyCollection();
  return {
    type: "FeatureCollection",
    features: itinerary.legs.map((leg, idx) => ({
      type: "Feature",
      properties: { legIndex: idx, routeCode: leg.routeCode, color: leg.routeColor ?? PALETTE.primary },
      geometry: { type: "LineString", coordinates: leg.fullRouteGeometry.map(([lng, lat]) => [lng, lat]) },
    })),
  };
}

export function buildSelectedLegsGeoJson(itinerary: MatchedItinerary | null): FeatureCollection {
  if (!itinerary) return emptyCollection();
  return {
    type: "FeatureCollection",
    features: itinerary.legs.map((leg, idx) => ({
      type: "Feature",
      properties: { legIndex: idx, routeCode: leg.routeCode, color: leg.routeColor ?? PALETTE.primary },
      geometry: { type: "LineString", coordinates: leg.legGeometry.map(([lng, lat]) => [lng, lat]) },
    })),
  };
}

export function buildWalkGeoJson(
  itinerary: MatchedItinerary | null,
  passengerPos: LatLng | null = null
): FeatureCollection {
  if (itinerary?.needsWalkingToBoard && itinerary.walkToBoard) {
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { isFallback: itinerary.walkToBoard.isFallback },
          geometry: {
            type: "LineString",
            coordinates: itinerary.walkToBoard.geometry.map(([lng, lat]) => [lng, lat]),
          },
        },
      ],
    };
  }
  const leg1 = itinerary?.legs[0];
  if (passengerPos && leg1) {
    const coords = buildBezierArc(passengerPos, leg1.boardingPoint);
    return {
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: { isFallback: true }, geometry: { type: "LineString", coordinates: coords.map(([lng, lat]) => [lng, lat]) } }],
    };
  }
  return emptyCollection();
}

export function buildPickupArcGeoJson(
  userPos: LatLng | null,
  nearestPickupPoint: LatLng | null,
  distanceM: number,
  thresholdM = PLANNER_CONFIG.AMBANG_JEMPUT_M
): FeatureCollection {
  if (!userPos || !nearestPickupPoint || distanceM <= thresholdM) return emptyCollection();
  const arcCoords = buildBezierArc(userPos, nearestPickupPoint);
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { distanceM },
        geometry: { type: "LineString", coordinates: arcCoords.map(([lng, lat]) => [lng, lat]) },
      },
    ],
  };
}

export function buildApproachTrackGeoJson(
  approachGeometry: readonly Coordinate[],
  routeColor: string
): FeatureCollection {
  if (approachGeometry.length < 2) return emptyCollection();
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { color: routeColor },
        geometry: { type: "LineString", coordinates: approachGeometry.map(([lng, lat]) => [lng, lat]) },
      },
    ],
  };
}
