import { NextResponse } from "next/server";
import { getAllRoutes, getStorageMode } from "@/services/transitRepoService";
import { getLiveVehicles } from "@/services/vehiclePositionService";

export const dynamic = "force-dynamic";

export async function GET() {
  const [storageMode, routes, vehicles] = await Promise.all([
    getStorageMode(),
    getAllRoutes(),
    getLiveVehicles(),
  ]);

  return NextResponse.json({
    status: "ok",
    storageMode,
    routeCount: routes.length,
    vehicleCount: vehicles.length,
    timestamp: new Date().toISOString(),
  });
}
