import type { Map as MapLibreMap } from "maplibre-gl";
import type { LatLng, VehicleSnapshot } from "@/types/transit";
import { interpolateBearing } from "./geoDistance";

export interface ChaseCameraOptions {
  is3D: boolean;
  isRiding: boolean;
  fallbackTarget?: LatLng | null;
}

export function stepMapChaseCamera(
  map: MapLibreMap,
  interpolated: readonly VehicleSnapshot[],
  focusVehicleId: string | null,
  opts: ChaseCameraOptions
): void {
  const veh = focusVehicleId ? interpolated.find((v) => v.id === focusVehicleId) : null;
  const targetLng = veh?.lng ?? opts.fallbackTarget?.lng;
  const targetLat = veh?.lat ?? opts.fallbackTarget?.lat;
  if (typeof targetLng !== "number" || typeof targetLat !== "number") return;

  const center = map.getCenter();
  const currentZoom = map.getZoom();
  const minZoom = opts.is3D ? 16.4 : opts.isRiding ? 15.6 : 14.8;
  const targetZoom = Math.max(currentZoom, minZoom);
  const lerp = opts.is3D ? 0.16 : 0.12;
  const isDesktop = window.innerWidth >= 1024;
  map.jumpTo({
    center: [
      center.lng + (targetLng - center.lng) * lerp,
      center.lat + (targetLat - center.lat) * lerp,
    ],
    zoom: currentZoom + (targetZoom - currentZoom) * 0.12,
    bearing: opts.is3D && veh ? interpolateBearing(map.getBearing(), veh.heading, 0.14) : opts.is3D ? map.getBearing() : 0,
    pitch: opts.is3D ? 60 : 0,
    padding: isDesktop
      ? { top: 112, right: 48, bottom: 72, left: 430 }
      : { top: 140, right: 24, bottom: 265, left: 24 },
  });
}
