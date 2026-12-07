import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getExcludedRoutesReport,
  getPendingGeometryRoutes,
  getRegionsManifest,
  getRoutesByRegions,
} from "@/services/transitRepoService";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  regions: z.string().max(300).optional(),
  category: z.enum(["PEMERINTAH", "SWASTA"]).optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    regions: searchParams.get("regions") ?? undefined,
    category: searchParams.get("category") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter filter trayek tidak valid." }, { status: 400 });
  }

  const regionSlugs = parsed.data.regions
    ? parsed.data.regions.split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;

  const [routes, manifest, pendingGeometry, excludedRoutes] = await Promise.all([
    getRoutesByRegions(regionSlugs, parsed.data.category),
    Promise.resolve(getRegionsManifest()),
    Promise.resolve(getPendingGeometryRoutes()),
    Promise.resolve(getExcludedRoutesReport()),
  ]);

  return NextResponse.json({
    routes,
    manifest,
    pendingGeometry,
    excludedRoutes,
  });
}
