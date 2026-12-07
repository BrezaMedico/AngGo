"use client";

import { Crosshair, Footprints, X } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ToastItem, ToastRegion } from "@/components/ui/ToastRegion";
import { getRegionMeta } from "@/constants/regions";
import { DEFAULT_CENTER, PLANNER_CONFIG } from "@/constants/transitConfig";
import { PickupSessionPanel } from "@/features/route";
import { useAngkotLive } from "@/hooks/useAngkotLive";
import { useGeolocation } from "@/hooks/useGeolocation";
import type { VehicleClickHit } from "@/hooks/useMapController";
import { useMapPinPicker } from "@/hooks/useMapPinPicker";
import { useNextRoute } from "@/hooks/useNextRoute";
import { usePickupSession } from "@/hooks/usePickupSession";
import { angkotService } from "@/services/angkotService";
import type { FleetCategory, LatLng, PickupNotification } from "@/types/transit";
import { isInsideJabodetabek } from "@/utils/bezierArc";
import { formatDistanceMeters } from "@/utils/formatters";
import type { OffscreenTrackerInfo } from "@/utils/mapOffscreen";
import { findNearestBoardingSuggestion } from "@/utils/routeMatcher";
import { LastUpdatedBadge } from "./LastUpdatedBadge";
import { MapPanelSheet, type SheetSnap } from "./MapPanelSheet";
import { MapSearchForm } from "./MapSearchForm";
import { MapTopBar } from "./MapTopBar";
import { MapWorkspaceOverlays } from "./MapWorkspaceOverlays";
import { NearbyAngkotList } from "./NearbyAngkotList";
import { OffscreenTrackerPill } from "./OffscreenTrackerPill";

const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-surface">
      <p className="text-sm font-bold text-primary">Memuat peta Jabodetabek...</p>
    </div>
  ),
});

export function MapWorkspace() {
  const [showIntro, setShowIntro] = useState(true);
  const [snap, setSnap] = useState<SheetSnap>("half");
  const [is3DNav, setIs3DNav] = useState(false);
  const [cameraFollowActive, setCameraFollowActive] = useState(true);
  const [offlineTiles, setOfflineTiles] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [testDrawerOpen, setTestDrawerOpen] = useState(false);
  const [highlightedCode, setHighlightedCode] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>("ALL");
  const [fleetFilter, setFleetFilter] = useState<FleetCategory | "ALL">("ALL");
  const [zoomLevel, setZoomLevel] = useState(12.6);
  const [simSpeed, setSimSpeed] = useState(1);
  const [wibOverride, setWibOverride] = useState<number | null>(null);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [fitTrackedSignal, setFitTrackedSignal] = useState(0);
  const [offscreenInfo, setOffscreenInfo] = useState<OffscreenTrackerInfo | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const simClockRef = useRef<number>(0);
  useEffect(() => {
    if (simClockRef.current === 0) simClockRef.current = Math.floor(Date.now() / 1000);
  }, []);
  const pinPicker = useMapPinPicker();
  const live = useAngkotLive(simClockRef, wibOverride, regionFilter, fleetFilter);
  const gps = useGeolocation(!showIntro || is3DNav);
  const handleChangeRegion = useCallback((slug: string) => { setRegionFilter(slug); setHighlightedCode(null); }, []);
  const nav = useNextRoute(live.routes, live.vehicles, gps.userGpsPos, is3DNav);

  const pushToast = useCallback((n: PickupNotification) => {
    setToasts((p) => [
      ...p.slice(-2),
      { id: n.id, tone: n.kind === "missed" ? "info" : "transit", title: n.title, message: n.message, durationMs: 6500 },
    ]);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((p) => p.filter((t) => t.id !== id)), []);

  const pickup = usePickupSession({
    routes: live.routes, corridorPairs: live.corridorPairs, simClockRef, simSpeedMultiplier: simSpeed,
    wibMinutesOverride: wibOverride, passengerOrigin: nav.origin ?? gps.userGpsPos,
    destination: nav.destination, gpsSample: gps.liveSample, onNotify: pushToast,
  });

  const displayOrigin = pickup.effectivePassengerPos ?? nav.origin ?? gps.userGpsPos;
  const nearestCorridor = useMemo(() => (displayOrigin ? findNearestBoardingSuggestion(displayOrigin, live.routes) : null), [displayOrigin, live.routes]);

  const handleSelectCorridor = useCallback((code: string | null) => {
    setHighlightedCode(code);
    if (code && !pickup.session) nav.clearSelection();
  }, [pickup.session, nav]);

  const handleVehicleClick = useCallback((hit: VehicleClickHit) => {
    const matched = live.routes.find((r) => r.id === hit.routeId) ?? live.routes.find((r) => r.code === hit.routeCode);
    const key = matched ? `${matched.regionSlug ?? "dki"}::${matched.code}` : hit.routeCode;
    const nextKey = highlightedCode === key ? null : key;
    handleSelectCorridor(nextKey);
  }, [live.routes, highlightedCode, handleSelectCorridor]);

  const runRouteSearch = useCallback((orig: LatLng, dest: LatLng) => {
    setHighlightedCode(null);
    return nav.runMatch(orig, dest);
  }, [nav]);

  const handleMapClick = useCallback((coord: LatLng) => {
    if (testDrawerOpen && pickup.testModeEnabled) {
      pickup.moveVirtualPassenger(coord);
      return;
    }
    if (!isInsideJabodetabek(coord.lat, coord.lng)) return;
    const orig = displayOrigin ?? { ...DEFAULT_CENTER };
    if (!nav.origin) { nav.setOrigin(orig); nav.setOriginText(orig.label ?? "Pusat Jakarta"); }
    nav.setDestination(coord);
    nav.setDestText(`Titik Peta (${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)})`);
    void angkotService.reverseGeocode(coord.lat, coord.lng).then((lbl) => { if (lbl) nav.setDestText(lbl); });
    void runRouteSearch(orig, coord);
  }, [testDrawerOpen, pickup, displayOrigin, nav, runRouteSearch]);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-surface">
      <MapView
        routes={live.routes} corridorPairs={live.corridorPairs} simClockRef={simClockRef} simSpeedMultiplier={simSpeed}
        wibMinutesOverride={wibOverride} origin={displayOrigin} userAccuracyM={gps.accuracyM} destination={nav.destination}
        selectedItinerary={nav.liveSelectedItinerary} pickupSession={pickup.session}
        nearestPickupPoint={nearestCorridor ? { lat: nearestCorridor.lat, lng: nearestCorridor.lng } : null}
        nearestPickupDistanceM={nearestCorridor?.distanceM ?? 0} highlightedRouteCode={highlightedCode}
        zoomLevel={zoomLevel} regionFilter={regionFilter} is3DNav={is3DNav} cameraFollowActive={cameraFollowActive}
        focusVehicleId={pickup.session?.trackedVehicleId ?? nav.focusVehicleId} pinPickerMode={pinPicker.open}
        recenterSignal={recenterSignal} fitTrackedSignal={fitTrackedSignal}
        onUserPanMap={() => setCameraFollowActive(false)} onMapClickCoord={handleMapClick}
        onMapCenterMove={pinPicker.handleCenterMove} onZoomChange={setZoomLevel}
        onVehicleClick={handleVehicleClick} onOffscreenChange={setOffscreenInfo} onOfflineTiles={setOfflineTiles}
      />

      <MapTopBar
        lastUpdatedAt={live.lastUpdatedAt} connectionLost={live.connectionLost} offlineTiles={offlineTiles}
        is3DNav={is3DNav} cameraFollowActive={cameraFollowActive} testModeEnabled={pickup.testModeEnabled}
        activeRegionLabel={regionFilter === "ALL" ? null : (getRegionMeta(regionFilter)?.shortLabel ?? null)}
        corridorCount={live.corridorPairs.length}
        onFollow3D={() => setCameraFollowActive(true)}
        onToggle3D={() => setIs3DNav((prev) => { const next = !prev; setCameraFollowActive(next); return next; })}
        onOpenLegend={() => setLegendOpen(true)} onToggleTestDrawer={() => setTestDrawerOpen((o) => !o)}
      />

      {highlightedCode && !pickup.session && !legendOpen && (
        <button
          type="button"
          onClick={() => setHighlightedCode(null)}
          aria-label="Sembunyikan jalur angkot yang dipilih"
          className="fixed top-16 right-4 z-30 inline-flex min-h-touch cursor-pointer items-center gap-1.5 rounded-pill border border-ink bg-ink px-3 text-xs font-bold text-surface shadow-md lg:right-5"
        >
          <span>Jalur {highlightedCode.includes("::") ? highlightedCode.split("::")[1] : highlightedCode}</span>
          <X size={14} weight="bold" aria-hidden="true" />
        </button>
      )}

      {offscreenInfo && pickup.session && (
        <OffscreenTrackerPill info={offscreenInfo} onFocusBoth={() => setFitTrackedSignal((n) => n + 1)} />
      )}

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />

      <button
        type="button"
        onClick={() => {
          setRecenterSignal((s) => s + 1);
          if (!displayOrigin) gps.requestCurrentLocation((loc) => { nav.setOrigin(loc); nav.setOriginText(loc.label ?? "Lokasi Saya"); });
        }}
        aria-label="Kembali ke lokasi saya"
        className="fixed right-4 bottom-24 z-30 inline-flex min-h-touch min-w-11 cursor-pointer items-center gap-1.5 rounded-pill border border-primary bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-md hover:bg-accent/40 lg:right-5 lg:bottom-6"
      >
        <Crosshair size={18} weight="bold" className="text-primary" aria-hidden="true" />
        <span className="hidden sm:inline">Lokasi Saya</span>
      </button>

      {!pinPicker.open && (
        <MapPanelSheet snap={snap} onChangeSnap={setSnap}>
          {pickup.session ? (
            <PickupSessionPanel
              session={pickup.session} followVehicle={cameraFollowActive}
              onToggleFollow={() => setCameraFollowActive((f) => !f)} onManualBoard={pickup.manualBoard}
              onSelectReplan={(it) => pickup.startSession(it, displayOrigin ?? undefined)}
              onConfirmWrongRoute={() => { if (displayOrigin && nav.destination) { pickup.cancelSession(); void nav.runMatch(displayOrigin, nav.destination); } }}
              onChangeRoute={() => { pickup.cancelSession(); setSnap("half"); }}
              onCancel={() => { pickup.cancelSession(); nav.clearSelection(); setIs3DNav(false); }}
            />
          ) : (
            <div className="space-y-3.5">
              <div className="sm:hidden"><LastUpdatedBadge lastUpdatedAt={live.lastUpdatedAt} connectionLost={live.connectionLost} /></div>
              {nearestCorridor && nearestCorridor.distanceM > PLANNER_CONFIG.AMBANG_JEMPUT_M && (
                <div className="flex items-start gap-2 rounded-lg border border-accent bg-accent/25 px-3 py-2 text-xs text-ink">
                  <Footprints size={16} weight="bold" className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    Titik jemput terdekat <strong>{nearestCorridor.routeCode}</strong> ({nearestCorridor.stopName}) ·{" "}
                    {formatDistanceMeters(nearestCorridor.distanceM)} (±{Math.max(1, Math.ceil(nearestCorridor.distanceM / 75))} mnt jalan kaki).
                  </span>
                </div>
              )}
              <MapSearchForm
                originText={nav.originText} destText={nav.destText} origin={nav.origin} destination={nav.destination}
                gpsLoading={gps.gpsLoading} gpsError={gps.gpsError} gpsNotice={gps.gpsNotice} matching={nav.matching}
                onOriginTextChange={(v) => { nav.setOriginText(v); if (!v) nav.setOrigin(null); }}
                onDestTextChange={(v) => { nav.setDestText(v); if (!v) nav.setDestination(null); }}
                onSelectOrigin={(loc) => { const o = { lat: loc.lat, lng: loc.lng, label: loc.label }; nav.setOrigin(o); gps.clearGpsFeedback(); setRecenterSignal((n) => n + 1); if (nav.destination) void runRouteSearch(o, nav.destination); }}
                onSelectDest={(loc) => { const d = { lat: loc.lat, lng: loc.lng, label: loc.label }; nav.setDestination(d); if (nav.origin) void runRouteSearch(nav.origin, d); }}
                onUseGps={() => gps.requestCurrentLocation((loc) => { nav.setOrigin(loc); nav.setOriginText(loc.label ?? "Lokasi Saya"); setRecenterSignal((n) => n + 1); if (nav.destination) void runRouteSearch(loc, nav.destination); })}
                onOpenPinPicker={() => pinPicker.setOpen(true)} onSwap={() => { setHighlightedCode(null); setIs3DNav(false); nav.swapEndpoints(); }}
                onSubmit={() => { if (nav.origin && nav.destination) { setIs3DNav(false); void runRouteSearch(nav.origin, nav.destination); } }}
                onSelectPreset={(p) => { gps.clearGpsFeedback(); setHighlightedCode(null); setIs3DNav(false); nav.selectPreset(p); }}
                onInputFocus={() => { if (snap === "peek") setSnap("half"); }}
              />
              <NearbyAngkotList
                loading={nav.matching} error={nav.matchError} hasSearched={nav.hasSearched}
                itineraries={nav.itineraries} nearestSuggestion={nav.nearestSuggestion} selectedId={nav.selectedId}
                onSelect={(id) => {
                  setHighlightedCode(null);
                  nav.setSelectedId(id);
                  const chosen = nav.itineraries.find((item) => item.id === id);
                  if (chosen) { pickup.startSession(chosen, displayOrigin ?? undefined); setSnap("half"); }
                }}
                onRetry={() => { if (nav.origin && nav.destination) void runRouteSearch(nav.origin, nav.destination); }}
              />
              <p className="text-xs font-medium text-primary">
                Posisi simulasi di atas koridor resmi GTFS Transjakarta, GIS Pemkab Bogor &amp; © OpenStreetMap contributors.
              </p>
            </div>
          )}
        </MapPanelSheet>
      )}

      <MapWorkspaceOverlays
        showIntro={showIntro} gpsLoading={gps.gpsLoading}
        onEnableLocation={() => gps.requestCurrentLocation(
          (loc) => { nav.setOrigin(loc); nav.setOriginText(loc.label ?? "Lokasi Saya"); setShowIntro(false); setRecenterSignal((n) => n + 1); },
          (fb) => { nav.setOrigin(fb); nav.setOriginText(fb.label ?? "Pusat Jakarta"); setShowIntro(false); setRecenterSignal((n) => n + 1); }
        )}
        onChooseManual={() => { nav.setOrigin({ ...DEFAULT_CENTER }); nav.setOriginText(DEFAULT_CENTER.label); setShowIntro(false); }}
        pinOpen={pinPicker.open} pinCenter={pinPicker.centerCoord} pinLabel={pinPicker.resolvedLabel}
        onPinCancel={() => pinPicker.setOpen(false)}
        onPinConfirm={() => {
          const picked = { ...pinPicker.centerCoord, label: pinPicker.resolvedLabel ?? "Titik Pin Peta" };
          nav.setOrigin(picked); nav.setOriginText(picked.label); pinPicker.setOpen(false);
          if (nav.destination) void runRouteSearch(picked, nav.destination);
        }}
        legendOpen={legendOpen} routes={live.routes} highlightedCode={highlightedCode} wibOverride={wibOverride}
        manifest={live.manifest} pendingGeometry={live.pendingGeometry} regionFilter={regionFilter} fleetFilter={fleetFilter}
        onChangeRegion={handleChangeRegion} onChangeFleet={setFleetFilter}
        onSelectCorridor={handleSelectCorridor} onCloseLegend={() => setLegendOpen(false)}
        testDrawerOpen={testDrawerOpen} testModeEnabled={pickup.testModeEnabled} virtualBehavior={pickup.virtualBehavior}
        simSpeed={simSpeed} session={pickup.session}
        onToggleTestMode={() => pickup.setTestModeEnabled((v) => !v)} onChangeBehavior={pickup.setVirtualBehavior}
        onChangeSpeed={setSimSpeed} onChangeWib={setWibOverride} onMoveVirtual={pickup.moveVirtualPassenger}
        onCloseTestDrawer={() => setTestDrawerOpen(false)}
      />
    </main>
  );
}
