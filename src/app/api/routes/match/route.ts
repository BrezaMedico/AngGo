import { NextResponse } from "next/server";
import { z } from "zod";
import { getAngGoConfig } from "@/constants/routes";
import { getAllRoutes } from "@/services/transitRepoService";
import { getLiveVehicles } from "@/services/vehiclePositionService";
import { getWalkingRoute } from "@/services/walkRouteService";
import { findNearestBoardingSuggestion, matchItineraries } from "@/utils/routeMatcher";
import { buildTripSteps } from "@/utils/transitSteps";

export const dynamic = "force-dynamic";

const latLngSchema = z.object({
  lat: z.number().finite().min(-7.2).max(-5.5),
  lng: z.number().finite().min(106.0).max(107.6),
  label: z.string().trim().max(160).optional(),
});

const matchRequestSchema = z.object({
  origin: latLngSchema,
  destination: latLngSchema,
  transferRadiusM: z.number().finite().min(50).max(1000).optional(),
  walkThresholdM: z.number().finite().min(50).max(600).optional(),
  searahOnly: z.boolean().optional(),
  simClockSec: z.number().finite().positive().optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const parsed = matchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Koordinat asal atau tujuan di luar jangkauan Jabodetabek.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const baseConfig = getAngGoConfig();
  const config = {
    ...baseConfig,
    transferRadiusM: parsed.data.transferRadiusM ?? baseConfig.transferRadiusM,
    walkThresholdM: parsed.data.walkThresholdM ?? baseConfig.walkThresholdM,
  };

  const atMs = parsed.data.simClockSec ? parsed.data.simClockSec * 1000 : Date.now();
  const simClockSec = Math.round(atMs / 1000);

  const [routes, vehicles] = await Promise.all([getAllRoutes(), getLiveVehicles(undefined, atMs)]);
  const itineraries = matchItineraries({
    origin: parsed.data.origin,
    destination: parsed.data.destination,
    routes,
    vehicles,
    config,
    includeTransfersWhenDirectExists: true,
    searahOnly: parsed.data.searahOnly,
    simClockSec,
  });

  const enriched = await Promise.all(
    itineraries.map(async (item, index) => {
      const firstLeg = item.legs[0];
      if (!item.needsWalkingToBoard || !firstLeg || index > 0) return item;
      const walk = await getWalkingRoute(parsed.data.origin, firstLeg.boardingPoint);
      const updated = { ...item, walkToBoard: walk, walkToBoardDistanceM: walk.distanceM, walkToBoardDurationSeconds: walk.durationSeconds };
      updated.steps = buildTripSteps(updated);
      return updated;
    })
  );

  const nearestBoardingSuggestion =
    enriched.length === 0 ? findNearestBoardingSuggestion(parsed.data.origin, routes) : null;

  return NextResponse.json({
    itineraries: enriched,
    nearestBoardingSuggestion,
    config: {
      transferRadiusM: config.transferRadiusM,
      walkThresholdM: config.walkThresholdM,
      transitAlertRadiusM: config.transitAlertRadiusM,
    },
  });
}
