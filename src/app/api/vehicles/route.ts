import { NextResponse } from "next/server";
import { z } from "zod";
import { getLiveVehicles } from "@/lib/repository";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  routeIds: z.string().max(400).optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    routeIds: searchParams.get("routeIds") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter routeIds tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const routeIds = parsed.data.routeIds
    ? parsed.data.routeIds
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    : undefined;

  const vehicles = await getLiveVehicles(routeIds);
  return NextResponse.json({
    vehicles,
    serverTime: new Date().toISOString(),
  });
}

