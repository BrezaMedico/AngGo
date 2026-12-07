"use client";

import { CaretDown, CaretUp } from "@phosphor-icons/react";
import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { getRegionMeta } from "@/constants/regions";
import type { PendingGeometryRoute } from "@/types/transit";

interface PendingGeometrySectionProps {
  items: readonly PendingGeometryRoute[];
  regionFilter: string;
}

export function PendingGeometrySection({ items, regionFilter }: PendingGeometrySectionProps) {
  const [open, setOpen] = useState(false);

  const visibleItems = useMemo(() => {
    if (regionFilter === "ALL") return items;
    const meta = getRegionMeta(regionFilter);
    if (!meta) return items;
    return items.filter((item) => item.region === meta.label);
  }, [items, regionFilter]);

  if (items.length === 0) return null;

  return (
    <div className="mt-3 rounded-lg border border-accent bg-accent/15 p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-touch w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-bold text-ink"
      >
        <span>
          Belum punya geometri jalan ({visibleItems.length}
          {regionFilter !== "ALL" && visibleItems.length !== items.length ? ` dari ${items.length}` : ""})
        </span>
        {open ? <CaretUp size={16} weight="bold" aria-hidden="true" /> : <CaretDown size={16} weight="bold" aria-hidden="true" />}
      </button>

      {open && (
        <div className="mt-2 space-y-2 border-t border-accent pt-2">
          <p className="text-xs font-medium text-primary">
            Trayek administratif terverifikasi berikut belum ditampilkan di peta karena koordinat jalannya belum lengkap di sumber terbuka.
          </p>
          {visibleItems.length === 0 ? (
            <p className="text-xs font-medium text-ink">Tidak ada daftar tertunda di wilayah ini.</p>
          ) : (
            visibleItems.map((item) => (
              <div key={`${item.region}-${item.code}`} className="rounded-md border border-accent bg-surface p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink">{item.code} · {item.name}</span>
                  <Badge tone="accent">{item.region}</Badge>
                </div>
                <p className="mt-1 font-medium text-primary">
                  Armada: {item.fleetColorName} · {item.sourceReference}
                </p>
                <p className="mt-0.5 text-ink/85">{item.reason}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

