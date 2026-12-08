import { MAP_COLORS, PALETTE } from "@/constants/palette";
import { PLANNER_CONFIG } from "@/constants/transitConfig";
import type { Coordinate, LatLng, MatchedItinerary, RouteData, RouteLeg, VehicleSnapshot } from "@/types/transit";
import { buildBezierArc } from "./bezierArc";
import { getSimplifyToleranceForTier, getZoomTier, simplifyPolylineMeters } from "./polylineSimplify";
import { slicePolyline } from "./polylineSample";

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

export function buildSplitRideGeoJson(
  itinerary: MatchedItinerary | null,
  activeLegIndex: number,
  activeRoutePolyline: readonly Coordinate[],
  splitDistanceM: number
): { passed: FeatureCollection; remaining: FeatureCollection } {
  if (!itinerary || itinerary.legs.length === 0) {
    return { passed: emptyCollection(), remaining: emptyCollection() };
  }

  const passedFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];
  const remainingFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];

  for (let idx = 0; idx < itinerary.legs.length; idx += 1) {
    const leg = itinerary.legs[idx]!;
    if (idx < activeLegIndex) {
      passedFeatures.push({
        type: "Feature",
        properties: { legIndex: idx, routeCode: leg.routeCode, color: MAP_COLORS.routePassed },
        geometry: { type: "LineString", coordinates: leg.legGeometry.map(([lng, lat]) => [lng, lat]) },
      });
    } else if (idx > activeLegIndex) {
      remainingFeatures.push({
        type: "Feature",
        properties: { legIndex: idx, routeCode: leg.routeCode, color: MAP_COLORS.routeRemaining },
        geometry: { type: "LineString", coordinates: leg.legGeometry.map(([lng, lat]) => [lng, lat]) },
      });
    } else {
      const poly = activeRoutePolyline.length >= 2 ? activeRoutePolyline : leg.fullRouteGeometry;
      const startM = leg.boardingDistanceAlongM;
      const endM = leg.alightingDistanceAlongM;
      const clampedSplit = Math.max(startM, Math.min(endM, splitDistanceM));

      if (clampedSplit > startM + 5 && poly.length >= 2) {
        const passedSlice = slicePolyline(poly, startM, clampedSplit);
        if (passedSlice.length >= 2) {
          passedFeatures.push({
            type: "Feature",
            properties: { legIndex: idx, routeCode: leg.routeCode, color: MAP_COLORS.routePassed },
            geometry: { type: "LineString", coordinates: passedSlice.map(([lng, lat]) => [lng, lat]) },
          });
        }
      }

      if (endM > clampedSplit + 5 && poly.length >= 2) {
        const remSlice = slicePolyline(poly, clampedSplit, endM);
        const coords = remSlice.length >= 2 ? remSlice : leg.legGeometry;
        if (coords.length >= 2) {
          remainingFeatures.push({
            type: "Feature",
            properties: { legIndex: idx, routeCode: leg.routeCode, color: MAP_COLORS.routeRemaining },
            geometry: { type: "LineString", coordinates: coords.map(([lng, lat]) => [lng, lat]) },
          });
        }
      }
    }
  }

  return {
    passed: { type: "FeatureCollection", features: passedFeatures },
    remaining: { type: "FeatureCollection", features: remainingFeatures },
  };
}

export function buildLivePickupApproachCoords(
  routes: readonly RouteData[],
  leg: RouteLeg | undefined,
  trackedVehicle: VehicleSnapshot | null | undefined,
  fallbackCoords: readonly Coordinate[]
): Coordinate[] {
  if (!leg || !trackedVehicle) return [...fallbackCoords];
  const targetRoute = routes.find((r) => r.id === leg.routeId);
  if (trackedVehicle.routeId === leg.routeId && trackedVehicle.distanceAlongM <= leg.boardingDistanceAlongM + 25 && targetRoute) {
    if (leg.boardingDistanceAlongM - trackedVehicle.distanceAlongM < 12) {
      return [[trackedVehicle.lng, trackedVehicle.lat], [leg.boardingPoint.lng, leg.boardingPoint.lat]];
    }
    const sliced = slicePolyline(targetRoute.polyline, trackedVehicle.distanceAlongM, leg.boardingDistanceAlongM);
    if (sliced.length >= 2) return sliced;
  }
  const incomingRoute = routes.find((r) => r.code === leg.routeCode && r.id === trackedVehicle.routeId && r.id !== leg.routeId);
  if (incomingRoute && targetRoute) {
    const tail =
      trackedVehicle.distanceAlongM < incomingRoute.totalLengthM - 12
        ? slicePolyline(incomingRoute.polyline, trackedVehicle.distanceAlongM, incomingRoute.totalLengthM)
        : ([[trackedVehicle.lng, trackedVehicle.lat]] as Coordinate[]);
    const head =
      leg.boardingDistanceAlongM >= 12
        ? slicePolyline(targetRoute.polyline, 0, leg.boardingDistanceAlongM)
        : ([[leg.boardingPoint.lng, leg.boardingPoint.lat]] as Coordinate[]);
    const stitched = [...tail, ...head];
    if (stitched.length >= 2) return stitched;
  }
  if (trackedVehicle.routeId === leg.routeId && trackedVehicle.distanceAlongM > leg.boardingDistanceAlongM + 25 && targetRoute) {
    const otherRoute = routes.find(
      (r) => r.code === leg.routeCode && r.id !== leg.routeId && (!targetRoute.regionSlug || r.regionSlug === targetRoute.regionSlug)
    );
    const tail =
      trackedVehicle.distanceAlongM < targetRoute.totalLengthM - 12
        ? slicePolyline(targetRoute.polyline, trackedVehicle.distanceAlongM, targetRoute.totalLengthM)
        : ([[trackedVehicle.lng, trackedVehicle.lat]] as Coordinate[]);
    const head =
      leg.boardingDistanceAlongM >= 12
        ? slicePolyline(targetRoute.polyline, 0, leg.boardingDistanceAlongM)
        : ([[leg.boardingPoint.lng, leg.boardingPoint.lat]] as Coordinate[]);
    const stitched = [...tail, ...(otherRoute ? otherRoute.polyline : []), ...head];
    if (stitched.length >= 2) return stitched;
  }
  if (fallbackCoords.length >= 2) return [...fallbackCoords];
  return [[trackedVehicle.lng, trackedVehicle.lat], [leg.boardingPoint.lng, leg.boardingPoint.lat]];
}
