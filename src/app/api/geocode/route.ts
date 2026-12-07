import { NextResponse } from "next/server";
import { z } from "zod";
import { searchLocalLandmarks } from "@/constants/landmarks";
import { forwardGeocodeQuery, reverseGeocodePoint } from "@/services/geocodeService";
import { SlidingWindowLimiter } from "@/utils/rateLimit";

export const dynamic = "force-dynamic";

const clientLimiter = new SlidingWindowLimiter(40, 60 * 1000);
const forwardSchema = z.object({ q: z.string().trim().min(2).max(120) });
const reverseSchema = z.object({
  lat: z.coerce.number().finite().min(-7.2).max(-5.5),
  lng: z.coerce.number().finite().min(106.0).max(107.6),
});

export async function GET(request: Request) {
  const clientKey = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local-client";
  if (!clientLimiter.allow(clientKey)) {
    return NextResponse.json({ error: "Terlalu banyak pencarian. Tunggu sebentar." }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const qParam = searchParams.get("q");
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");

  if (latParam !== null && lngParam !== null) {
    const parsedRev = reverseSchema.safeParse({ lat: latParam, lng: lngParam });
    if (!parsedRev.success) {
      return NextResponse.json(
        { error: "Koordinat GPS di luar wilayah Jabodetabek.", issues: parsedRev.error.issues },
        { status: 400 }
      );
    }
    const item = await reverseGeocodePoint(parsedRev.data.lat, parsedRev.data.lng);
    return NextResponse.json({ results: [item] });
  }

  if (qParam !== null) {
    const parsedFwd = forwardSchema.safeParse({ q: qParam });
    if (!parsedFwd.success) {
      return NextResponse.json({ results: searchLocalLandmarks("") });
    }
    const results = await forwardGeocodeQuery(parsedFwd.data.q);
    return NextResponse.json({ results });
  }

  return NextResponse.json({ results: searchLocalLandmarks("") });
}
