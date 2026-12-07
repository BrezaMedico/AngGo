import { JABODETABEK_LANDMARKS, searchLocalLandmarks } from "@/constants/landmarks";
import type { GeocodeResult } from "@/types/transit";
import { haversineLatLng } from "@/utils/geoDistance";
import { MemoryTtlCache, UpstreamMinIntervalGate } from "@/utils/rateLimit";

const forwardCache = new MemoryTtlCache<GeocodeResult[]>(300, 15 * 60 * 1000);
const reverseCache = new MemoryTtlCache<GeocodeResult>(300, 15 * 60 * 1000);
const photonGate = new UpstreamMinIntervalGate(500);
const nominatimGate = new UpstreamMinIntervalGate(1050);

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: { osm_id?: number | string; name?: string; street?: string; district?: string; city?: string; county?: string };
}

interface NominatimReverseResponse {
  name?: string;
  display_name?: string;
  address?: { road?: string; suburb?: string; city_district?: string; city?: string };
}

export async function reverseGeocodePoint(lat: number, lng: number): Promise<GeocodeResult> {
  const revKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = reverseCache.get(revKey);
  if (cached) return cached;

  if (nominatimGate.canCallNow()) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=17&accept-language=id`;
      const res = await fetch(url, { headers: { "User-Agent": "AngGo-Jabodetabek/1.0 (contact@anggo.example)" }, signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as NominatimReverseResponse;
        const road = data.address?.road;
        const area = data.address?.suburb || data.address?.city_district || data.address?.city || "Jabodetabek";
        const label = data.name || road || data.display_name?.split(",")[0] || "Lokasi GPS Anda";
        const item: GeocodeResult = { id: `rev-${revKey}`, label, subtitle: road && road !== label ? `${road}, ${area}` : area, lat, lng, source: "nominatim" };
        reverseCache.set(revKey, item);
        return item;
      }
    } catch { /* Fallback below */ }
  }

  const nearest = [...JABODETABEK_LANDMARKS].sort((a, b) => haversineLatLng({ lat, lng }, a) - haversineLatLng({ lat, lng }, b))[0];
  const dist = nearest ? Math.round(haversineLatLng({ lat, lng }, nearest)) : 9999;
  const fallbackLabel = nearest && dist < 500 ? `Dekat ${nearest.label}` : `Titik GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  return { id: `rev-${revKey}`, label: fallbackLabel, subtitle: "Lokasi perangkat saat ini", lat, lng, source: "landmark" };
}

export async function forwardGeocodeQuery(q: string): Promise<GeocodeResult[]> {
  const cacheKey = q.toLowerCase();
  const cached = forwardCache.get(cacheKey);
  if (cached) return cached;

  const localMatches = searchLocalLandmarks(q);
  let remoteMatches: GeocodeResult[] = [];
  if (photonGate.canCallNow()) {
    try {
      const params = new URLSearchParams({ q, lat: "-6.2088", lon: "106.8456", bbox: "106.45,-6.65,107.15,-5.95", limit: "6" });
      const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, { headers: { "User-Agent": "AngGo-Jabodetabek/1.0" }, signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const data = (await res.json()) as { features?: PhotonFeature[] };
        remoteMatches = (data.features ?? [])
          .filter((f): f is PhotonFeature & { geometry: { coordinates: [number, number] } } => Array.isArray(f.geometry?.coordinates) && f.geometry.coordinates.length >= 2)
          .map((f, idx) => {
            const p = f.properties ?? {};
            const [lng, lat] = f.geometry.coordinates;
            const label = p.name || p.street || q;
            const subtitle = [p.street, p.district, p.city || p.county].filter((v): v is string => Boolean(v && v !== label)).join(", ") || "Jabodetabek";
            return { id: `photon-${p.osm_id ?? idx}-${lat.toFixed(4)}`, label, subtitle, lat, lng, source: "photon" as const };
          });
      }
    } catch { /* Fallback to local matches */ }
  }

  const merged = [...localMatches];
  for (const r of remoteMatches) {
    if (!merged.some((m) => haversineLatLng(m, r) < 120 && m.label.toLowerCase() === r.label.toLowerCase())) merged.push(r);
  }
  const finalResults = merged.slice(0, 7);
  forwardCache.set(cacheKey, finalResults);
  return finalResults;
}

