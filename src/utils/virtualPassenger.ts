import type { LatLng, PassengerSample, VehicleSnapshot, VirtualPassengerBehavior } from "@/types/transit";
import { computeBearing, haversineLatLng, toRad } from "./geoDistance";

export function stepVirtualPassengerSample(params: {
  prev: PassengerSample;
  behavior: VirtualPassengerBehavior;
  pickupPoint: LatLng | null;
  boardedVehicle: VehicleSnapshot | null;
  dtSec: number;
  nowMs: number;
}): PassengerSample {
  const { prev, behavior, pickupPoint, boardedVehicle, dtSec, nowMs } = params;

  if (behavior === "BOARD_NEXT" && boardedVehicle) {
    const distToBusM = haversineLatLng({ lat: prev.lat, lng: prev.lng }, { lat: boardedVehicle.lat, lng: boardedVehicle.lng });
    if (distToBusM <= 40 || prev.speedMps >= 4.2) {
      return {
        lat: boardedVehicle.lat,
        lng: boardedVehicle.lng,
        accuracyM: 6,
        speedMps: Math.max(boardedVehicle.speedMps, 4.5),
        heading: boardedVehicle.heading,
        timestampMs: nowMs,
      };
    }
    if (pickupPoint) {
      const distPick = haversineLatLng({ lat: prev.lat, lng: prev.lng }, pickupPoint);
      if (distPick > 8) {
        const bearing = computeBearing([prev.lng, prev.lat], [pickupPoint.lng, pickupPoint.lat]);
        const stepM = 1.25 * Math.max(0.1, dtSec);
        const cosLat = Math.max(0.2, Math.cos(toRad(prev.lat)));
        return {
          lat: Number((prev.lat + (stepM * Math.cos(toRad(bearing))) / 111_320).toFixed(6)),
          lng: Number((prev.lng + (stepM * Math.sin(toRad(bearing))) / (111_320 * cosLat)).toFixed(6)),
          accuracyM: 6,
          speedMps: 1.25,
          heading: Number(bearing.toFixed(1)),
          timestampMs: nowMs,
        };
      }
    }
  }

  if (behavior === "WALK_TO_PICKUP" && pickupPoint) {
    const distM = haversineLatLng({ lat: prev.lat, lng: prev.lng }, pickupPoint);
    const walkSpeedMps = 1.25; // 4.5 km/h
    const stepM = walkSpeedMps * Math.max(0.1, dtSec);
    if (distM <= Math.max(2, stepM)) {
      return {
        lat: pickupPoint.lat,
        lng: pickupPoint.lng,
        accuracyM: 6,
        speedMps: 0.2,
        heading: prev.heading,
        timestampMs: nowMs,
      };
    }
    const bearing = computeBearing([prev.lng, prev.lat], [pickupPoint.lng, pickupPoint.lat]);
    const cosLat = Math.max(0.2, Math.cos(toRad(prev.lat)));
    const nextLat = prev.lat + (stepM * Math.cos(toRad(bearing))) / 111_320;
    const nextLng = prev.lng + (stepM * Math.sin(toRad(bearing))) / (111_320 * cosLat);
    return {
      lat: Number(nextLat.toFixed(6)),
      lng: Number(nextLng.toFixed(6)),
      accuracyM: 6,
      speedMps: walkSpeedMps,
      heading: Number(bearing.toFixed(1)),
      timestampMs: nowMs,
    };
  }

  return { ...prev, speedMps: 0, accuracyM: 6, timestampMs: nowMs };
}
