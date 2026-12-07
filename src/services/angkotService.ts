import type {
  FleetCategory,
  GeocodeResult,
  PendingGeometryRoute,
  RegionsManifest,
  RouteData,
  VehicleSnapshot,
} from "@/types/transit";

export interface RoutesCatalogResponse {
  routes: RouteData[];
  manifest: RegionsManifest | null;
  pendingGeometry: PendingGeometryRoute[];
}

export const angkotService = {
  async fetchRoutesCatalog(
    regionSlug?: string,
    category?: FleetCategory
  ): Promise<RoutesCatalogResponse> {
    const qs = new URLSearchParams();
    if (regionSlug && regionSlug !== "ALL") qs.set("regions", regionSlug);
    if (category) qs.set("category", category);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await fetch(`/api/routes${suffix}`);
    if (!res.ok) throw new Error("Gagal memuat koridor angkot Jabodetabek.");
    const data = (await res.json()) as Partial<RoutesCatalogResponse>;
    return {
      routes: data.routes ?? [],
      manifest: data.manifest ?? null,
      pendingGeometry: data.pendingGeometry ?? [],
    };
  },

  async fetchRoutes(): Promise<RouteData[]> {
    const catalog = await angkotService.fetchRoutesCatalog();
    return catalog.routes;
  },

  async fetchLiveVehicles(): Promise<{ vehicles: VehicleSnapshot[]; serverTime: string }> {
    const res = await fetch("/api/vehicles", { cache: "no-store" });
    if (!res.ok) throw new Error("Gagal memperbarui posisi angkot.");
    const data = (await res.json()) as {
      vehicles?: VehicleSnapshot[];
      serverTime?: string;
    };
    return {
      vehicles: data.vehicles ?? [],
      serverTime: data.serverTime ?? new Date().toISOString(),
    };
  },

  async searchLocations(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
    const params = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    const res = await fetch(`/api/geocode${params}`, { signal });
    if (!res.ok) throw new Error("Gagal mencari lokasi.");
    const data = (await res.json()) as { results?: GeocodeResult[] };
    return data.results ?? [];
  },

  async reverseGeocode(lat: number, lng: number): Promise<string | null> {
    const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: GeocodeResult[] };
    return data.results?.[0]?.label ?? null;
  },
};
