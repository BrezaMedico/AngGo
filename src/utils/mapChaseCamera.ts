import type { Map as MapLibreMap } from "maplibre-gl";
import type { LatLng, VehicleSnapshot } from "@/types/transit";
import { interpolateBearing } from "./geoDistance";

export function stepMapChaseCamera(
  map: MapLibreMap,
  interpolated: readonly VehicleSnapshot[],
  focusVehicleId: string | null,
  fallbackTarget?: LatLng | null
): void {
  const veh = (focusVehicleId ? interpolated.find((v) => v.id === focusVehicleId) : null) ?? interpolated[0];
  const targetLng = veh?.lng ?? fallbackTarget?.lng;
  const targetLat = veh?.lat ?? fallbackTarget?.lat;
  if (typeof targetLng !== "number" || typeof targetLat !== "number") return;

  const center = map.getCenter();
  const currentZoom = map.getZoom();
  const targetZoom = Math.max(currentZoom, 16.4);
  const isDesktop = window.innerWidth >= 1024;
  map.jumpTo({
    center: [
      center.lng + (targetLng - center.lng) * 0.16,
      center.lat + (targetLat - center.lat) * 0.16,
    ],
    zoom: currentZoom + (targetZoom - currentZoom) * 0.14,
    bearing: veh ? interpolateBearing(map.getBearing(), veh.heading, 0.14) : map.getBearing(),
    pitch: 60,
    padding: isDesktop
      ? { top: 150, right: 40, bottom: 80, left: 450 }
      : { top: 140, right: 20, bottom: 180, left: 20 },
  });
}
