"use client";

import type React from "react";
import { useCallback, useMemo, useState } from "react";
import type { DemoPreset } from "@/constants/landmarks";
import { routeService } from "@/services/routeService";
import type { LatLng, MatchedItinerary, NearestBoardingSuggestion, RouteData, TransitAlertState, VehicleSnapshot } from "@/types/transit";
import { buildCorridorPairs, findApproachingFromSimulator } from "@/utils/fleetSimulator";
import { getWibMinutesOfDay } from "@/utils/operatingHours";
import { checkTransitProximity } from "@/utils/transitSteps";
import { findNearestApproachingVehicles } from "@/utils/vehicleEta";

export function useNextRoute(
  routes: readonly RouteData[],
  vehicles: readonly VehicleSnapshot[],
  userGpsPos: LatLng | null,
  is3DNav: boolean,
  simClockRef?: React.RefObject<number>
) {
  const [originText, setOriginText] = useState("");
  const [destText, setDestText] = useState("");
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [destination, setDestination] = useState<LatLng | null>(null);
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [itineraries, setItineraries] = useState<MatchedItinerary[]>([]);
  const [nearestSuggestion, setNearestSuggestion] = useState<NearestBoardingSuggestion | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [alertRadiusM, setAlertRadiusM] = useState(300);

  const runMatch = useCallback(async (orig: LatLng, dest: LatLng): Promise<MatchedItinerary | null> => {
    setMatching(true);
    setMatchError(null);
    setHasSearched(true);
    try {
      const clockSec = simClockRef?.current || Math.floor(Date.now() / 1000);
      const { itineraries: found, nearestBoardingSuggestion, transitAlertRadiusM } =
        await routeService.matchRoute(orig, dest, { simClockSec: clockSec });
      setItineraries(found);
      setNearestSuggestion(nearestBoardingSuggestion);
      setSelectedId(found[0]?.id ?? null);
      setAlertRadiusM(transitAlertRadiusM);
      return found[0] ?? null;
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : "Tidak dapat terhubung ke server AngGo.");
      setItineraries([]);
      setNearestSuggestion(null);
      setSelectedId(null);
      return null;
    } finally {
      setMatching(false);
    }
  }, [simClockRef]);

  const pairs = useMemo(() => buildCorridorPairs(routes), [routes]);

  const liveItineraries = useMemo<MatchedItinerary[]>(() => {
    if (itineraries.length === 0 || routes.length === 0) return itineraries;
    const routeById = new Map(routes.map((r) => [r.id, r]));
    const pairByRouteId = new Map<string, ReturnType<typeof buildCorridorPairs>[number]>();
    for (const p of pairs) {
      pairByRouteId.set(p.outbound.id, p);
      pairByRouteId.set(p.inbound.id, p);
    }
    const simClockSec = vehicles[0]?.recordedAt ? Math.floor(new Date(vehicles[0].recordedAt).getTime() / 1000) : 0;
    const wibMin = simClockSec > 0 ? getWibMinutesOfDay(simClockSec * 1000) : 12 * 60;
    return itineraries.map((item) => ({
      ...item,
      legs: item.legs.map((leg) => {
        const route = routeById.get(leg.routeId);
        const pair = pairByRouteId.get(leg.routeId);
        if (!route) return leg;
        const simApproaching = pair && simClockSec > 0
          ? findApproachingFromSimulator(pair, leg.routeId, leg.boardingDistanceAlongM, simClockSec, wibMin, 0)
          : [];
        const approaching = findNearestApproachingVehicles(route, vehicles, leg.boardingDistanceAlongM);
        return { ...leg, nearestVehicle: approaching[0] ?? simApproaching[0] ?? leg.nearestVehicle };
      }),
    }));
  }, [itineraries, routes, pairs, vehicles]);

  const liveSelectedItinerary = useMemo(
    () => liveItineraries.find((item) => item.id === selectedId) ?? null,
    [liveItineraries, selectedId]
  );

  const focusVehicleId = liveSelectedItinerary?.legs[0]?.nearestVehicle?.vehicle.id ?? null;

  const transitAlert = useMemo<TransitAlertState | null>(() => {
    if (!is3DNav || !liveSelectedItinerary || liveSelectedItinerary.kind !== "TRANSFER") return null;
    const trackedVeh = vehicles.find((v) => v.id === focusVehicleId);
    const probePos = userGpsPos ?? (trackedVeh ? { lat: trackedVeh.lat, lng: trackedVeh.lng } : null);
    return probePos ? checkTransitProximity(probePos, liveSelectedItinerary, alertRadiusM) : null;
  }, [is3DNav, liveSelectedItinerary, vehicles, focusVehicleId, userGpsPos, alertRadiusM]);

  const selectPreset = useCallback((preset: DemoPreset): Promise<MatchedItinerary | null> => {
    setOrigin(preset.origin);
    setOriginText(preset.origin.label);
    setDestination(preset.destination);
    setDestText(preset.destination.label);
    return runMatch(preset.origin, preset.destination);
  }, [runMatch]);

  const swapEndpoints = useCallback((): Promise<MatchedItinerary | null> => {
    setOrigin(destination);
    setDestination(origin);
    setOriginText(destText);
    setDestText(originText);
    if (destination && origin) return runMatch(destination, origin);
    return Promise.resolve(null);
  }, [origin, destination, originText, destText, runMatch]);

  const clearSelection = useCallback(() => {
    setSelectedId(null);
  }, []);

  return {
    originText, setOriginText, destText, setDestText, origin, setOrigin,
    destination, setDestination, matching, matchError, hasSearched,
    itineraries: liveItineraries, nearestSuggestion, selectedId, setSelectedId, liveSelectedItinerary,
    focusVehicleId, transitAlert, runMatch, selectPreset, swapEndpoints, clearSelection,
  };
}
