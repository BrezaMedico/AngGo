import { PLANNER_CONFIG } from "./transitConfig";

export const APP_ROUTES = {
  home: "/",
  map: "/peta",
} as const;

export interface AngGoConfig {
  transferRadiusM: number;
  walkThresholdM: number;
  pickupArcThresholdM: number;
  transitAlertRadiusM: number;
  maxWalkToCorridorM: number;
  maxTransfers: number;
  gpsFreshnessMs: number;
}

function parsePositive(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getAngGoConfig(): AngGoConfig {
  return {
    transferRadiusM: parsePositive(process.env.TRANSFER_RADIUS_METERS, PLANNER_CONFIG.TRANSFER_RADIUS_M),
    walkThresholdM: parsePositive(process.env.WALK_THRESHOLD_METERS, PLANNER_CONFIG.WALK_THRESHOLD_M),
    pickupArcThresholdM: PLANNER_CONFIG.AMBANG_JEMPUT_M,
    transitAlertRadiusM: parsePositive(process.env.TRANSIT_ALERT_RADIUS_METERS, PLANNER_CONFIG.ALIGHT_ALERT_RADIUS_M),
    maxWalkToCorridorM: PLANNER_CONFIG.MAX_WALK_TO_CORRIDOR_M,
    maxTransfers: PLANNER_CONFIG.MAKS_TRANSIT,
    gpsFreshnessMs: 5 * 60 * 1000,
  };
}
