import type { Map as MapLibreMap } from "maplibre-gl";
import type { VehicleSnapshot } from "@/types/transit";
import { computeBearing, haversineLatLng } from "./geoDistance";

export interface OffscreenTrackerInfo {
  visible: boolean;
  angleDeg: number;
  distanceM: number;
  routeCode: string;
}

export function computeOffscreenTracker(
  map: MapLibreMap,
  vehicle: VehicleSnapshot | null
): OffscreenTrackerInfo | null {
  if (!vehicle) return null;
  const bounds = map.getBounds();
  if (bounds.contains([vehicle.lng, vehicle.lat])) return null;

  const center = map.getCenter();
  const bearing = computeBearing([center.lng, center.lat], [vehicle.lng, vehicle.lat]);
  const distanceM = Math.round(haversineLatLng({ lat: center.lat, lng: center.lng }, { lat: vehicle.lat, lng: vehicle.lng }));
  return {
    visible: true,
    angleDeg: Math.round(bearing - map.getBearing()),
    distanceM,
    routeCode: vehicle.routeCode,
  };
}

