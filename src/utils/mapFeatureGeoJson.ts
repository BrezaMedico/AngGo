import type { LatLng, MatchedItinerary, PickupSessionState } from "@/types/transit";
import { getVehicleSpriteId } from "./angkotIcon";
import { toRad } from "./geoDistance";
import type { FeatureCollection } from "./mapGeoJson";
import type { VisibleVehicleItem } from "./vehicleVisibility";

export function buildAccuracyPolygonGeoJson(center: LatLng | null, radiusM = 35): FeatureCollection {
  if (!center) return { type: "FeatureCollection", features: [] };
  const clamped = Math.max(12, Math.min(300, radiusM));
  const cosLat = Math.max(0.2, Math.cos(toRad(center.lat)));
  const coords: number[][] = [];
  for (let i = 0; i <= 32; i += 1) {
    const a = (i / 32) * Math.PI * 2;
    const dLat = (clamped * Math.sin(a)) / 111_320;
    const dLng = (clamped * Math.cos(a)) / (111_320 * cosLat);
    coords.push([center.lng + dLng, center.lat + dLat]);
  }
  return {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [coords] } },
      { type: "Feature", properties: { isPoint: 1 }, geometry: { type: "Point", coordinates: [center.lng, center.lat] } },
    ],
  };
}

export function buildStopsGeoJson(
  origin: LatLng | null,
  destination: LatLng | null,
  itinerary: MatchedItinerary | null,
  pickupSession: PickupSessionState | null = null
): FeatureCollection {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  const leg = pickupSession
    ? pickupSession.itinerary.legs[pickupSession.activeLegIndex]
    : itinerary?.legs[0];

  if (pickupSession) {
    if (pickupSession.status === "SELESAI") {
      const arrivedPt = destination ?? leg?.alightingPoint;
      if (arrivedPt) {
        features.push({
          type: "Feature",
          properties: {
            kind: "destination",
            label: `Sampai: ${destination?.label ?? leg?.alightingStopName ?? "Tujuan"}`,
          },
          geometry: { type: "Point", coordinates: [arrivedPt.lng, arrivedPt.lat] },
        });
      }
      return { type: "FeatureCollection", features };
    }
    const isRiding = pickupSession.status === "SUDAH_NAIK" || pickupSession.status === "DI_PERJALANAN";
    if (!isRiding && leg) {
      features.push({
        type: "Feature",
        properties: {
          kind: "boarding",
          label: `Jemput ${leg.routeCode} (dari ${pickupSession.comingFromCompass})`,
        },
        geometry: { type: "Point", coordinates: [leg.boardingPoint.lng, leg.boardingPoint.lat] },
      });
      return { type: "FeatureCollection", features };
    }
    if (destination) {
      features.push({
        type: "Feature",
        properties: { kind: "destination", label: destination.label ?? "Tujuan" },
        geometry: { type: "Point", coordinates: [destination.lng, destination.lat] },
      });
    }
    for (const t of itinerary?.transfers ?? (itinerary?.transfer ? [itinerary.transfer] : [])) {
      features.push({
        type: "Feature",
        properties: { kind: "transfer", label: `Transit: ${t.name}` },
        geometry: { type: "Point", coordinates: [t.lng, t.lat] },
      });
    }
    return { type: "FeatureCollection", features };
  }

  if (origin) {
    features.push({
      type: "Feature",
      properties: { kind: "origin", label: origin.label ?? "Titik Awal" },
      geometry: { type: "Point", coordinates: [origin.lng, origin.lat] },
    });
  }
  if (destination) {
    features.push({
      type: "Feature",
      properties: { kind: "destination", label: destination.label ?? "Tujuan" },
      geometry: { type: "Point", coordinates: [destination.lng, destination.lat] },
    });
  }
  if (leg) {
    features.push({
      type: "Feature",
      properties: {
        kind: "boarding",
        label: `Titik Jemput ${leg.routeCode}`,
      },
      geometry: { type: "Point", coordinates: [leg.boardingPoint.lng, leg.boardingPoint.lat] },
    });
  }
  for (const t of itinerary?.transfers ?? (itinerary?.transfer ? [itinerary.transfer] : [])) {
    features.push({
      type: "Feature",
      properties: { kind: "transfer", label: `Transit: ${t.name}` },
      geometry: { type: "Point", coordinates: [t.lng, t.lat] },
    });
  }
  return { type: "FeatureCollection", features };
}

export function buildVehiclesGeoJson(items: readonly VisibleVehicleItem[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: items.map(({ vehicle: v, opacity, isTracked }) => ({
      type: "Feature",
      properties: {
        id: v.id,
        routeId: v.routeId,
        routeCode: v.routeCode,
        plateNumber: v.plateNumber,
        heading: v.heading,
        opacity,
        isTracked: isTracked ? 1 : 0,
        icon: isTracked ? "anggo-angkot-active" : getVehicleSpriteId(v.corridorColor),
      },
      geometry: { type: "Point", coordinates: [v.lng, v.lat] },
    })),
  };
}

export function buildTrackedHaloGeoJson(items: readonly VisibleVehicleItem[]): FeatureCollection {
  const tracked = items.find((i) => i.isTracked);
  if (!tracked) return { type: "FeatureCollection", features: [] };
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { routeCode: tracked.vehicle.routeCode },
        geometry: { type: "Point", coordinates: [tracked.vehicle.lng, tracked.vehicle.lat] },
      },
    ],
  };
}
