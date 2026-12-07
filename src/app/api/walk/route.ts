import { NextResponse } from "next/server";
import { z } from "zod";
import { getWalkingRoute } from "@/services/walkRouteService";

export const dynamic = "force-dynamic";

const walkQuerySchema = z.object({
  fromLat: z.coerce.number().finite().min(-7.2).max(-5.5),
  fromLng: z.coerce.number().finite().min(106.0).max(107.6),
  toLat: z.coerce.number().finite().min(-7.2).max(-5.5),
  toLng: z.coerce.number().finite().min(106.0).max(107.6),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = walkQuerySchema.safeParse({
    fromLat: searchParams.get("fromLat"),
    fromLng: searchParams.get("fromLng"),
    toLat: searchParams.get("toLat"),
    toLng: searchParams.get("toLng"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Koordinat rute jalan kaki tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const walk = await getWalkingRoute(
    { lat: parsed.data.fromLat, lng: parsed.data.fromLng },
    { lat: parsed.data.toLat, lng: parsed.data.toLng }
  );
  return NextResponse.json({ walk });
}
