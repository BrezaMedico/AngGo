import { NextResponse } from "next/server";
import { z } from "zod";
import { getAngGoConfig } from "@/lib/config";
import { getAllRoutes, getLiveVehicles } from "@/lib/repository";
import { matchItineraries } from "@/lib/route-matching";
import { buildTripSteps } from "@/lib/transit-detection";
import { getWalkingRoute } from "@/lib/walking-route";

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
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = matchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Koordinat asal atau tujuan di luar jangkauan Jabodetabek.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const baseConfig = getAngGoConfig();
  const config = {
    ...baseConfig,
    transferRadiusM: parsed.data.transferRadiusM ?? baseConfig.transferRadiusM,
    walkThresholdM: parsed.data.walkThresholdM ?? baseConfig.walkThresholdM,
  };

  const [routes, vehicles] = await Promise.all([
    getAllRoutes(),
    getLiveVehicles(),
  ]);

  const itineraries = matchItineraries({
    origin: parsed.data.origin,
    destination: parsed.data.destination,
    routes,
    vehicles,
    config,
  });

  // Enrich itineraries that require walking > walkThresholdM with pedestrian geometry
  const enriched = await Promise.all(
    itineraries.map(async (item, index) => {
      const firstLeg = item.legs[0];
      if (!item.needsWalkingToBoard || !firstLeg || index > 2) {
        return item;
      }
      const walk = await getWalkingRoute(
        parsed.data.origin,
        firstLeg.boardingPoint
      );
      const updated = {
        ...item,
        walkToBoard: walk,
        walkToBoardDistanceM: walk.distanceM,
        walkToBoardDurationSeconds: walk.durationSeconds,
      };
      updated.steps = buildTripSteps(updated);
      return updated;
    })
  );

  return NextResponse.json({
    itineraries: enriched,
    config: {
      transferRadiusM: config.transferRadiusM,
      walkThresholdM: config.walkThresholdM,
      transitAlertRadiusM: config.transitAlertRadiusM,
    },
  });
}

