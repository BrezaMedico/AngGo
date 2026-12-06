import { haversineLatLng } from "./geo";
import type { LatLng, MatchedItinerary, TransitAlertState } from "./types";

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

  if (itinerary.kind === "DIRECT" || itinerary.legs.length === 1) {
    steps.push(
      `Naik angkot ${firstLeg.routeCode} (${firstLeg.directionLabel}) dari ${firstLeg.boardingStopName}`
    );
    steps.push(`Turun di ${firstLeg.alightingStopName}`);
    return steps;
  }

  const secondLeg = itinerary.legs[1]!;
  const transferName = itinerary.transfer?.name ?? firstLeg.alightingStopName;

  steps.push(
    `Naik angkot ${firstLeg.routeCode} (${firstLeg.directionLabel}) → turun di ${transferName} → lanjut angkot ${secondLeg.routeCode} (${secondLeg.directionLabel})`
  );
  steps.push(`Turun di tujuan dekat ${secondLeg.alightingStopName}`);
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

