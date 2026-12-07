import { CAMERA_CONFIG } from "@/constants/transitConfig";
import type { VehicleSnapshot } from "@/types/transit";
import { haversineLatLng } from "./geoDistance";

export interface ViewportBoundsBox {
  west: number;
  east: number;
  south: number;
  north: number;
}

export interface VisibilityContext {
  zoom: number;
  is3D: boolean;
  cameraCenter: { lat: number; lng: number };
  bounds: ViewportBoundsBox;
  trackedVehicleId: string | null;
  nowMs: number;
}

export interface VisibleVehicleItem {
  vehicle: VehicleSnapshot;
  opacity: number;
  isTracked: boolean;
}

function isInsideExpandedBounds(lat: number, lng: number, b: ViewportBoundsBox, marginRatio: number): boolean {
  const dLat = Math.max(0.002, (b.north - b.south) * marginRatio);
  const dLng = Math.max(0.002, (b.east - b.west) * marginRatio);
  return (
    lat >= b.south - dLat &&
    lat <= b.north + dLat &&
    lng >= b.west - dLng &&
    lng <= b.east + dLng
  );
}

/**
 * Menghitung visibilitas deterministik angkot berbasis level zoom & jarak kamera 3D,
 * culling viewport + margin, dengan pengecualian penuh untuk angkot yang sedang dilacak.
 */
export function computeTargetVehicleOpacity(
  vehicle: VehicleSnapshot,
  ctx: VisibilityContext
): number {
  const opAlpha = vehicle.operationalAlpha ?? 1;
  if (opAlpha <= 0.02) return 0;

  if (ctx.trackedVehicleId && vehicle.id === ctx.trackedVehicleId) {
    return opAlpha;
  }

  if (ctx.zoom < CAMERA_CONFIG.HIDE_BELOW_ZOOM) {
    return 0;
  }

  if (!isInsideExpandedBounds(vehicle.lat, vehicle.lng, ctx.bounds, CAMERA_CONFIG.VIEWPORT_MARGIN_RATIO)) {
    return 0;
  }

  if (ctx.is3D) {
    const camDistM = haversineLatLng(ctx.cameraCenter, { lat: vehicle.lat, lng: vehicle.lng });
    if (camDistM > CAMERA_CONFIG.MAX_3D_CAMERA_DISTANCE_HIDE_M) return 0;
    const distFactor =
      camDistM <= CAMERA_CONFIG.MAX_3D_CAMERA_DISTANCE_FULL_M
        ? 1
        : 1 -
          (camDistM - CAMERA_CONFIG.MAX_3D_CAMERA_DISTANCE_FULL_M) /
            (CAMERA_CONFIG.MAX_3D_CAMERA_DISTANCE_HIDE_M - CAMERA_CONFIG.MAX_3D_CAMERA_DISTANCE_FULL_M);
    const slot = vehicle.fleetSlotIndex ?? 0;
    if (ctx.zoom < CAMERA_CONFIG.SAMPLE_UNTIL_ZOOM && slot >= CAMERA_CONFIG.N_PER_TRAYEK) {
      return 0;
    }
    return opAlpha * Math.max(0.25, Math.min(1, distFactor));
  }

  if (ctx.zoom < CAMERA_CONFIG.SAMPLE_UNTIL_ZOOM) {
    const slot = vehicle.fleetSlotIndex ?? 0;
    if (slot >= CAMERA_CONFIG.N_PER_TRAYEK) return 0;
    const zoomRatio =
      (ctx.zoom - CAMERA_CONFIG.HIDE_BELOW_ZOOM) /
      Math.max(0.1, CAMERA_CONFIG.SAMPLE_UNTIL_ZOOM - CAMERA_CONFIG.HIDE_BELOW_ZOOM);
    return opAlpha * (0.45 + 0.55 * Math.max(0, Math.min(1, zoomRatio)));
  }

  return opAlpha;
}

export class VehicleFadeTracker {
  private readonly alphas = new Map<string, number>();
  private lastStepMs = 0;

  step(
    vehicles: readonly VehicleSnapshot[],
    ctx: VisibilityContext
  ): VisibleVehicleItem[] {
    const dtMs = this.lastStepMs > 0 ? Math.min(200, Math.max(1, ctx.nowMs - this.lastStepMs)) : CAMERA_CONFIG.FADE_DURATION_MS;
    this.lastStepMs = ctx.nowMs;
    const maxStep = dtMs / CAMERA_CONFIG.FADE_DURATION_MS;

    const visible: VisibleVehicleItem[] = [];
    for (const v of vehicles) {
      const target = computeTargetVehicleOpacity(v, ctx);
      const isTracked = Boolean(ctx.trackedVehicleId && v.id === ctx.trackedVehicleId);
      const prev = this.alphas.get(v.id) ?? 0;
      const next =
        isTracked
          ? target
          : Math.abs(target - prev) <= maxStep
            ? target
            : prev + Math.sign(target - prev) * maxStep;
      this.alphas.set(v.id, next);
      if (next > 0.02 || isTracked) {
        visible.push({ vehicle: v, opacity: Number(next.toFixed(2)), isTracked });
      }
    }
    return visible;
  }
}

