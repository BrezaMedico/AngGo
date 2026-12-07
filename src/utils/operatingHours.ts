import { DEFAULT_OPERATING_HOURS, OPERATING_HOURS_CONFIG } from "@/constants/transitConfig";
import type { OperatingHoursInfo, RouteOperatingStatus } from "@/types/transit";

export function parseHmToMinutes(hm: string): number {
  const [hStr, mStr] = hm.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  return Math.max(0, Math.min(24 * 60 - 1, h * 60 + m));
}

export function getWibMinutesOfDay(utcMs: number = Date.now()): number {
  const wibMs = utcMs + 7 * 3600 * 1000;
  const d = new Date(wibMs);
  return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
}

export function getRouteOperatingStatus(
  hours: OperatingHoursInfo = DEFAULT_OPERATING_HOURS,
  wibMinutes: number = getWibMinutesOfDay()
): RouteOperatingStatus {
  const openMin = parseHmToMinutes(hours.openWib);
  const closeMin = parseHmToMinutes(hours.closeWib);
  if (wibMinutes < openMin) return "BELUM_BEROPERASI";
  if (wibMinutes >= closeMin) return "SUDAH_BERHENTI";
  return "BEROPERASI";
}

export function getTargetActiveFleetRatio(
  hours: OperatingHoursInfo = DEFAULT_OPERATING_HOURS,
  wibMinutes: number = getWibMinutesOfDay()
): number {
  const openMin = parseHmToMinutes(hours.openWib);
  const closeMin = parseHmToMinutes(hours.closeWib);
  const ramp = OPERATING_HOURS_CONFIG.RAMP_MINUTES;

  if (wibMinutes < openMin - ramp) return 0;
  if (wibMinutes >= closeMin) return 0;

  const isMorningPeak =
    wibMinutes >= OPERATING_HOURS_CONFIG.MORNING_PEAK_START_MIN &&
    wibMinutes <= OPERATING_HOURS_CONFIG.MORNING_PEAK_END_MIN;
  const isEveningPeak =
    wibMinutes >= OPERATING_HOURS_CONFIG.EVENING_PEAK_START_MIN &&
    wibMinutes <= OPERATING_HOURS_CONFIG.EVENING_PEAK_END_MIN;

  const baseRatio = isMorningPeak || isEveningPeak ? 1 : OPERATING_HOURS_CONFIG.OFF_PEAK_ACTIVE_RATIO;

  // Gradual stagger opening over [open - ramp, open + ramp]
  if (wibMinutes < openMin + ramp) {
    const progress = (wibMinutes - (openMin - ramp)) / (2 * ramp);
    return Math.max(0, Math.min(baseRatio, progress * baseRatio));
  }

  // Gradual wind-down over [close - ramp, close]
  if (wibMinutes > closeMin - ramp) {
    const remaining = (closeMin - wibMinutes) / ramp;
    return Math.max(0, Math.min(baseRatio, remaining * baseRatio));
  }

  return baseRatio;
}

export function isSlotScheduledToDispatch(
  slotIndex: number,
  totalSlots: number,
  hours: OperatingHoursInfo = DEFAULT_OPERATING_HOURS,
  wibMinutes: number = getWibMinutesOfDay()
): boolean {
  const ratio = getTargetActiveFleetRatio(hours, wibMinutes);
  const activeCount = Math.round(ratio * totalSlots);
  return slotIndex < activeCount;
}

