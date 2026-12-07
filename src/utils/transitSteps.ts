import type { LatLng, MatchedItinerary, TransitAlertState } from "@/types/transit";
import { haversineLatLng } from "./geoDistance";

export function buildTripSteps(itinerary: MatchedItinerary): string[] {
  const firstLeg = itinerary.legs[0];
  if (!firstLeg) return [];

  const steps: string[] = [];
  if (itinerary.needsWalkingToBoard) {
    const walkMin = Math.max(1, Math.ceil(itinerary.walkToBoardDurationSeconds / 60));
    steps.push(
      `Jalan kaki ${itinerary.walkToBoardDistanceM} m (${walkMin} mnt) ke titik naik ${firstLeg.boardingStopName}`
    );
  }

  for (let i = 0; i < itinerary.legs.length; i += 1) {
    const leg = itinerary.legs[i]!;
    if (i === 0) {
      steps.push(
        `Naik angkot ${leg.routeCode} (${leg.directionLabel}) dari ${leg.boardingStopName}`
      );
    } else {
      steps.push(
        `Transit di ${leg.boardingStopName} → lanjut angkot ${leg.routeCode} (${leg.directionLabel})`
      );
    }
  }

  const lastLeg = itinerary.legs[itinerary.legs.length - 1]!;
  steps.push(
    itinerary.walkFromAlightDistanceM > 80
      ? `Turun di ${lastLeg.alightingStopName}, lalu jalan kaki ${itinerary.walkFromAlightDistanceM} m ke tujuan`
      : `Turun di tujuan dekat ${lastLeg.alightingStopName}`
  );
  return steps;
}

export function checkTransitProximity(
  currentPos: LatLng,
  itinerary: MatchedItinerary,
  alertRadiusM: number
): TransitAlertState | null {
  if (itinerary.kind !== "TRANSFER" || !itinerary.transfer || itinerary.legs.length < 2) {
    return null;
  }
  const nextLeg = itinerary.legs[1]!;
  const distanceM = Math.round(
    haversineLatLng(currentPos, {
      lat: itinerary.transfer.lat,
      lng: itinerary.transfer.lng,
    })
  );

  return {
    shouldAlert: distanceM <= alertRadiusM,
    distanceM,
    transferStopName: itinerary.transfer.name,
    nextRouteCode: nextLeg.routeCode,
    nextDirectionLabel: nextLeg.directionLabel,
  };
}
