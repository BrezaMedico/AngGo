import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { recordVehicleGpsPosition } from "@/lib/repository";

export const dynamic = "force-dynamic";

const ingestSchema = z.object({
  vehicleId: z.string().trim().min(1).max(80),
  lat: z.number().finite().min(-7.2).max(-5.5),
  lng: z.number().finite().min(106.0).max(107.6),
  heading: z.number().finite().min(0).max(360).optional(),
  speedMps: z.number().finite().min(0).max(35).optional(),
  recordedAt: z.string().datetime().optional(),
});

function verifyBearerToken(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided || !expectedSecret) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expectedSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expectedKey = process.env.INGEST_API_KEY;
  if (!expectedKey) {
    return NextResponse.json(
      { error: "INGEST_API_KEY belum dikonfigurasi di server." },
      { status: 503 }
    );
  }

  if (!verifyBearerToken(request.headers.get("authorization"), expectedKey)) {
    return NextResponse.json(
      { error: "Autentikasi Bearer token ditolak." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = ingestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data posisi GPS tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const result = await recordVehicleGpsPosition(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json(
    { status: "accepted", vehicle: result.snapshot },
    { status: 201 }
  );
}

