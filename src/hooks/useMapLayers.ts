"use client";

import { type GeoJSONSource, LngLatBounds, type Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { MAP_COLORS } from "@/constants/palette";
import { getRegionMeta } from "@/constants/regions";
import { PLANNER_CONFIG } from "@/constants/transitConfig";
import type { LatLng, MatchedItinerary, PickupSessionState, RouteData } from "@/types/transit";
import { buildAccuracyPolygonGeoJson, buildStopsGeoJson } from "@/utils/mapFeatureGeoJson";
import {
  buildApproachTrackGeoJson,
  buildFullCorridorGeoJson,
  buildLivePickupApproachCoords,
  buildNetworkGeoJson,
  buildPickupArcGeoJson,
  buildSelectedLegsGeoJson,
  buildSplitRideGeoJson,
  buildWalkGeoJson,
  emptyCollection,
} from "@/utils/mapGeoJson";
import { getZoomTier } from "@/utils/polylineSimplify";

interface UseMapLayersProps {
  mapRef: React.RefObject<MapLibreMap | null>;
  styleLoaded: boolean;
  routes: readonly RouteData[];
  origin: LatLng | null;
  userAccuracyM: number;
  destination: LatLng | null;
  selectedItinerary: MatchedItinerary | null;
  pickupSession: PickupSessionState | null;
  nearestPickupPoint: LatLng | null;
  nearestPickupDistanceM: number;
  highlightedRouteCode: string | null;
  zoomLevel: number;
  regionFilter?: string;
  is3DNav: boolean;
  cameraFollowActive: boolean;
  focusVehicleId: string | null;
  entering3DUntilRef: React.RefObject<number>;
  recenterSignal: number;
  fitTrackedSignal: number;
}

export function useMapLayers(props: UseMapLayersProps) {
  const {
    mapRef, styleLoaded, routes, origin, userAccuracyM, destination, selectedItinerary,
    pickupSession, nearestPickupPoint, nearestPickupDistanceM, highlightedRouteCode,
    zoomLevel, regionFilter = "ALL", is3DNav, cameraFollowActive, focusVehicleId, entering3DUntilRef,
    recenterSignal, fitTrackedSignal,
  } = props;

  const zoomTier = getZoomTier(zoomLevel);
  const target3DRef = useRef<{ lat: number; lng: number } | null>(null);
  const prevRegionRef = useRef<string>(regionFilter);
  useEffect(() => {
    const v = pickupSession?.trackedVehicle;
    target3DRef.current = v ? { lat: v.lat, lng: v.lng } : origin ? { lat: origin.lat, lng: origin.lng } : null;
  }, [pickupSession?.trackedVehicle, origin]);

  // Sync vector network + route layers cleanly on data/zoom/highlight/session change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    const activeItin = pickupSession?.itinerary ?? selectedItinerary;
    const activeCode = highlightedRouteCode;
    (map.getSource("anggo-network") as GeoJSONSource | undefined)?.setData(buildNetworkGeoJson(routes, zoomLevel, activeCode));
    (map.getSource("anggo-pickup-arc") as GeoJSONSource | undefined)?.setData(
      pickupSession ? emptyCollection() : buildPickupArcGeoJson(origin, nearestPickupPoint, nearestPickupDistanceM, PLANNER_CONFIG.AMBANG_JEMPUT_M)
    );
    (map.getSource("anggo-user-accuracy") as GeoJSONSource | undefined)?.setData(buildAccuracyPolygonGeoJson(origin, userAccuracyM));
    (map.getSource("anggo-stops") as GeoJSONSource | undefined)?.setData(buildStopsGeoJson(origin, destination, activeItin, pickupSession));

    if (pickupSession) {
      const leg = pickupSession.itinerary.legs[pickupSession.activeLegIndex];
      const isRiding = pickupSession.status === "SUDAH_NAIK" || pickupSession.status === "DI_PERJALANAN";
      const isArrived = pickupSession.status === "SELESAI";
      (map.getSource("anggo-full-corridor") as GeoJSONSource | undefined)?.setData(emptyCollection());
      (map.getSource("anggo-walk") as GeoJSONSource | undefined)?.setData(emptyCollection());

      if (isArrived) {
        const completed = buildSplitRideGeoJson(pickupSession.itinerary, pickupSession.itinerary.legs.length, [], 0);
        (map.getSource("anggo-leg-passed") as GeoJSONSource | undefined)?.setData(completed.passed);
        (map.getSource("anggo-selected-legs") as GeoJSONSource | undefined)?.setData(emptyCollection());
        (map.getSource("anggo-track-approach") as GeoJSONSource | undefined)?.setData(emptyCollection());
      } else if (isRiding && leg) {
        const tv = pickupSession.trackedVehicle;
        const splitDistM =
          tv && tv.routeId === leg.routeId
            ? Math.max(leg.boardingDistanceAlongM, Math.min(leg.alightingDistanceAlongM, tv.distanceAlongM))
            : Math.max(leg.boardingDistanceAlongM, leg.alightingDistanceAlongM - pickupSession.distanceToAlightM);
        const legRoute = routes.find((r) => r.id === leg.routeId);
        const split = buildSplitRideGeoJson(pickupSession.itinerary, pickupSession.activeLegIndex, legRoute?.polyline ?? [], splitDistM);
        (map.getSource("anggo-leg-passed") as GeoJSONSource | undefined)?.setData(split.passed);
        (map.getSource("anggo-selected-legs") as GeoJSONSource | undefined)?.setData(split.remaining);
        (map.getSource("anggo-track-approach") as GeoJSONSource | undefined)?.setData(emptyCollection());
      } else {
        const approachCoords = buildLivePickupApproachCoords(routes, leg, pickupSession.trackedVehicle, pickupSession.approachGeometry);
        (map.getSource("anggo-leg-passed") as GeoJSONSource | undefined)?.setData(emptyCollection());
        (map.getSource("anggo-selected-legs") as GeoJSONSource | undefined)?.setData(emptyCollection());
        (map.getSource("anggo-track-approach") as GeoJSONSource | undefined)?.setData(
          buildApproachTrackGeoJson(approachCoords, MAP_COLORS.routePickup)
        );
      }
      return;
    }

    (map.getSource("anggo-full-corridor") as GeoJSONSource | undefined)?.setData(buildFullCorridorGeoJson(activeItin));
    (map.getSource("anggo-leg-passed") as GeoJSONSource | undefined)?.setData(emptyCollection());
    (map.getSource("anggo-selected-legs") as GeoJSONSource | undefined)?.setData(buildSelectedLegsGeoJson(activeItin));
    (map.getSource("anggo-walk") as GeoJSONSource | undefined)?.setData(buildWalkGeoJson(activeItin, origin));
    (map.getSource("anggo-track-approach") as GeoJSONSource | undefined)?.setData(emptyCollection());
  }, [mapRef, styleLoaded, routes, origin, userAccuracyM, destination, selectedItinerary, pickupSession, nearestPickupPoint, nearestPickupDistanceM, highlightedRouteCode, zoomTier, zoomLevel]);

  // Fit bounds when itinerary or endpoints change in 2D mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded || is3DNav || pickupSession) return;
    const coords: Array<[number, number]> = [];
    if (origin) coords.push([origin.lng, origin.lat]);
    if (destination) coords.push([destination.lng, destination.lat]);
    if (selectedItinerary) {
      for (const leg of selectedItinerary.legs) {
        for (const c of leg.legGeometry) coords.push([c[0], c[1]]);
      }
      if (selectedItinerary.walkToBoard) {
        for (const c of selectedItinerary.walkToBoard.geometry) coords.push([c[0], c[1]]);
      }
    }
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (coords.length >= 2) {
      const bounds = coords.reduce((b, c) => b.extend(c), new LngLatBounds(coords[0]!, coords[0]!));
      const isDesktop = window.innerWidth >= 1024;
      const mobilePad = Math.min(480, Math.round(window.innerHeight * 0.52));
      map.fitBounds(bounds, {
        padding: isDesktop ? { top: 84, right: 64, bottom: 84, left: 450 } : { top: 92, right: 40, bottom: mobilePad, left: 40 },
        maxZoom: 15.5,
        duration: reduced ? 0 : 650,
      });
    } else if (coords.length === 1) {
      map.easeTo({ center: coords[0]!, zoom: 14.5, pitch: 0, bearing: 0, duration: reduced ? 0 : 450 });
    }
  }, [mapRef, styleLoaded, origin, destination, selectedItinerary, is3DNav, pickupSession]);

  // Toggle 2D sprites vs 3D camera pitch & Three.js instanced models
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    if (map.getLayer("anggo-vehicles-layer")) {
      map.setLayoutProperty("anggo-vehicles-layer", "visibility", is3DNav ? "none" : "visible");
    }
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!is3DNav) {
      entering3DUntilRef.current = 0;
      map.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, right: 0, bottom: 0, left: 0 }, duration: reduced ? 0 : 450 });
    } else if (cameraFollowActive) {
      const target = target3DRef.current ?? map.getCenter();
      const dur = reduced ? 0 : 550;
      const isDesktop = window.innerWidth >= 1024;
      entering3DUntilRef.current = performance.now() + dur + 50;
      map.easeTo({
        center: [target.lng, target.lat],
        pitch: 60,
        zoom: Math.max(map.getZoom(), 16.5),
        padding: isDesktop ? { top: 150, right: 40, bottom: 80, left: 450 } : { top: 140, right: 20, bottom: 180, left: 20 },
        duration: dur,
      });
    }
  }, [mapRef, styleLoaded, is3DNav, cameraFollowActive, focusVehicleId, entering3DUntilRef]);

  // Explicit one-tap "Kembali ke lokasi saya" preserving 2D/3D pitch
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded || recenterSignal === 0 || !origin) return;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.easeTo({
      center: [origin.lng, origin.lat],
      zoom: Math.max(map.getZoom(), is3DNav ? 16.8 : 15),
      pitch: is3DNav ? 60 : 0,
      duration: reduced ? 0 : 500,
    });
  }, [mapRef, styleLoaded, recenterSignal, origin, is3DNav]);

  // Explicit one-tap fit tracked vehicle + passenger inside viewport
  useEffect(() => {
    const map = mapRef.current;
    const tv = target3DRef.current;
    if (!map || !styleLoaded || fitTrackedSignal === 0 || !tv || !origin) return;
    const bounds = new LngLatBounds([origin.lng, origin.lat], [origin.lng, origin.lat]).extend([tv.lng, tv.lat]);
    const isDesktop = window.innerWidth >= 1024;
    map.fitBounds(bounds, {
      padding: isDesktop ? { top: 96, right: 80, bottom: 96, left: 460 } : { top: 96, right: 48, bottom: 260, left: 48 },
      maxZoom: 16,
      duration: 600,
    });
  }, [mapRef, styleLoaded, fitTrackedSignal, origin]);

  // Smoothly pan camera when region filter changes (outside 3D nav & active pickup)
  useEffect(() => {
    if (prevRegionRef.current === regionFilter) return;
    prevRegionRef.current = regionFilter;
    const map = mapRef.current;
    if (!map || !styleLoaded || is3DNav || pickupSession) return;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (regionFilter === "ALL") {
      map.easeTo({ center: [106.81, -6.26], zoom: 10.4, pitch: 0, bearing: 0, duration: reduced ? 0 : 600 });
      return;
    }
    const meta = getRegionMeta(regionFilter);
    if (!meta) return;
    map.easeTo({
      center: [meta.center[0], meta.center[1]],
      zoom: meta.zoom,
      pitch: 0,
      bearing: 0,
      duration: reduced ? 0 : 600,
    });
  }, [mapRef, styleLoaded, regionFilter, is3DNav, pickupSession]);
}
