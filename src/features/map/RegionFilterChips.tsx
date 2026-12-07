"use client";

import React from "react";
import { JABODETABEK_REGIONS } from "@/constants/regions";
import type { FleetCategory, RegionsManifest } from "@/types/transit";

interface RegionFilterChipsProps {
  regionFilter: string;
  fleetFilter: FleetCategory | "ALL";
  manifest: RegionsManifest | null;
  totalCorridors: number;
  onChangeRegion: (slug: string) => void;
  onChangeFleet: (cat: FleetCategory | "ALL") => void;
}

const FLEET_OPTIONS: readonly { value: FleetCategory | "ALL"; label: string }[] = [
  { value: "ALL", label: "Semua Armada" },
  { value: "PEMERINTAH", label: "Pemerintah" },
  { value: "SWASTA", label: "Swasta" },
];

export function RegionFilterChips({
  regionFilter,
  fleetFilter,
  manifest,
  totalCorridors,
  onChangeRegion,
  onChangeFleet,
}: RegionFilterChipsProps) {
  const countsBySlug = new Map<string, number>();
  for (const entry of manifest?.regions ?? []) {
    countsBySlug.set(entry.slug, entry.corridorCount);
  }
  const allCount = manifest?.totalCorridors ?? totalCorridors;

  return (
    <div className="space-y-2 pt-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Filter wilayah Jabodetabek">
        <button
          type="button"
          onClick={() => onChangeRegion("ALL")}
          aria-pressed={regionFilter === "ALL"}
          className={[
            "inline-flex min-h-touch shrink-0 cursor-pointer items-center rounded-pill border px-3 text-xs font-bold transition-colors",
            regionFilter === "ALL"
              ? "border-primary bg-primary text-surface"
              : "border-accent bg-surface text-ink hover:bg-accent/25",
          ].join(" ")}
        >
          Semua ({allCount})
        </button>
        {JABODETABEK_REGIONS.map((reg) => {
          const count = countsBySlug.get(reg.slug);
          const active = regionFilter === reg.slug;
          return (
            <button
              key={reg.slug}
              type="button"
              onClick={() => onChangeRegion(reg.slug)}
              aria-pressed={active}
              className={[
                "inline-flex min-h-touch shrink-0 cursor-pointer items-center gap-1 rounded-pill border px-3 text-xs font-bold transition-colors",
                active
                  ? "border-primary bg-primary text-surface"
                  : "border-accent bg-surface text-ink hover:bg-accent/25",
              ].join(" ")}
            >
              <span>{reg.shortLabel}</span>
              {typeof count === "number" && <span className="opacity-85">({count})</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-1.5" aria-label="Filter operator armada">
        {FLEET_OPTIONS.map((opt) => {
          const active = fleetFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeFleet(opt.value)}
              aria-pressed={active}
              className={[
                "inline-flex min-h-touch cursor-pointer items-center rounded-md border px-2.5 text-xs font-bold transition-colors",
                active
                  ? "border-ink bg-ink text-surface"
                  : "border-accent bg-surface text-ink hover:bg-accent/25",
              ].join(" ")}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

