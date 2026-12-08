"use client";

import { BellRinging, Footprints, NavigationArrow } from "@phosphor-icons/react";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { MatchedItinerary, TransitAlertState } from "@/types/transit";
import { formatDistanceMeters, formatEtaMinutes } from "@/utils/formatters";
import { RouteLine } from "./RouteLine";
import { StopList } from "./StopList";

interface NextRoutePanelProps {
  itinerary: MatchedItinerary;
  transitAlert: TransitAlertState | null;
  is3DNav: boolean;
  onStartPickup: () => void;
  onStart3DNav: () => void;
}

export function NextRoutePanel({
  itinerary,
  transitAlert,
  is3DNav,
  onStartPickup,
  onStart3DNav,
}: NextRoutePanelProps) {
  const firstLeg = itinerary.legs[0];
  if (!firstLeg) return null;

  return (
    <div className="space-y-3 border-t border-accent pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <RouteLine itinerary={itinerary} />
        <Badge tone={is3DNav ? "ink" : "primary"}>
          {formatEtaMinutes(itinerary.totalEstimatedMinutes)}
        </Badge>
      </div>

      {transitAlert?.shouldAlert && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg bg-ink p-3 text-surface">
          <BellRinging size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="text-xs">
            <p className="font-bold">Sebentar lagi turun di {transitAlert.transferStopName}</p>
            <p className="mt-0.5 text-surface/90">
              Jarak ±{transitAlert.distanceM} m · Lanjut naik angkot {transitAlert.nextRouteCode}.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-accent bg-surface px-3.5 py-2.5 text-xs">
        <div className="flex items-center justify-between font-bold text-ink">
          <span>Total perkiraan tarif</span>
          <span className="tabular-nums">{itinerary.totalFareLabel ?? "Tarif belum tersedia"}</span>
        </div>
        {itinerary.legs.some((l) => l.fare) && (
          <p className="mt-1 text-primary">
            {itinerary.legs.map((l) => `${l.routeCode}: ${l.fare?.label ?? "—"}`).join(" · ")}
          </p>
        )}
      </div>

      {itinerary.needsWalkingToBoard && (
        <div className="flex items-start gap-2.5 rounded-lg border border-accent bg-accent/20 px-3.5 py-2.5">
          <Footprints size={18} weight="bold" className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <div className="text-xs">
            <p className="font-bold text-ink tabular-nums">
              Jalan kaki {formatDistanceMeters(itinerary.walkToBoardDistanceM)} (±
              {Math.max(1, Math.ceil(itinerary.walkToBoardDurationSeconds / 60))} mnt) ke titik naik
            </p>
            <p className="mt-0.5 text-primary">
              Ikuti garis putus-putus di peta menuju {firstLeg.boardingStopName}.
              {itinerary.walkToBoard?.isFallback && " (Estimasi garis lurus)"}
            </p>
          </div>
        </div>
      )}

      <StopList steps={itinerary.steps} compact={is3DNav} />

      {!is3DNav && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            variant="primary"
            onClick={onStartPickup}
            leftIcon={<NavigationArrow size={18} weight="fill" aria-hidden="true" />}
          >
            Mulai Sesi Jemput
          </Button>
          <Button variant="secondary" onClick={onStart3DNav}>
            Lihat Mode 3D
          </Button>
        </div>
      )}
    </div>
  );
}
