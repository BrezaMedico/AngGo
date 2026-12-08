import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import { MAP_COLORS, PALETTE } from "@/constants/palette";
import type { LatLng, MatchedItinerary, RouteData } from "@/types/transit";
import { buildFullCorridorGeoJson, buildNetworkGeoJson, buildSelectedLegsGeoJson, buildWalkGeoJson, emptyCollection } from "./mapGeoJson";
import { buildStopsGeoJson } from "./mapFeatureGeoJson";

export interface InitialMapData {
  routes: readonly RouteData[];
  origin: LatLng | null;
  destination: LatLng | null;
  selectedItinerary: MatchedItinerary | null;
}

export function registerMapSourcesAndLayers(
  map: MapLibreMap,
  initial: InitialMapData,
  isOfflineFallback: boolean,
  custom3DLayer?: CustomLayerInterface
): void {
  map.addSource("anggo-network", { type: "geojson", data: buildNetworkGeoJson(initial.routes, map.getZoom()) });
  map.addSource("anggo-full-corridor", { type: "geojson", data: buildFullCorridorGeoJson(initial.selectedItinerary) });
  map.addSource("anggo-leg-passed", { type: "geojson", data: emptyCollection() });
  map.addSource("anggo-selected-legs", { type: "geojson", data: buildSelectedLegsGeoJson(initial.selectedItinerary) });
  map.addSource("anggo-pickup-arc", { type: "geojson", data: emptyCollection() });
  map.addSource("anggo-walk", { type: "geojson", data: buildWalkGeoJson(initial.selectedItinerary) });
  map.addSource("anggo-track-approach", { type: "geojson", data: emptyCollection() });
  map.addSource("anggo-user-accuracy", { type: "geojson", data: emptyCollection() });
  map.addSource("anggo-stops", { type: "geojson", data: buildStopsGeoJson(initial.origin, initial.destination, initial.selectedItinerary) });
  map.addSource("anggo-tracked-halo", { type: "geojson", data: emptyCollection() });
  map.addSource("anggo-vehicles", { type: "geojson", data: emptyCollection() });

  const lineLayout = { "line-join": "round", "line-cap": "round" } as const;

  map.addLayer({
    id: "anggo-network-line",
    type: "line",
    source: "anggo-network",
    layout: lineLayout,
    paint: {
      "line-color": ["coalesce", ["get", "color"], MAP_COLORS.networkLine],
      "line-opacity": ["case", ["==", ["get", "isDimmed"], 1], 0.14, ["==", ["get", "isHighlighted"], 1], 0.95, 0.56],
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 13, 3.0, 16, 5.2],
    },
  });

  map.addLayer({
    id: "anggo-full-corridor-line",
    type: "line",
    source: "anggo-full-corridor",
    layout: lineLayout,
    paint: {
      "line-color": ["coalesce", ["get", "color"], MAP_COLORS.corridorLine],
      "line-opacity": 0.42,
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.0, 14, 4.0, 17, 6.0],
    },
  });

  map.addLayer({
    id: "anggo-leg-passed-casing",
    type: "line",
    source: "anggo-leg-passed",
    layout: lineLayout,
    paint: {
      "line-color": PALETTE.primary,
      "line-opacity": 0.25,
      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 5.5, 15, 8.5, 17, 11.0],
    },
  });

  map.addLayer({
    id: "anggo-leg-passed-line",
    type: "line",
    source: "anggo-leg-passed",
    layout: lineLayout,
    paint: {
      "line-color": ["coalesce", ["get", "color"], MAP_COLORS.routePassed],
      "line-opacity": 0.85,
      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3.8, 15, 6.0, 17, 8.0],
    },
  });

  map.addLayer({
    id: "anggo-leg-casing",
    type: "line",
    source: "anggo-selected-legs",
    layout: lineLayout,
    paint: {
      "line-color": PALETTE.ink,
      "line-opacity": 0.35,
      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 6.5, 15, 10.5, 17, 13.0],
    },
  });

  map.addLayer({
    id: "anggo-leg-line",
    type: "line",
    source: "anggo-selected-legs",
    layout: lineLayout,
    paint: {
      "line-color": ["coalesce", ["get", "color"], MAP_COLORS.routeRemaining],
      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 4.2, 15, 7.0, 17, 9.2],
    },
  });

  map.addLayer({
    id: "anggo-pickup-arc-line",
    type: "line",
    source: "anggo-pickup-arc",
    layout: lineLayout,
    paint: { "line-color": PALETTE.primary, "line-width": 3.5, "line-dasharray": [2, 2] },
  });

  map.addLayer({
    id: "anggo-walk-line",
    type: "line",
    source: "anggo-walk",
    layout: lineLayout,
    paint: { "line-color": PALETTE.ink, "line-width": 3.5, "line-dasharray": [1.5, 2] },
  });

  map.addLayer({
    id: "anggo-track-approach-casing",
    type: "line",
    source: "anggo-track-approach",
    layout: lineLayout,
    paint: {
      "line-color": PALETTE.ink,
      "line-opacity": 0.4,
      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 7.5, 16, 11.0],
    },
  });

  map.addLayer({
    id: "anggo-track-approach-line",
    type: "line",
    source: "anggo-track-approach",
    layout: lineLayout,
    paint: {
      "line-color": ["coalesce", ["get", "color"], MAP_COLORS.routePickup],
      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 4.8, 16, 7.5],
    },
  });

  map.addLayer({
    id: "anggo-user-accuracy-fill",
    type: "fill",
    source: "anggo-user-accuracy",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": PALETTE.accent, "fill-opacity": 0.25 },
  });

  map.addLayer({
    id: "anggo-user-accuracy-outline",
    type: "line",
    source: "anggo-user-accuracy",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "line-color": PALETTE.primary, "line-width": 1.5, "line-opacity": 0.7 },
  });

  map.addLayer({
    id: "anggo-user-dot",
    type: "circle",
    source: "anggo-user-accuracy",
    filter: ["==", ["geometry-type"], "Point"],
    paint: { "circle-radius": 7, "circle-color": PALETTE.primary, "circle-stroke-color": PALETTE.surface, "circle-stroke-width": 3 },
  });

  map.addLayer({
    id: "anggo-stops-circle",
    type: "circle",
    source: "anggo-stops",
    paint: {
      "circle-radius": ["match", ["get", "kind"], "transfer", 9, "boarding", 8.5, 7],
      "circle-color": ["match", ["get", "kind"], "origin", PALETTE.primary, "destination", PALETTE.ink, "transfer", PALETTE.surface, PALETTE.accent],
      "circle-stroke-color": ["match", ["get", "kind"], "transfer", PALETTE.ink, PALETTE.surface],
      "circle-stroke-width": 2.5,
    },
  });

  map.addLayer({
    id: "anggo-tracked-pulse",
    type: "circle",
    source: "anggo-tracked-halo",
    paint: { "circle-radius": 22, "circle-color": PALETTE.accent, "circle-opacity": 0.35, "circle-stroke-color": PALETTE.ink, "circle-stroke-width": 2.5 },
  });

  if (!isOfflineFallback) {
    map.addLayer({
      id: "anggo-stops-label",
      type: "symbol",
      source: "anggo-stops",
      layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.4], "text-anchor": "top", "text-allow-overlap": false, "text-padding": 4 },
      paint: { "text-color": MAP_COLORS.textMain, "text-halo-color": PALETTE.surface, "text-halo-width": 2 },
    });
  }

  map.addLayer({
    id: "anggo-vehicles-layer",
    type: "symbol",
    source: "anggo-vehicles",
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.24, 12, 0.30, 14, 0.42, 16, 0.56, 18, 0.72],
      "icon-rotate": ["get", "heading"],
      "icon-rotation-alignment": "map",
      "icon-pitch-alignment": "viewport",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      ...(isOfflineFallback ? {} : { "text-field": ["get", "routeCode"], "text-font": ["Noto Sans Bold"], "text-size": 10.5, "text-offset": [0, 1.9], "text-anchor": "top", "text-optional": true, "text-allow-overlap": false }),
    },
    paint: {
      "icon-opacity": ["coalesce", ["get", "opacity"], 1],
      "text-opacity": ["coalesce", ["get", "opacity"], 1],
      "text-color": MAP_COLORS.textMain,
      "text-halo-color": PALETTE.surface,
      "text-halo-width": 2,
    },
  });

  if (custom3DLayer) {
    map.addLayer(custom3DLayer);
  }
}
