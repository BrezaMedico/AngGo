-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RouteDirection" AS ENUM ('OUTBOUND', 'INBOUND');

-- CreateEnum
CREATE TYPE "PositionSource" AS ENUM ('SIMULATION', 'GPS');

-- CreateTable
CREATE TABLE "Route" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "direction" "RouteDirection" NOT NULL,
    "directionLabel" TEXT NOT NULL,
    "originName" TEXT NOT NULL,
    "destName" TEXT NOT NULL,
    "fareIdr" INTEGER NOT NULL DEFAULT 0,
    "totalLengthM" DOUBLE PRECISION NOT NULL,
    "polyline" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteWaypoint" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "distanceAlongM" DOUBLE PRECISION NOT NULL,
    "isTransferHub" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RouteWaypoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "plateNumber" TEXT NOT NULL,
    "initialOffsetM" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "speedMps" DOUBLE PRECISION NOT NULL DEFAULT 5.8,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehiclePosition" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "heading" DOUBLE PRECISION NOT NULL,
    "speedMps" DOUBLE PRECISION NOT NULL,
    "distanceAlongM" DOUBLE PRECISION NOT NULL,
    "source" "PositionSource" NOT NULL DEFAULT 'SIMULATION',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehiclePosition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Route_code_idx" ON "Route"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Route_code_direction_key" ON "Route"("code", "direction");

-- CreateIndex
CREATE INDEX "RouteWaypoint_routeId_distanceAlongM_idx" ON "RouteWaypoint"("routeId", "distanceAlongM");

-- CreateIndex
CREATE UNIQUE INDEX "RouteWaypoint_routeId_sequence_key" ON "RouteWaypoint"("routeId", "sequence");

-- CreateIndex
CREATE INDEX "Vehicle_routeId_isActive_idx" ON "Vehicle"("routeId", "isActive");

-- CreateIndex
CREATE INDEX "VehiclePosition_vehicleId_recordedAt_idx" ON "VehiclePosition"("vehicleId", "recordedAt" DESC);

-- AddForeignKey
ALTER TABLE "RouteWaypoint" ADD CONSTRAINT "RouteWaypoint_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehiclePosition" ADD CONSTRAINT "VehiclePosition_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

