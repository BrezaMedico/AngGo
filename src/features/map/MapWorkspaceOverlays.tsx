"use client";

import React from "react";
import { DEFAULT_CENTER } from "@/constants/transitConfig";
import type {
  FleetCategory,
  LatLng,
  PendingGeometryRoute,
  PickupSessionState,
  RegionsManifest,
  RouteData,
  VirtualPassengerBehavior,
} from "@/types/transit";
import { LocationIntroOverlay } from "./LocationIntroOverlay";
import { PinPickerOverlay } from "./PinPickerOverlay";
import { RouteLegendDrawer } from "./RouteLegendDrawer";
import { TestModePanel } from "./TestModePanel";

interface MapWorkspaceOverlaysProps {
  showIntro: boolean;
  gpsLoading: boolean;
  onEnableLocation: () => void;
  onChooseManual: () => void;
  pinOpen: boolean;
  pinCenter: LatLng;
  pinLabel: string | null;
  onPinCancel: () => void;
  onPinConfirm: () => void;
  legendOpen: boolean;
  routes: readonly RouteData[];
  highlightedCode: string | null;
  wibOverride: number | null;
  manifest: RegionsManifest | null;
  pendingGeometry: readonly PendingGeometryRoute[];
  regionFilter: string;
  fleetFilter: FleetCategory | "ALL";
  onChangeRegion: (slug: string) => void;
  onChangeFleet: (cat: FleetCategory | "ALL") => void;
  onSelectCorridor: (code: string | null) => void;
  onCloseLegend: () => void;
  testDrawerOpen: boolean;
  testModeEnabled: boolean;
  virtualBehavior: VirtualPassengerBehavior;
  simSpeed: number;
  session: PickupSessionState | null;
  onToggleTestMode: () => void;
  onChangeBehavior: (b: VirtualPassengerBehavior) => void;
  onChangeSpeed: (s: number) => void;
  onChangeWib: (m: number | null) => void;
  onMoveVirtual: (pos: LatLng) => void;
  onCloseTestDrawer: () => void;
}

export function MapWorkspaceOverlays(props: MapWorkspaceOverlaysProps) {
  return (
    <>
      {props.showIntro && (
        <LocationIntroOverlay
          loading={props.gpsLoading}
          onEnableLocation={props.onEnableLocation}
          onChooseManual={props.onChooseManual}
        />
      )}

      {props.pinOpen && (
        <PinPickerOverlay
          centerCoord={props.pinCenter}
          resolvedLabel={props.pinLabel}
          onCancel={props.onPinCancel}
          onConfirm={props.onPinConfirm}
        />
      )}

      {props.legendOpen && (
        <RouteLegendDrawer
          routes={props.routes}
          highlightedCode={props.highlightedCode}
          wibMinutesOverride={props.wibOverride}
          manifest={props.manifest}
          pendingGeometry={props.pendingGeometry}
          regionFilter={props.regionFilter}
          fleetFilter={props.fleetFilter}
          onChangeRegion={props.onChangeRegion}
          onChangeFleet={props.onChangeFleet}
          onSelectCorridor={props.onSelectCorridor}
          onClose={props.onCloseLegend}
        />
      )}

      {props.testDrawerOpen && (
        <TestModePanel
          enabled={props.testModeEnabled}
          behavior={props.virtualBehavior}
          speedMultiplier={props.simSpeed}
          wibMinutesOverride={props.wibOverride}
          hasActiveSession={Boolean(props.session)}
          onToggleEnabled={props.onToggleTestMode}
          onChangeBehavior={props.onChangeBehavior}
          onChangeSpeed={props.onChangeSpeed}
          onChangeWibMinutes={props.onChangeWib}
          onPlaceNearPickup={() => {
            const bp = props.session?.itinerary.legs[props.session.activeLegIndex]?.boardingPoint ?? DEFAULT_CENTER;
            props.onMoveVirtual({ lat: bp.lat + 0.00006, lng: bp.lng });
          }}
          onPlaceFarPickup={() => {
            const bp = props.session?.itinerary.legs[props.session.activeLegIndex]?.boardingPoint ?? DEFAULT_CENTER;
            props.onMoveVirtual({ lat: bp.lat - 0.0038, lng: bp.lng });
          }}
          onClose={props.onCloseTestDrawer}
        />
      )}
    </>
  );
}

