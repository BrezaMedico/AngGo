"use client";

import React from "react";
import type {
  FleetCategory,
  LatLng,
  PendingGeometryRoute,
  RegionsManifest,
  RouteData,
} from "@/types/transit";
import { LocationIntroOverlay } from "./LocationIntroOverlay";
import { PinPickerOverlay } from "./PinPickerOverlay";
import { RouteLegendDrawer } from "./RouteLegendDrawer";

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
  manifest: RegionsManifest | null;
  pendingGeometry: readonly PendingGeometryRoute[];
  regionFilter: string;
  fleetFilter: FleetCategory | "ALL";
  onChangeRegion: (slug: string) => void;
  onChangeFleet: (cat: FleetCategory | "ALL") => void;
  onSelectCorridor: (code: string | null) => void;
  onCloseLegend: () => void;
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
          wibMinutesOverride={null}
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
    </>
  );
}

