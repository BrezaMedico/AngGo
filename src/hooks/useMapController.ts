"use client";

import { AttributionControl, type GeoJSONSource, Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { MAP_COLORS } from "@/constants/palette";
import { DEFAULT_CENTER, SIMULATION_CONFIG } from "@/constants/transitConfig";
import type { LatLng, MatchedItinerary, PickupSessionState, RouteData } from "@/types/transit";
import { type Angkot3DLayerHandle, createAngkot3DLayer } from "@/utils/angkot3DLayer";
import { createAngkotSpriteAtlas } from "@/utils/angkotIcon";
import { type CorridorPair, evaluateVisibleFleetAtTime } from "@/utils/fleetSimulator";
import { stepMapChaseCamera } from "@/utils/mapChaseCamera";
import { buildTrackedHaloGeoJson, buildVehiclesGeoJson } from "@/utils/mapFeatureGeoJson";
import { buildApproachTrackGeoJson, buildLivePickupApproachCoords, buildSplitRideGeoJson, emptyCollection } from "@/utils/mapGeoJson";
import { samplePointAlongPolyline } from "@/utils/polylineSample";
import { registerMapSourcesAndLayers } from "@/utils/mapLayerSetup";
import { computeOffscreenTracker, type OffscreenTrackerInfo } from "@/utils/mapOffscreen";
import { loadAngGoMapStyle } from "@/utils/mapStyle";
import { getWibMinutesOfDay } from "@/utils/operatingHours";
import { VehicleFadeTracker, type VisibleVehicleItem } from "@/utils/vehicleVisibility";

export interface VehicleClickHit {
  vehicleId: string;
  routeId: string;
  routeCode: string;
}

export interface UseMapControllerProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  routes: readonly RouteData[];
  corridorPairs: readonly CorridorPair[];
  simClockRef: React.MutableRefObject<number>;
  simSpeedMultiplier: number;
  wibMinutesOverride: number | null;
  origin: LatLng | null;
  destination: LatLng | null;
  selectedItinerary: MatchedItinerary | null;
  pickupSession: PickupSessionState | null;
  is3DNav: boolean;
  cameraFollowActive: boolean;
  focusVehicleId: string | null;
  pinPickerMode: boolean;
  onUserPanMap: () => void;
  onMapClickCoord?: (pos: LatLng) => void;
  onMapCenterMove?: (pos: LatLng) => void;
  onZoomChange?: (zoom: number) => void;
  onVehicleClick?: (hit: VehicleClickHit) => void;
  onOffscreenChange?: (info: OffscreenTrackerInfo | null) => void;
  onOfflineTiles?: (offline: boolean) => void;
}

export function useMapController(props: UseMapControllerProps) {
  const { containerRef } = props;
  const mapRef = useRef<MapLibreMap | null>(null);
  const custom3DRef = useRef<Angkot3DLayerHandle | null>(null);
  const fadeTrackerRef = useRef(new VehicleFadeTracker());
  const lastVisibleRef = useRef<readonly VisibleVehicleItem[]>([]);
  const entering3DUntilRef = useRef(0);
  const [styleLoaded, setStyleLoaded] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; }, [props]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded || props.routes.length === 0) return;
    let active = true;
    void createAngkotSpriteAtlas(props.routes).then((atlas) => {
      if (!active || !mapRef.current) return;
      for (const [id, imgData] of Object.entries(atlas)) {
        if (!map.hasImage(id)) map.addImage(id, imgData);
      }
    });
    return () => { active = false; };
  }, [styleLoaded, props.routes]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let rafId = 0;
    const resizeObserver = new ResizeObserver(() => mapRef.current?.resize());
    resizeObserver.observe(container);

    async function init() {
      setWorkerUrl("/maplibre-gl-worker.mjs");
      const { style, isOfflineFallback } = await loadAngGoMapStyle();
      if (cancelled || !container) return;
      propsRef.current.onOfflineTiles?.(isOfflineFallback);

      let map: MapLibreMap;
      try {
        map = new MapLibreMap({
          container,
          style,
          center: [DEFAULT_CENTER.lng, DEFAULT_CENTER.lat],
          zoom: 12.6,
          pitch: 0,
          bearing: 0,
          attributionControl: false,
        });
      } catch {
        setMapError("Perangkat atau browser belum mendukung akselerasi WebGL untuk peta.");
        return;
      }

      mapRef.current = map;
      map.addControl(new AttributionControl({ compact: true }), "bottom-right");
      map.on("dragstart", (ev) => { if (ev.originalEvent) propsRef.current.onUserPanMap(); });
      map.on("rotatestart", (ev) => { if (ev.originalEvent) propsRef.current.onUserPanMap(); });
      map.on("moveend", () => {
        const c = map.getCenter();
        propsRef.current.onMapCenterMove?.({ lat: c.lat, lng: c.lng });
      });
      map.on("zoomend", () => propsRef.current.onZoomChange?.(map.getZoom()));
      map.on("click", (ev) => {
        if (propsRef.current.pinPickerMode) return;
        const cur = propsRef.current;
        if (cur.onVehicleClick) {
          let hit: VehicleClickHit | null = null;
          if (!cur.is3DNav && map.getLayer("anggo-vehicles-layer")) {
            const feats = map.queryRenderedFeatures(
              [[ev.point.x - 18, ev.point.y - 18], [ev.point.x + 18, ev.point.y + 18]],
              { layers: ["anggo-vehicles-layer"] }
            );
            const p = feats[0]?.properties as { id?: string; routeId?: string; routeCode?: string } | undefined;
            if (p?.routeCode) {
              hit = { vehicleId: String(p.id ?? ""), routeId: String(p.routeId ?? ""), routeCode: String(p.routeCode) };
            }
          }
          if (!hit) {
            let bestDist = 26;
            for (const item of lastVisibleRef.current) {
              const projected = map.project([item.vehicle.lng, item.vehicle.lat]);
              const dist = Math.hypot(projected.x - ev.point.x, projected.y - ev.point.y);
              if (dist <= bestDist) {
                bestDist = dist;
                hit = { vehicleId: item.vehicle.id, routeId: item.vehicle.routeId, routeCode: item.vehicle.routeCode };
              }
            }
          }
          if (hit) {
            cur.onVehicleClick(hit);
            return;
          }
        }
        cur.onMapClickCoord?.({ lat: ev.lngLat.lat, lng: ev.lngLat.lng });
      });
      map.on("error", (ev) => {
        const msg = ev?.error?.message ?? "";
        if (msg && !/abort|cancel/i.test(msg) && /style|tile|network|failed to fetch/i.test(msg)) propsRef.current.onOfflineTiles?.(true);
      });

      map.on("load", async () => {
        if (cancelled) return;
        const custom3D = createAngkot3DLayer();
        custom3DRef.current = custom3D;
        try {
          const atlas = await createAngkotSpriteAtlas(propsRef.current.routes);
          for (const [id, imgData] of Object.entries(atlas)) {
            if (!map.hasImage(id)) map.addImage(id, imgData);
          }
        } catch { /* Fallback sprites registered on routes update */ }

        registerMapSourcesAndLayers(map, propsRef.current, isOfflineFallback, custom3D.layer);
        map.on("mouseenter", "anggo-vehicles-layer", () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "anggo-vehicles-layer", () => { map.getCanvas().style.cursor = ""; });
        setStyleLoaded(true);

        let prevRafMs = performance.now();
        let lastOffscreenCheckMs = 0;
        let lastSessionSig = "";
        let manualClockAnchorSec = 0;
        let manualBaseDistM = 0;
        let manualLastKey = "";

        const tick = (nowMs: number) => {
          if (cancelled) return;
          const rawDtSec = Math.max(0, (nowMs - prevRafMs) / 1000);
          prevRafMs = nowMs;
          const cur = propsRef.current;
          const dtSec = Math.min(SIMULATION_CONFIG.MAX_DELTA_SEC, rawDtSec) * cur.simSpeedMultiplier;
          cur.simClockRef.current += dtSec;

          const wibMin = cur.wibMinutesOverride ?? getWibMinutesOfDay();
          const mb = map.getBounds();
          const boundsBox = { west: mb.getWest(), east: mb.getEast(), south: mb.getSouth(), north: mb.getNorth() };
          const trackedId = cur.pickupSession?.trackedVehicleId ?? cur.focusVehicleId;
          const fleet = evaluateVisibleFleetAtTime(cur.corridorPairs, cur.simClockRef.current, wibMin, boundsBox, trackedId);

          const sess = cur.pickupSession;
          const isArrived = sess?.status === "SELESAI";
          const isRiding = sess?.status === "SUDAH_NAIK" || sess?.status === "DI_PERJALANAN";
          const activeLeg = sess?.itinerary.legs[sess.activeLegIndex];
          if (sess && isRiding && activeLeg && sess.trackedVehicleId?.startsWith("manual-ride-") && sess.trackedVehicle) {
            const key = `${sess.trackedVehicleId}:${sess.trackedVehicle.distanceAlongM}`;
            if (manualLastKey !== key) {
              manualLastKey = key;
              manualClockAnchorSec = cur.simClockRef.current;
              manualBaseDistM = sess.trackedVehicle.distanceAlongM;
            }
            const elapsedSec = Math.max(0, cur.simClockRef.current - manualClockAnchorSec);
            const liveDist = Math.min(activeLeg.alightingDistanceAlongM, manualBaseDistM + elapsedSec * sess.trackedVehicle.speedMps);
            const legRoute = cur.routes.find((r) => r.id === activeLeg.routeId);
            if (legRoute) {
              const pt = samplePointAlongPolyline(legRoute.polyline, liveDist);
              fleet.push({
                ...sess.trackedVehicle,
                lat: pt.lat,
                lng: pt.lng,
                heading: pt.bearing,
                distanceAlongM: Math.round(liveDist),
              });
            }
          } else {
            manualLastKey = "";
          }

          const visibleCandidates =
            sess && !isArrived
              ? (trackedId ? fleet.filter((v) => v.id === trackedId) : [])
              : isArrived
                ? (sess.trackedVehicle ? [sess.trackedVehicle] : [])
                : fleet;
          const visibleItems = fadeTrackerRef.current.step(visibleCandidates, {
            zoom: map.getZoom(),
            is3D: cur.is3DNav,
            cameraCenter: { lat: map.getCenter().lat, lng: map.getCenter().lng },
            bounds: boundsBox,
            trackedVehicleId: isArrived ? null : trackedId,
            nowMs,
          });
          lastVisibleRef.current = visibleItems;

          (map.getSource("anggo-vehicles") as GeoJSONSource | undefined)?.setData(buildVehiclesGeoJson(visibleItems));
          (map.getSource("anggo-tracked-halo") as GeoJSONSource | undefined)?.setData(buildTrackedHaloGeoJson(isArrived ? [] : visibleItems));
          if (trackedId && !isArrived && map.getLayer("anggo-tracked-pulse")) {
            const pulse = 18 + Math.sin(nowMs * 0.006) * 5;
            map.setPaintProperty("anggo-tracked-pulse", "circle-radius", pulse);
          }

          const liveTracked = trackedId ? fleet.find((v) => v.id === trackedId) ?? sess?.trackedVehicle ?? null : null;
          if (sess && !isArrived) {
            const leg = activeLeg;
            if (isRiding && leg) {
              const onSame = liveTracked && liveTracked.routeId === leg.routeId;
              const splitDistM = onSame
                ? Math.max(leg.boardingDistanceAlongM, Math.min(leg.alightingDistanceAlongM, liveTracked.distanceAlongM))
                : Math.max(leg.boardingDistanceAlongM, leg.alightingDistanceAlongM - sess.distanceToAlightM);
              const sig = `R:${sess.activeLegIndex}:${Math.round(splitDistM)}`;
              if (sig !== lastSessionSig) {
                lastSessionSig = sig;
                const legRoute = cur.routes.find((r) => r.id === leg.routeId);
                const split = buildSplitRideGeoJson(sess.itinerary, sess.activeLegIndex, legRoute?.polyline ?? [], splitDistM);
                (map.getSource("anggo-leg-passed") as GeoJSONSource | undefined)?.setData(split.passed);
                (map.getSource("anggo-selected-legs") as GeoJSONSource | undefined)?.setData(split.remaining);
                (map.getSource("anggo-track-approach") as GeoJSONSource | undefined)?.setData(emptyCollection());
              }
            } else if (leg) {
              const sig = `P:${sess.activeLegIndex}:${liveTracked?.routeId ?? "x"}:${Math.round(liveTracked?.distanceAlongM ?? -1)}:${sess.approachGeometry.length}`;
              if (sig !== lastSessionSig) {
                lastSessionSig = sig;
                const approachCoords = buildLivePickupApproachCoords(cur.routes, leg, liveTracked, sess.approachGeometry);
                (map.getSource("anggo-track-approach") as GeoJSONSource | undefined)?.setData(
                  buildApproachTrackGeoJson(approachCoords, MAP_COLORS.routePickup)
                );
                (map.getSource("anggo-leg-passed") as GeoJSONSource | undefined)?.setData(emptyCollection());
                (map.getSource("anggo-selected-legs") as GeoJSONSource | undefined)?.setData(emptyCollection());
              }
            }
          } else {
            lastSessionSig = "";
          }

          custom3DRef.current?.updateVehicles(visibleItems, cur.is3DNav);
          if (cur.is3DNav && visibleItems.length > 0) map.triggerRepaint();

          if (nowMs - lastOffscreenCheckMs > 250) {
            lastOffscreenCheckMs = nowMs;
            const trackedVeh = cur.pickupSession?.trackedVehicleId && !isArrived
              ? fleet.find((v) => v.id === cur.pickupSession?.trackedVehicleId) ?? null
              : null;
            cur.onOffscreenChange?.(isArrived ? null : computeOffscreenTracker(map, trackedVeh));
          }

          if (cur.cameraFollowActive && (cur.is3DNav || (cur.pickupSession !== null && !isArrived)) && nowMs >= entering3DUntilRef.current) {
            stepMapChaseCamera(map, fleet, trackedId, {
              is3D: cur.is3DNav,
              isRiding,
              fallbackTarget: cur.origin,
            });
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      });
    }

    void init();
    return () => { cancelled = true; resizeObserver.disconnect(); if (rafId) cancelAnimationFrame(rafId); setStyleLoaded(false); mapRef.current?.remove(); mapRef.current = null; };
  }, [containerRef]);

  return { mapRef, styleLoaded, mapError, entering3DUntilRef };
}
