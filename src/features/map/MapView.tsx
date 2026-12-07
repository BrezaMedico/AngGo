"use client";

import React, { useRef } from "react";
import { type VehicleClickHit, useMapController } from "@/hooks/useMapController";
import { useMapLayers } from "@/hooks/useMapLayers";
import type { LatLng, MatchedItinerary, PickupSessionState, RouteData } from "@/types/transit";
import type { CorridorPair } from "@/utils/fleetSimulator";
import type { OffscreenTrackerInfo } from "@/utils/mapOffscreen";

interface MapViewProps {
  routes: readonly RouteData[];
  corridorPairs: readonly CorridorPair[];
  simClockRef: React.MutableRefObject<number>;
  simSpeedMultiplier: number;
  wibMinutesOverride: number | null;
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
  focusVehicleId?: string | null;
  pinPickerMode: boolean;
  recenterSignal: number;
  fitTrackedSignal: number;
  onUserPanMap: () => void;
  onMapClickCoord?: (pos: LatLng) => void;
  onMapCenterMove?: (pos: LatLng) => void;
  onZoomChange?: (zoom: number) => void;
  onVehicleClick?: (hit: VehicleClickHit) => void;
  onOffscreenChange?: (info: OffscreenTrackerInfo | null) => void;
  onOfflineTiles?: (offline: boolean) => void;
}

export function MapView(props: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { mapRef, styleLoaded, mapError, entering3DUntilRef } = useMapController({
    containerRef,
    routes: props.routes,
    corridorPairs: props.corridorPairs,
    simClockRef: props.simClockRef,
    simSpeedMultiplier: props.simSpeedMultiplier,
    wibMinutesOverride: props.wibMinutesOverride,
    origin: props.origin,
    destination: props.destination,
    selectedItinerary: props.selectedItinerary,
    pickupSession: props.pickupSession,
    is3DNav: props.is3DNav,
    cameraFollowActive: props.cameraFollowActive,
    focusVehicleId: props.focusVehicleId ?? null,
    pinPickerMode: props.pinPickerMode,
    onUserPanMap: props.onUserPanMap,
    onMapClickCoord: props.onMapClickCoord,
    onMapCenterMove: props.onMapCenterMove,
    onZoomChange: props.onZoomChange,
    onVehicleClick: props.onVehicleClick,
    onOffscreenChange: props.onOffscreenChange,
    onOfflineTiles: props.onOfflineTiles,
  });

  useMapLayers({
    mapRef,
    styleLoaded,
    routes: props.routes,
    origin: props.origin,
    userAccuracyM: props.userAccuracyM,
    destination: props.destination,
    selectedItinerary: props.selectedItinerary,
    pickupSession: props.pickupSession,
    nearestPickupPoint: props.nearestPickupPoint,
    nearestPickupDistanceM: props.nearestPickupDistanceM,
    highlightedRouteCode: props.highlightedRouteCode,
    zoomLevel: props.zoomLevel,
    regionFilter: props.regionFilter,
    is3DNav: props.is3DNav,
    cameraFollowActive: props.cameraFollowActive,
    focusVehicleId: props.focusVehicleId ?? null,
    entering3DUntilRef,
    recenterSignal: props.recenterSignal,
    fitTrackedSignal: props.fitTrackedSignal,
  });

  return (
    <div className="relative h-full w-full bg-surface">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Peta navigasi angkot Jabodetabek"
      />
      {mapError && (
        <div
          role="alert"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-surface p-6 text-center"
        >
          <p className="max-w-sm text-h3 font-bold text-ink">Peta 3D tidak dapat dimuat</p>
          <p className="mt-2 max-w-sm text-sm font-medium text-primary">{mapError}</p>
        </div>
      )}
    </div>
  );
}
