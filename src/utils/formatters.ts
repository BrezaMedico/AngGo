export { formatHoursRangeWib, formatRupiah, formatWibTime } from "./fareEstimator";

export function formatEtaMinutes(minutes: number): string {
  return minutes <= 1 ? "±1 mnt" : `${minutes} mnt`;
}

export function formatDistanceMeters(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

export function formatTimeClock(isoTimestamp: string | null): string {
  if (!isoTimestamp) return "Memuat...";
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

