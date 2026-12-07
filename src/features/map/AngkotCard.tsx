"use client";

import { Footprints } from "@phosphor-icons/react";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import { RouteLine } from "@/features/route";
import type { MatchedItinerary } from "@/types/transit";
import { formatDistanceMeters, formatEtaMinutes } from "@/utils/formatters";

interface AngkotCardProps {
  itinerary: MatchedItinerary;
  selected: boolean;
  onSelect: () => void;
}

export function AngkotCard({ itinerary, selected, onSelect }: AngkotCardProps) {
  const firstLeg = itinerary.legs[0];
  const lastLeg = itinerary.legs[itinerary.legs.length - 1];
  if (!firstLeg || !lastLeg) return null;
  const nearest = firstLeg.nearestVehicle;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={[
        "flex w-full cursor-pointer flex-col gap-2 rounded-lg border p-3.5 text-left transition-colors duration-200",
        selected ? "border-primary bg-accent/35 shadow-sm" : "border-accent bg-surface hover:bg-accent/25",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <RouteLine itinerary={itinerary} />
        <Badge tone={selected ? "primary" : "accent"}>
          {formatEtaMinutes(itinerary.totalEstimatedMinutes)}
        </Badge>
      </div>

      <div>
        <p className="text-sm font-bold text-ink">
          {itinerary.legs.map((l) => l.routeName).join(" → ")}
        </p>
        <p className="mt-0.5 text-xs font-medium text-primary">
          Naik di {firstLeg.boardingStopName} · Turun di {lastLeg.alightingStopName}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-ink tabular-nums">
          {itinerary.totalFareLabel ?? "Tarif belum tersedia"}
        </span>
        {nearest ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-primary tabular-nums">
            <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-primary" />
            Angkot {formatDistanceMeters(nearest.distanceAlongPolylineM)} ({formatEtaMinutes(nearest.etaMinutes)})
          </span>
        ) : (
          <span className="font-medium text-primary">Memantau armada</span>
        )}
      </div>

      {itinerary.needsWalkingToBoard && (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-primary tabular-nums">
          <Footprints size={13} weight="bold" aria-hidden="true" />
          Jalan kaki {formatDistanceMeters(itinerary.walkToBoardDistanceM)} ke titik naik
        </span>
      )}
    </button>
  );
}
