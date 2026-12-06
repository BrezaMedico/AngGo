"use client";

import { ArrowRight, ArrowsLeftRight, Footprints } from "@phosphor-icons/react";
import React from "react";
import type { MatchedItinerary } from "@/lib/types";
import { EtaBadge } from "./EtaBadge";

interface RouteCardProps {
  itinerary: MatchedItinerary;
  selected: boolean;
  onSelect: () => void;
}

export function RouteCard({ itinerary, selected, onSelect }: RouteCardProps) {
  const firstLeg = itinerary.legs[0];
  const secondLeg = itinerary.legs[1];
  if (!firstLeg) return null;

  const nearestVeh = firstLeg.nearestVehicle;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={[
        "flex w-full cursor-pointer flex-col gap-2.5 rounded-card border p-3.5 text-left transition-colors duration-150",
        selected
          ? "border-terracotta bg-rose/15 shadow-sm"
          : "border-rose/70 bg-cream hover:border-terracotta hover:bg-rose/10 active:bg-rose/20",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-chip bg-terracotta px-2.5 py-0.5 text-xs font-extrabold text-cream">
            {firstLeg.routeCode}
          </span>
          {secondLeg && (
            <>
              <ArrowRight
                size={14}
                weight="bold"
                className="text-terracotta"
                aria-hidden="true"
              />
              <span className="inline-flex items-center rounded-chip bg-espresso px-2.5 py-0.5 text-xs font-extrabold text-cream">
                {secondLeg.routeCode}
              </span>
            </>
          )}
          {itinerary.kind === "TRANSFER" && (
            <span className="inline-flex items-center gap-1 rounded-chip border border-rose px-2 py-0.5 text-micro font-bold text-espresso">
              <ArrowsLeftRight size={12} weight="bold" aria-hidden="true" />
              1x Transit
            </span>
          )}
        </div>

        <EtaBadge
          minutes={itinerary.totalEstimatedMinutes}
          label={`±${itinerary.totalEstimatedMinutes} mnt`}
          live={false}
          emphasis={selected ? "solid" : "soft"}
        />
      </div>

      <div>
        <p className="text-sm font-bold text-espresso">
          {secondLeg
            ? `${firstLeg.directionLabel} · Pindah di ${itinerary.transfer?.name ?? firstLeg.alightingStopName}`
            : firstLeg.directionLabel}
        </p>
        <p className="mt-0.5 text-xs font-medium text-terracotta">
          Naik di {firstLeg.boardingStopName} · Turun di{" "}
          {secondLeg ? secondLeg.alightingStopName : firstLeg.alightingStopName}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {nearestVeh ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-espresso tabular-nums">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-terracotta"
            />
            Angkot terdekat {nearestVeh.distanceAlongPolylineM} m (±
            {nearestVeh.etaMinutes} mnt)
          </span>
        ) : (
          <span className="text-xs font-medium text-terracotta">
            Memantau armada di jalur ini
          </span>
        )}

        {itinerary.needsWalkingToBoard && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-terracotta tabular-nums">
            <Footprints size={13} weight="bold" aria-hidden="true" />
            Jalan {itinerary.walkToBoardDistanceM} m
          </span>
        )}
      </div>
    </button>
  );
}
