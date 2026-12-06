"use client";

import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import React, { useEffect, useRef, useState } from "react";
import { createAngkotSprites } from "@/lib/angkot-icon";
import { haversineLatLng, interpolateBearing } from "@/lib/geo";
import { loadAngGoMapStyle } from "@/lib/map-style";
import type {
  LatLng,
  MatchedItinerary,
  RouteData,
  VehicleSnapshot,
} from "@/lib/types";
import { VehicleInterpolator } from "@/lib/vehicle-interpolator";

interface AngGoMapProps {
  routes: readonly RouteData[];
  vehicles: readonly VehicleSnapshot[];
  origin: LatLng | null;
  destination: LatLng | null;
  selectedItinerary: MatchedItinerary | null;
  is3DNav: boolean;
  cameraFollowActive: boolean;
  onUserPanMap: () => void;
  focusVehicleId?: string | null;
  onOfflineTiles?: (offline: boolean) => void;
}

type FeatureCollection = GeoJSON.FeatureCollection<GeoJSON.Geometry>;

function emptyCollection(): FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

function buildNetworkGeoJson(routes: readonly RouteData[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: routes.map((r) => ({
      type: "Feature",
      properties: { code: r.code, routeId: r.id },
      geometry: {
        type: "LineString",
        coordinates: r.polyline.map(([lng, lat]) => [lng, lat]),
      },
    })),
  };
}

function buildFullCorridorGeoJson(
  itinerary: MatchedItinerary | null
): FeatureCollection {
  if (!itinerary) return emptyCollection();
  return {
    type: "FeatureCollection",
    features: itinerary.legs.map((leg, idx) => ({
      type: "Feature",
      properties: { legIndex: idx, routeCode: leg.routeCode },
      geometry: {
        type: "LineString",
        coordinates: leg.fullRouteGeometry.map(([lng, lat]) => [lng, lat]),
      },
    })),
  };
}

function buildSelectedLegsGeoJson(
  itinerary: MatchedItinerary | null
): FeatureCollection {
  if (!itinerary) return emptyCollection();
  return {
    type: "FeatureCollection",
    features: itinerary.legs.map((leg, idx) => ({
      type: "Feature",
      properties: {
        legIndex: idx,
        routeCode: leg.routeCode,
      },
      geometry: {
        type: "LineString",
        coordinates: leg.legGeometry.map(([lng, lat]) => [lng, lat]),
      },
    })),
  };
}

function buildWalkGeoJson(itinerary: MatchedItinerary | null): FeatureCollection {
  if (!itinerary || !itinerary.needsWalkingToBoard || !itinerary.walkToBoard) {
    return emptyCollection();
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {
          isFallback: itinerary.walkToBoard.isFallback,
        },
        geometry: {
          type: "LineString",
          coordinates: itinerary.walkToBoard.geometry.map(([lng, lat]) => [
            lng,
            lat,
          ]),
        },
      },
    ],
  };
}

function buildStopsGeoJson(
  origin: LatLng | null,
  destination: LatLng | null,
  itinerary: MatchedItinerary | null
): FeatureCollection {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  const leg1 = itinerary?.legs[0];
  const mergedOriginWithBoard =
    origin && leg1 && haversineLatLng(origin, leg1.boardingPoint) < 50;

  if (origin) {
    features.push({
      type: "Feature",
      properties: {
        kind: "origin",
        label: mergedOriginWithBoard
          ? `Asal · Naik ${leg1.routeCode}`
          : (origin.label ?? "Asal"),
      },
      geometry: { type: "Point", coordinates: [origin.lng, origin.lat] },
    });
  }
  if (destination) {
    features.push({
      type: "Feature",
      properties: { kind: "destination", label: destination.label ?? "Tujuan" },
      geometry: {
        type: "Point",
        coordinates: [destination.lng, destination.lat],
      },
    });
  }
  if (leg1 && !mergedOriginWithBoard) {
    features.push({
      type: "Feature",
      properties: { kind: "boarding", label: `Naik ${leg1.routeCode}` },
      geometry: {
        type: "Point",
        coordinates: [leg1.boardingPoint.lng, leg1.boardingPoint.lat],
      },
    });
  }
  if (itinerary?.transfer) {
    features.push({
      type: "Feature",
      properties: {
        kind: "transfer",
        label: `Transit: ${itinerary.transfer.name}`,
      },
      geometry: {
        type: "Point",
        coordinates: [itinerary.transfer.lng, itinerary.transfer.lat],
      },
    });
  }

  return { type: "FeatureCollection", features };
}

function buildVehiclesGeoJson(
  list: readonly VehicleSnapshot[],
  focusVehicleId: string | null | undefined
): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: list.map((v) => ({
      type: "Feature",
      properties: {
        id: v.id,
        routeCode: v.routeCode,
        plateNumber: v.plateNumber,
        heading: v.heading,
        icon: v.id === focusVehicleId ? "anggo-angkot-active" : "anggo-angkot",
      },
      geometry: {
        type: "Point",
        coordinates: [v.lng, v.lat],
      },
    })),
  };
}

export function AngGoMap({
  routes,
  vehicles,
  origin,
  destination,
  selectedItinerary,
  is3DNav,
  cameraFollowActive,
  onUserPanMap,
  focusVehicleId,
  onOfflineTiles,
}: AngGoMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const styleLoadedRef = useRef(false);
  const interpolatorRef = useRef(new VehicleInterpolator(2900));
  const entering3DUntilRef = useRef(0);
  const [mapError, setMapError] = useState<string | null>(null);

  const propsRef = useRef({
    routes,
    origin,
    destination,
    selectedItinerary,
    is3DNav,
    cameraFollowActive,
    focusVehicleId,
    onUserPanMap,
  });

  useEffect(() => {
    propsRef.current = {
      routes,
      origin,
      destination,
      selectedItinerary,
      is3DNav,
      cameraFollowActive,
      focusVehicleId,
      onUserPanMap,
    };
  }, [
    routes,
    origin,
    destination,
    selectedItinerary,
    is3DNav,
    cameraFollowActive,
    focusVehicleId,
    onUserPanMap,
  ]);

  // Initialize MapLibre instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;

    const resizeObserver = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    resizeObserver.observe(container);

    async function init() {
      setWorkerUrl("/maplibre-gl-worker.mjs");
      const { style, isOfflineFallback } = await loadAngGoMapStyle();
      if (cancelled || !container) return;

      onOfflineTiles?.(isOfflineFallback);

      let map: MapLibreMap;
      try {
        map = new MapLibreMap({
          container,
          style,
          center: [106.8111, -6.218],
          zoom: 12.2,
          pitch: 0,
          bearing: 0,
          attributionControl: false,
        });
      } catch {
        setMapError(
          "Perangkat atau browser Anda belum mendukung akselerasi WebGL untuk peta."
        );
        return;
      }

      mapRef.current = map;
      map.addControl(
        new AttributionControl({ compact: true }),
        "bottom-right"
      );

      map.on("dragstart", (ev) => {
        if (ev.originalEvent) {
          propsRef.current.onUserPanMap();
        }
      });

      map.on("rotatestart", (ev) => {
        if (ev.originalEvent) {
          propsRef.current.onUserPanMap();
        }
      });

      map.on("error", (ev) => {
        const msg = ev?.error?.message ?? "";
        if (!msg || /abort|cancel/i.test(msg)) return;
        if (/style|tile|network|failed to fetch/i.test(msg)) {
          onOfflineTiles?.(true);
        }
      });

      map.on("load", async () => {
        if (cancelled) return;
        try {
          const sprites = await createAngkotSprites();
          if (!map.hasImage("anggo-angkot")) {
            map.addImage("anggo-angkot", sprites.normal);
          }
          if (!map.hasImage("anggo-angkot-active")) {
            map.addImage("anggo-angkot-active", sprites.active);
          }
        } catch {
          // Non-fatal if image sprite fails; text symbols still render
        }

        const p = propsRef.current;
        map.addSource("anggo-network", {
          type: "geojson",
          data: buildNetworkGeoJson(p.routes),
        });
        map.addSource("anggo-full-corridor", {
          type: "geojson",
          data: buildFullCorridorGeoJson(p.selectedItinerary),
        });
        map.addSource("anggo-selected-legs", {
          type: "geojson",
          data: buildSelectedLegsGeoJson(p.selectedItinerary),
        });
        map.addSource("anggo-walk", {
          type: "geojson",
          data: buildWalkGeoJson(p.selectedItinerary),
        });
        map.addSource("anggo-stops", {
          type: "geojson",
          data: buildStopsGeoJson(
            p.origin,
            p.destination,
            p.selectedItinerary
          ),
        });
        map.addSource("anggo-vehicles", {
          type: "geojson",
          data: emptyCollection(),
        });

        // Subtle Jabodetabek network corridors
        map.addLayer({
          id: "anggo-network-line",
          type: "line",
          source: "anggo-network",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#9E7676",
            "line-opacity": 0.28,
            "line-width": 2.5,
          },
        });

        // Full corridor of selected route(s) so approaching vehicles sit on visible path
        map.addLayer({
          id: "anggo-full-corridor-line",
          type: "line",
          source: "anggo-full-corridor",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#9E7676",
            "line-opacity": 0.52,
            "line-width": 3.5,
          },
        });

        // Selected itinerary casing + fill
        map.addLayer({
          id: "anggo-leg-casing",
          type: "line",
          source: "anggo-selected-legs",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#FFF8EA",
            "line-width": 8.5,
          },
        });

        map.addLayer({
          id: "anggo-leg-line",
          type: "line",
          source: "anggo-selected-legs",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": [
              "match",
              ["get", "legIndex"],
              0,
              "#815B5B",
              1,
              "#594545",
              "#815B5B",
            ],
            "line-width": 5,
          },
        });

        // Dashed pedestrian route
        map.addLayer({
          id: "anggo-walk-line",
          type: "line",
          source: "anggo-walk",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#9E7676",
            "line-width": 4,
            "line-dasharray": [2, 2],
          },
        });

        // Stop & transfer markers
        map.addLayer({
          id: "anggo-stops-circle",
          type: "circle",
          source: "anggo-stops",
          paint: {
            "circle-radius": [
              "match",
              ["get", "kind"],
              "transfer",
              9,
              "boarding",
              8,
              7,
            ],
            "circle-color": [
              "match",
              ["get", "kind"],
              "origin",
              "#815B5B",
              "destination",
              "#594545",
              "transfer",
              "#FFF8EA",
              "#815B5B",
            ],
            "circle-stroke-color": [
              "match",
              ["get", "kind"],
              "transfer",
              "#594545",
              "#FFF8EA",
            ],
            "circle-stroke-width": 3,
          },
        });

        if (!isOfflineFallback) {
          map.addLayer({
            id: "anggo-stops-label",
            type: "symbol",
            source: "anggo-stops",
            layout: {
              "text-field": ["get", "label"],
              "text-font": ["Noto Sans Bold"],
              "text-size": 11,
              "text-offset": [0, 1.4],
              "text-anchor": "top",
              "text-allow-overlap": false,
              "text-padding": 4,
            },
            paint: {
              "text-color": "#594545",
              "text-halo-color": "#FFF8EA",
              "text-halo-width": 2,
            },
          });
        }

        // Smoothly interpolated angkot sprites
        map.addLayer({
          id: "anggo-vehicles-layer",
          type: "symbol",
          source: "anggo-vehicles",
          layout: {
            "icon-image": ["get", "icon"],
            "icon-size": 0.76,
            "icon-rotate": ["get", "heading"],
            "icon-rotation-alignment": "map",
            "icon-pitch-alignment": "viewport",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            ...(isOfflineFallback
              ? {}
              : {
                  "text-field": ["get", "routeCode"],
                  "text-font": ["Noto Sans Bold"],
                  "text-size": 10.5,
                  "text-offset": [0, 1.9],
                  "text-anchor": "top",
                  "text-optional": true,
                  "text-allow-overlap": false,
                }),
          },
          paint: {
            "text-color": "#594545",
            "text-halo-color": "#FFF8EA",
            "text-halo-width": 2,
          },
        });

        styleLoadedRef.current = true;

        // 60fps vehicle interpolation loop + 3D third-person chase camera
        const tick = () => {
          if (cancelled) return;
          const now = performance.now();
          const interpolated = interpolatorRef.current.getInterpolated(now);
          const vSrc = map.getSource("anggo-vehicles") as
            | GeoJSONSource
            | undefined;
          const currentProps = propsRef.current;

          if (vSrc) {
            const activeRouteIds = currentProps.selectedItinerary
              ? new Set(
                  currentProps.selectedItinerary.legs.map((l) => l.routeId)
                )
              : null;
            const visibleVehicles = activeRouteIds
              ? interpolated.filter((v) => activeRouteIds.has(v.routeId))
              : interpolated;
            vSrc.setData(
              buildVehiclesGeoJson(visibleVehicles, currentProps.focusVehicleId)
            );
          }

          if (
            currentProps.is3DNav &&
            currentProps.cameraFollowActive &&
            now >= entering3DUntilRef.current
          ) {
            const targetVeh =
              interpolated.find((v) => v.id === currentProps.focusVehicleId) ??
              interpolated[0];
            if (targetVeh) {
              const curCenter = map.getCenter();
              const curBearing = map.getBearing();
              const nextLng = curCenter.lng + (targetVeh.lng - curCenter.lng) * 0.16;
              const nextLat = curCenter.lat + (targetVeh.lat - curCenter.lat) * 0.16;
              const nextBearing = interpolateBearing(
                curBearing,
                targetVeh.heading,
                0.14
              );
              const isDesktop = window.innerWidth >= 1024;
              map.jumpTo({
                center: [nextLng, nextLat],
                bearing: nextBearing,
                pitch: 60,
                padding: isDesktop
                  ? { top: 150, right: 40, bottom: 80, left: 450 }
                  : { top: 140, right: 20, bottom: 180, left: 20 },
              });
            }
          }

          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      });
    }

    init();

    return () => {
      cancelled = true;
      resizeObserver.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      styleLoadedRef.current = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [onOfflineTiles]);

  // Feed new polled vehicle snapshots into the 60fps interpolator
  useEffect(() => {
    interpolatorRef.current.ingestSnapshots(vehicles, performance.now());
  }, [vehicles]);

  // Sync static & route layers whenever selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    (map.getSource("anggo-network") as GeoJSONSource | undefined)?.setData(
      buildNetworkGeoJson(routes)
    );
    (
      map.getSource("anggo-full-corridor") as GeoJSONSource | undefined
    )?.setData(buildFullCorridorGeoJson(selectedItinerary));
    (
      map.getSource("anggo-selected-legs") as GeoJSONSource | undefined
    )?.setData(buildSelectedLegsGeoJson(selectedItinerary));
    (map.getSource("anggo-walk") as GeoJSONSource | undefined)?.setData(
      buildWalkGeoJson(selectedItinerary)
    );
    (map.getSource("anggo-stops") as GeoJSONSource | undefined)?.setData(
      buildStopsGeoJson(origin, destination, selectedItinerary)
    );

    if (map.getLayer("anggo-network-line")) {
      map.setPaintProperty(
        "anggo-network-line",
        "line-opacity",
        selectedItinerary ? 0.14 : 0.34
      );
    }
  }, [routes, origin, destination, selectedItinerary]);

  // Fit bounds when a new itinerary or endpoint pair is picked (when not locked in 3D chase)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current || is3DNav) return;

    const coords: Array<[number, number]> = [];
    if (origin) coords.push([origin.lng, origin.lat]);
    if (destination) coords.push([destination.lng, destination.lat]);
    if (selectedItinerary) {
      for (const leg of selectedItinerary.legs) {
        for (const c of leg.legGeometry) {
          coords.push([c[0], c[1]]);
        }
      }
      if (selectedItinerary.walkToBoard) {
        for (const c of selectedItinerary.walkToBoard.geometry) {
          coords.push([c[0], c[1]]);
        }
      }
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (coords.length >= 2) {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new LngLatBounds(coords[0]!, coords[0]!)
      );
      const isDesktop = window.innerWidth >= 1024;
      const mobileBottomPad = Math.min(480, Math.round(window.innerHeight * 0.56));
      map.fitBounds(bounds, {
        padding: isDesktop
          ? { top: 84, right: 64, bottom: 84, left: 460 }
          : { top: 92, right: 40, bottom: mobileBottomPad, left: 40 },
        maxZoom: 15.5,
        duration: prefersReducedMotion ? 0 : 650,
      });
    } else if (coords.length === 1) {
      map.easeTo({
        center: coords[0]!,
        zoom: 14.5,
        pitch: 0,
        bearing: 0,
        duration: prefersReducedMotion ? 0 : 450,
      });
    }
  }, [origin, destination, selectedItinerary, is3DNav]);

  // Toggle between 3D third-person pitch and flat overview
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!is3DNav) {
      entering3DUntilRef.current = 0;
      map.easeTo({
        pitch: 0,
        bearing: 0,
        padding: { top: 0, right: 0, bottom: 0, left: 0 },
        duration: prefersReducedMotion ? 0 : 450,
      });
    } else if (cameraFollowActive) {
      const interpolated = interpolatorRef.current.getInterpolated(
        performance.now()
      );
      const targetVeh =
        interpolated.find((v) => v.id === propsRef.current.focusVehicleId) ??
        interpolated[0];
      const dur = prefersReducedMotion ? 0 : 550;
      const isDesktop = window.innerWidth >= 1024;
      entering3DUntilRef.current = performance.now() + dur + 50;
      map.easeTo({
        ...(targetVeh
          ? { center: [targetVeh.lng, targetVeh.lat], bearing: targetVeh.heading }
          : {}),
        pitch: 60,
        zoom: 17.2,
        padding: isDesktop
          ? { top: 150, right: 40, bottom: 80, left: 450 }
          : { top: 140, right: 20, bottom: 180, left: 20 },
        duration: dur,
      });
    }
  }, [is3DNav, cameraFollowActive]);

  return (
    <div className="relative h-full w-full bg-cream">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Peta navigasi angkot Jabodetabek"
      />
      {mapError && (
        <div
          role="alert"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-cream p-6 text-center"
        >
          <p className="max-w-sm text-base font-bold text-espresso">
            Peta 3D tidak dapat dimuat
          </p>
          <p className="mt-2 max-w-sm text-sm text-terracotta">{mapError}</p>
        </div>
      )}
    </div>
  );
}
