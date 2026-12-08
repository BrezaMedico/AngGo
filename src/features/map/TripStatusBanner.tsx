"use client";

import { CheckCircle, NavigationArrow } from "@phosphor-icons/react";
import React from "react";
import type { PickupSessionState } from "@/types/transit";
import { formatDistanceMeters } from "@/utils/formatters";

interface TripStatusBannerProps {
  session: PickupSessionState;
}

export function TripStatusBanner({ session }: TripStatusBannerProps) {
  const leg = session.itinerary.legs[session.activeLegIndex];
  if (!leg) return null;

  const isRiding = session.status === "SUDAH_NAIK" || session.status === "DI_PERJALANAN";
  const isArrived = session.status === "SELESAI";

  if (isArrived) {
    return (
      <div
        role="status"
        className="fixed top-18 inset-x-3 z-30 flex items-center justify-between gap-3 rounded-md bg-[var(--color-status-ok)] px-4 py-2.5 text-surface shadow-md lg:top-4 lg:left-1/2 lg:right-auto lg:w-[27rem] lg:-translate-x-1/2"
      >
        <div className="flex items-center gap-2 text-xs font-bold">
          <CheckCircle size={18} weight="bold" aria-hidden="true" />
          <span>Sampai tujuan · {leg.alightingStopName}</span>
        </div>
      </div>
    );
  }

  if (isRiding) {
    const rideTotal = Math.max(1, leg.rideDistanceM);
    const remain = Math.max(0, Math.min(rideTotal, session.distanceToAlightM));
    const progressPct = Math.round(((rideTotal - remain) / rideTotal) * 100);
    const speedKmh = Math.round((session.trackedVehicle?.speedMps ?? 5.6) * 3.6);
    const etaMin = Math.max(1, Math.ceil((session.etaToAlightSeconds ?? 60) / 60));

    return (
      <div
        role="status"
        className="fixed top-18 inset-x-3 z-30 overflow-hidden rounded-md border border-primary bg-ink text-surface shadow-md lg:top-4 lg:left-1/2 lg:right-auto lg:w-[27rem] lg:-translate-x-1/2"
      >
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-accent">
              <NavigationArrow size={14} weight="fill" aria-hidden="true" />
              <span>DALAM PERJALANAN · {leg.routeCode}</span>
              <span className="text-surface/80">· {speedKmh} km/jam</span>
            </div>
            <p className="truncate text-sm font-bold text-surface">Turun di {leg.alightingStopName}</p>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            <p className="text-sm font-bold text-surface">±{etaMin} mnt</p>
            <p className="text-xs font-medium text-accent">{formatDistanceMeters(session.distanceToAlightM)}</p>
          </div>
        </div>
        <div className="h-1.5 w-full bg-[var(--color-route-remaining)]" aria-hidden="true">
          <div className="h-full bg-[var(--color-route-passed)] transition-[width] duration-300" style={{ width: `${progressPct}%` }} />
        </div>
      </div>
    );
  }

  const etaLabel = session.etaSeconds === null
    ? "Memantau"
    : session.etaSeconds <= 30
      ? "< 1 mnt"
      : `${Math.max(1, Math.ceil(session.etaSeconds / 60))} mnt`;

  return (
    <div
      role="status"
      className="fixed top-18 inset-x-3 z-30 flex overflow-hidden rounded-md border border-primary bg-surface text-ink shadow-md lg:top-4 lg:left-1/2 lg:right-auto lg:w-[27rem] lg:-translate-x-1/2"
    >
      <div className="w-1.5 shrink-0 bg-[var(--color-route-remaining)]" aria-hidden="true" />
      <div className="flex flex-1 items-center justify-between gap-3 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-xs font-bold text-primary">
            ANGKOT MENJEMPUT · {leg.routeCode}
            {session.trackedVehicle?.plateNumber ? ` · ${session.trackedVehicle.plateNumber}` : ""}
          </p>
          <p className="truncate text-sm font-bold text-ink">Titik jemput: {leg.boardingStopName}</p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-sm font-bold text-ink">{etaLabel}</p>
          {session.distanceToVehicleM !== null && (
            <p className="text-xs font-medium text-primary">{formatDistanceMeters(session.distanceToVehicleM)}</p>
          )}
        </div>
      </div>
    </div>
  );
}
