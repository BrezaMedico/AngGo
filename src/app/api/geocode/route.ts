import { NextResponse } from "next/server";
import { z } from "zod";
import { haversineLatLng } from "@/lib/geo";
import { JABODETABEK_LANDMARKS, searchLocalLandmarks } from "@/lib/landmarks";
import {
  MemoryTtlCache,
  SlidingWindowLimiter,
  UpstreamMinIntervalGate,
} from "@/lib/rate-limit";
import type { GeocodeResult } from "@/lib/types";

export const dynamic = "force-dynamic";

const forwardCache = new MemoryTtlCache<GeocodeResult[]>(300, 15 * 60 * 1000);
const reverseCache = new MemoryTtlCache<GeocodeResult>(300, 15 * 60 * 1000);
const clientLimiter = new SlidingWindowLimiter(40, 60 * 1000);
const photonGate = new UpstreamMinIntervalGate(500);
const nominatimGate = new UpstreamMinIntervalGate(1050);

const forwardSchema = z.object({
  q: z.string().trim().min(2).max(120),
});

const reverseSchema = z.object({
  lat: z.coerce.number().finite().min(-7.2).max(-5.5),
  lng: z.coerce.number().finite().min(106.0).max(107.6),
});

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number | string;
    name?: string;
    street?: string;
    district?: string;
    city?: string;
    county?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimReverseResponse {
  name?: string;
  display_name?: string;
  address?: {
    road?: string;
    suburb?: string;
    city_district?: string;
    city?: string;
  };
}

function getClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local-client";
}

export async function GET(request: Request) {
  const clientKey = getClientKey(request);
  if (!clientLimiter.allow(clientKey)) {
    return NextResponse.json(
      { error: "Terlalu banyak pencarian. Tunggu sebentar." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const qParam = searchParams.get("q");
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");

  if (latParam !== null && lngParam !== null) {
    const parsedRev = reverseSchema.safeParse({ lat: latParam, lng: lngParam });
    if (!parsedRev.success) {
      return NextResponse.json(
        { error: "Koordinat GPS di luar wilayah Jabodetabek.", issues: parsedRev.error.issues },
        { status: 400 }
      );
    }
    const { lat, lng } = parsedRev.data;
    const revKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cachedRev = reverseCache.get(revKey);
    if (cachedRev) {
      return NextResponse.json({ results: [cachedRev] });
    }

    if (nominatimGate.canCallNow()) {
      try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=17&accept-language=id`;
        const res = await fetch(url, {
          headers: { "User-Agent": "AngGo-Jabodetabek/1.0 (contact@anggo.example)" },
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const data = (await res.json()) as NominatimReverseResponse;
          const road = data.address?.road;
          const area =
            data.address?.suburb ||
            data.address?.city_district ||
            data.address?.city ||
            "Jabodetabek";
          const label =
            data.name || road || data.display_name?.split(",")[0] || "Lokasi GPS Anda";
          const item: GeocodeResult = {
            id: `rev-${revKey}`,
            label,
            subtitle: road && road !== label ? `${road}, ${area}` : area,
            lat,
            lng,
            source: "nominatim",
          };
          reverseCache.set(revKey, item);
          return NextResponse.json({ results: [item] });
        }
      } catch {
        // Fallback below
      }
    }

    // Fallback to nearest curated landmark label
    const nearest = [...JABODETABEK_LANDMARKS].sort(
      (a, b) =>
        haversineLatLng({ lat, lng }, a) - haversineLatLng({ lat, lng }, b)
    )[0];
    const dist = nearest ? Math.round(haversineLatLng({ lat, lng }, nearest)) : 9999;
    const fallbackLabel =
      nearest && dist < 500
        ? `Dekat ${nearest.label}`
        : `Titik GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    return NextResponse.json({
      results: [
        {
          id: `rev-${revKey}`,
          label: fallbackLabel,
          subtitle: "Lokasi perangkat saat ini",
          lat,
          lng,
          source: "landmark",
        },
      ],
    });
  }

  if (qParam !== null) {
    const parsedFwd = forwardSchema.safeParse({ q: qParam });
    if (!parsedFwd.success) {
      return NextResponse.json({
        results: searchLocalLandmarks(""),
      });
    }

    const q = parsedFwd.data.q;
    const cacheKey = q.toLowerCase();
    const cached = forwardCache.get(cacheKey);
    if (cached) {
      return NextResponse.json({ results: cached });
    }

    const localMatches = searchLocalLandmarks(q);
    let remoteMatches: GeocodeResult[] = [];

    if (photonGate.canCallNow()) {
      try {
        const params = new URLSearchParams({
          q,
          lat: "-6.2088",
          lon: "106.8456",
          bbox: "106.45,-6.65,107.15,-5.95",
          limit: "6",
        });
        const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
          headers: { "User-Agent": "AngGo-Jabodetabek/1.0" },
          signal: AbortSignal.timeout(3500),
        });
        if (res.ok) {
          const data = (await res.json()) as PhotonResponse;
          remoteMatches = (data.features ?? [])
            .filter(
              (f): f is PhotonFeature & { geometry: { coordinates: [number, number] } } =>
                Array.isArray(f.geometry?.coordinates) &&
                f.geometry.coordinates.length >= 2
            )
            .map((f, idx) => {
              const p = f.properties ?? {};
              const [lng, lat] = f.geometry.coordinates;
              const label = p.name || p.street || q;
              const subtitleParts = [p.street, p.district, p.city || p.county].filter(
                (v): v is string => Boolean(v && v !== label)
              );
              return {
                id: `photon-${p.osm_id ?? idx}-${lat.toFixed(4)}`,
                label,
                subtitle: subtitleParts.join(", ") || "Jabodetabek",
                lat,
                lng,
                source: "photon" as const,
              };
            });
        }
      } catch {
        // Use local landmarks gracefully when upstream Photon fails
      }
    }

    const merged = [...localMatches];
    for (const r of remoteMatches) {
      const duplicate = merged.some(
        (m) => haversineLatLng(m, r) < 120 && m.label.toLowerCase() === r.label.toLowerCase()
      );
      if (!duplicate) merged.push(r);
    }

    const finalResults = merged.slice(0, 7);
    forwardCache.set(cacheKey, finalResults);
    return NextResponse.json({ results: finalResults });
  }

  return NextResponse.json({ results: searchLocalLandmarks("") });
}

