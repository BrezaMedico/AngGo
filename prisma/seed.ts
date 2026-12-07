import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { samplePointAlongPolyline } from "../src/utils/polylineSample";
import type { RouteData } from "../src/types/transit";

interface GtfsJson {
  routes: RouteData[];
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "Missing DIRECT_URL or DATABASE_URL in environment. Configure .env before running db:seed."
    );
  }

  const filePath = path.resolve(
    process.cwd(),
    "src/data/mock/jabodetabek-routes.json"
  );
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as GtfsJson;

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    console.log(`Seeding ${raw.routes.length} directional routes into Neon...`);

    for (const route of raw.routes) {
      await prisma.$transaction(async (tx) => {
        await tx.route.upsert({
          where: { id: route.id },
          update: {
            code: route.code,
            name: route.name,
            area: route.area,
            direction: route.direction,
            directionLabel: route.directionLabel,
            originName: route.originName,
            destName: route.destName,
            fareIdr: route.fareIdr,
            totalLengthM: route.totalLengthM,
            polyline: route.polyline.map(([lng, lat]) => [lng, lat]),
          },
          create: {
            id: route.id,
            code: route.code,
            name: route.name,
            area: route.area,
            direction: route.direction,
            directionLabel: route.directionLabel,
            originName: route.originName,
            destName: route.destName,
            fareIdr: route.fareIdr,
            totalLengthM: route.totalLengthM,
            polyline: route.polyline.map(([lng, lat]) => [lng, lat]),
          },
        });

        await tx.routeWaypoint.deleteMany({
          where: { routeId: route.id },
        });
        await tx.routeWaypoint.createMany({
          data: route.waypoints.map((wp) => ({
            id: wp.id,
            routeId: route.id,
            sequence: wp.sequence,
            name: wp.name,
            lat: wp.lat,
            lng: wp.lng,
            distanceAlongM: wp.distanceAlongM,
            isTransferHub: wp.isTransferHub,
          })),
        });

        for (const v of route.vehicles) {
          await tx.vehicle.upsert({
            where: { id: v.id },
            update: {
              routeId: route.id,
              code: v.code,
              plateNumber: v.plateNumber,
              initialOffsetM: v.initialOffsetM,
              speedMps: v.speedMps,
              isActive: true,
            },
            create: {
              id: v.id,
              routeId: route.id,
              code: v.code,
              plateNumber: v.plateNumber,
              initialOffsetM: v.initialOffsetM,
              speedMps: v.speedMps,
              isActive: true,
            },
          });

          const existingPos = await tx.vehiclePosition.count({
            where: { vehicleId: v.id },
          });
          if (existingPos === 0) {
            const pt = samplePointAlongPolyline(route.polyline, v.initialOffsetM);
            await tx.vehiclePosition.create({
              data: {
                vehicleId: v.id,
                lat: pt.lat,
                lng: pt.lng,
                heading: pt.bearing,
                speedMps: v.speedMps,
                distanceAlongM: v.initialOffsetM,
                source: "SIMULATION",
              },
            });
          }
        }
      });
    }

    console.log("Seed completed successfully.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

