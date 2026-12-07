import { PLANNER_CONFIG } from "@/constants/transitConfig";
import type { FareType, LegFareInfo, RouteData } from "@/types/transit";

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

export function formatWibTime(minutesOfDay: number): string {
  const totalMin = Math.max(0, Math.floor(minutesOfDay)) % (24 * 60);
  const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const mm = String(totalMin % 60).padStart(2, "0");
  return `${hh}.${mm} WIB`;
}

export function formatHoursRangeWib(openWib: string, closeWib: string): string {
  return `${openWib.replace(":", ".")}–${closeWib.replace(":", ".")} WIB`;
}

/**
 * Tarif per segmen: pakai tarif resmi GTFS jika tersedia; bila tidak, gunakan
 * estimasi jarak standar angkot Jabodetabek Rp 5.000 + Rp 1.000/5 km setelah 5 km pertama.
 */
export function computeLegFare(route: RouteData, rideDistanceM: number): LegFareInfo {
  const fareType: FareType = route.fareType ?? (route.fareIdr >= 0 ? "official" : "unavailable");
  if (fareType === "official") {
    return {
      routeCode: route.code,
      fareType: "official",
      minIdr: route.fareIdr,
      maxIdr: route.fareIdr,
      label: route.fareIdr === 0 ? "Rp 0 (Mikrotrans)" : formatRupiah(route.fareIdr),
    };
  }
  if (fareType === "estimated") {
    const extraKmBlocks = Math.max(0, Math.ceil((rideDistanceM / 1000 - 5) / 5));
    const minIdr = PLANNER_CONFIG.ESTIMATED_LOCAL_BASE_FARE_IDR + extraKmBlocks * 1000;
    const maxIdr = PLANNER_CONFIG.ESTIMATED_LOCAL_MAX_FARE_IDR + extraKmBlocks * 1000;
    return {
      routeCode: route.code,
      fareType: "estimated",
      minIdr,
      maxIdr,
      label: `${formatRupiah(minIdr)}–${formatRupiah(maxIdr)} (Perkiraan)`,
    };
  }
  return {
    routeCode: route.code,
    fareType: "unavailable",
    minIdr: 0,
    maxIdr: 0,
    label: "Tarif belum tersedia",
  };
}

export function formatTotalFareSummary(legs: readonly { fare?: LegFareInfo }[]): {
  label: string;
  isEstimated: boolean;
} {
  const fares = legs.map((l) => l.fare).filter((f): f is LegFareInfo => Boolean(f));
  if (fares.length === 0 || fares.some((f) => f.fareType === "unavailable")) {
    return { label: "Tarif belum tersedia", isEstimated: true };
  }
  const minTotal = fares.reduce((acc, f) => acc + f.minIdr, 0);
  const maxTotal = fares.reduce((acc, f) => acc + f.maxIdr, 0);
  const isEstimated = fares.some((f) => f.fareType === "estimated");
  if (minTotal === maxTotal) {
    return {
      label: isEstimated ? `${formatRupiah(minTotal)} (Perkiraan)` : formatRupiah(minTotal),
      isEstimated,
    };
  }
  return {
    label: `${formatRupiah(minTotal)}–${formatRupiah(maxTotal)} (Perkiraan)`,
    isEstimated: true,
  };
}

