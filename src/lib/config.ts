export interface AngGoConfig {
  transferRadiusM: number;
  walkThresholdM: number;
  transitAlertRadiusM: number;
  maxWalkToCorridorM: number;
  gpsFreshnessMs: number;
}

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getAngGoConfig(): AngGoConfig {
  return {
    transferRadiusM: parsePositiveNumber(process.env.TRANSFER_RADIUS_METERS, 300),
    walkThresholdM: parsePositiveNumber(process.env.WALK_THRESHOLD_METERS, 150),
    transitAlertRadiusM: parsePositiveNumber(
      process.env.TRANSIT_ALERT_RADIUS_METERS,
      250
    ),
    maxWalkToCorridorM: 1500,
    gpsFreshnessMs: 5 * 60 * 1000,
  };
}

