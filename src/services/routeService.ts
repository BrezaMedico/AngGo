import type { LatLng, MatchedItinerary, NearestBoardingSuggestion } from "@/types/transit";

export interface MatchRouteResponse {
  itineraries: MatchedItinerary[];
  nearestBoardingSuggestion: NearestBoardingSuggestion | null;
  transitAlertRadiusM: number;
}

export const routeService = {
  async matchRoute(
    origin: LatLng,
    destination: LatLng,
    options?: { searahOnly?: boolean; simClockSec?: number }
  ): Promise<MatchRouteResponse> {
    const res = await fetch("/api/routes/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin,
        destination,
        searahOnly: options?.searahOnly,
        simClockSec: options?.simClockSec,
      }),
    });
    const data = (await res.json()) as {
      error?: string;
      itineraries?: MatchedItinerary[];
      nearestBoardingSuggestion?: NearestBoardingSuggestion | null;
      config?: { transitAlertRadiusM?: number };
    };
    if (!res.ok) {
      throw new Error(data.error || "Gagal mencocokkan rute angkot.");
    }
    return {
      itineraries: data.itineraries ?? [],
      nearestBoardingSuggestion: data.nearestBoardingSuggestion ?? null,
      transitAlertRadiusM: data.config?.transitAlertRadiusM ?? 300,
    };
  },
};
