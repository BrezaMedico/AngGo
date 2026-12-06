import { NextResponse } from "next/server";
import { getAllRoutes } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const routes = await getAllRoutes();
  return NextResponse.json({
    routes: routes.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      area: r.area,
      direction: r.direction,
      directionLabel: r.directionLabel,
      originName: r.originName,
      destName: r.destName,
      fareIdr: r.fareIdr,
      totalLengthM: r.totalLengthM,
      polyline: r.polyline,
      waypoints: r.waypoints,
    })),
  });
}

