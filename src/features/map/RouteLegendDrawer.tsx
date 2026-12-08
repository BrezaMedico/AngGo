"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type {
  FleetCategory,
  PendingGeometryRoute,
  RegionsManifest,
  RouteData,
  RouteOperatingStatus,
} from "@/types/transit";
import { formatHoursRangeWib } from "@/utils/formatters";
import { getRouteOperatingStatus, getWibMinutesOfDay } from "@/utils/operatingHours";
import { PendingGeometrySection } from "./PendingGeometrySection";
import { RegionFilterChips } from "./RegionFilterChips";

interface RouteLegendDrawerProps {
  routes: readonly RouteData[];
  highlightedCode: string | null;
  wibMinutesOverride: number | null;
  manifest: RegionsManifest | null;
  pendingGeometry: readonly PendingGeometryRoute[];
  regionFilter: string;
  fleetFilter: FleetCategory | "ALL";
  onChangeRegion: (slug: string) => void;
  onChangeFleet: (cat: FleetCategory | "ALL") => void;
  onSelectCorridor: (code: string | null) => void;
  onClose: () => void;
}

const OP_LABEL: Record<RouteOperatingStatus, string> = {
  BEROPERASI: "Beroperasi",
  BELUM_BEROPERASI: "Belum beroperasi",
  SUDAH_BERHENTI: "Sudah berhenti",
};

export function RouteLegendDrawer({
  routes,
  highlightedCode,
  wibMinutesOverride,
  manifest,
  pendingGeometry,
  regionFilter,
  fleetFilter,
  onChangeRegion,
  onChangeFleet,
  onSelectCorridor,
  onClose,
}: RouteLegendDrawerProps) {
  const [query, setQuery] = useState("");
  const wibMin = wibMinutesOverride ?? getWibMinutesOfDay();

  const corridors = useMemo(() => {
    const byKey = new Map<string, RouteData>();
    for (const r of routes) {
      if (r.direction !== "OUTBOUND") continue;
      const key = `${r.regionSlug ?? "dki"}::${r.code}`;
      if (!byKey.has(key)) byKey.set(key, r);
    }
    const q = query.trim().toLowerCase();
    return [...byKey.values()].filter(
      (r) =>
        !q ||
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.area.toLowerCase().includes(q) ||
        (r.region?.toLowerCase().includes(q) ?? false) ||
        (r.fleetColorName?.toLowerCase().includes(q) ?? false) ||
        (r.operator?.toLowerCase().includes(q) ?? false)
    );
  }, [routes, query]);

  const activeBannerCode = highlightedCode?.includes("::") ? highlightedCode.split("::")[1] : highlightedCode;

  return (
    <div role="dialog" aria-modal="true" aria-label="Daftar dan legenda trayek AngGo" className="fixed inset-0 z-50 flex justify-end bg-ink/40">
      <Card className="flex h-full w-full max-w-md flex-col rounded-none border-l border-accent bg-surface p-4 shadow-md sm:rounded-l-lg">
        <div className="flex items-center justify-between gap-2 border-b border-accent pb-3">
          <div>
            <h2 className="text-h3 font-bold text-ink">Legenda &amp; Trayek Jabodetabek</h2>
            <p className="text-xs font-medium text-primary">
              Simulasi jalur nyata · GTFS Transjakarta, GIS Pemkab Bogor &amp; © OSM
            </p>
          </div>
          <Button variant="secondary" size="icon" aria-label="Tutup daftar trayek" onClick={onClose}>
            <X size={18} weight="bold" aria-hidden="true" />
          </Button>
        </div>

        <RegionFilterChips
          regionFilter={regionFilter}
          fleetFilter={fleetFilter}
          manifest={manifest}
          totalCorridors={corridors.length}
          onChangeRegion={onChangeRegion}
          onChangeFleet={onChangeFleet}
        />

        <div className="relative my-3">
          <MagnifyingGlass size={16} weight="bold" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-primary" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode (JAK.10, 09), warna, wilayah..."
            className="min-h-touch w-full rounded-md border border-accent bg-surface pr-3 pl-9 text-sm font-medium text-ink focus:border-primary focus:outline-none"
          />
        </div>

        {activeBannerCode && (
          <div className="mb-2 flex items-center justify-between rounded-md bg-accent/35 px-3 py-1.5 text-xs font-bold text-ink">
            <span>Menyorot {activeBannerCode}</span>
            <button type="button" onClick={() => onSelectCorridor(null)} className="cursor-pointer underline">
              Sembunyikan jalur
            </button>
          </div>
        )}

        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
          {corridors.map((r) => {
            const status = r.operatingHours ? getRouteOperatingStatus(r.operatingHours, wibMin) : "BEROPERASI";
            const key = `${r.regionSlug ?? "dki"}::${r.code}`;
            const active = highlightedCode === key || highlightedCode === r.code;
            const fleetLabel = r.fleetCategory === "SWASTA" ? "Swasta" : "Pemerintah";
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectCorridor(active ? null : key)}
                className={[
                  "flex w-full cursor-pointer flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors",
                  active ? "border-ink bg-accent/40" : "border-accent bg-surface hover:bg-accent/20",
                ].join(" ")}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-stretch overflow-hidden rounded-sm border border-ink/25 bg-surface text-xs font-bold tracking-tight text-ink tabular-nums">
                      <span className="w-1.5 shrink-0 bg-ink" style={r.color ? { backgroundColor: r.color } : undefined} aria-hidden="true" />
                      <span className="px-2 py-0.5">{r.code}</span>
                    </span>
                    <Badge tone={r.fleetCategory === "SWASTA" ? "accent" : "primary"}>{fleetLabel}</Badge>
                    {r.isCrossBorder && <Badge tone="ink">Lintas Batas</Badge>}
                  </div>
                  <Badge tone={status === "BEROPERASI" ? "primary" : "accent"}>{OP_LABEL[status]}</Badge>
                </div>
                <p className="text-sm font-bold text-ink">{r.name}</p>
                <p className="text-xs font-medium text-primary">
                  {r.region ?? r.area}{r.fleetColorName ? ` · ${r.fleetColorName}` : ""} ·{" "}
                  {r.operatingHours ? formatHoursRangeWib(r.operatingHours.openWib, r.operatingHours.closeWib) : "05.00–21.00 WIB"}
                </p>
                <p className="text-xs font-medium text-primary">
                  Tarif: {r.fareNote ?? "Rp 0 (Mikrotrans)"} · {r.source ?? "GTFS Transjakarta"}{r.license ? ` (${r.license})` : ""}
                </p>
              </button>
            );
          })}
          {corridors.length === 0 && (
            <p className="rounded-lg border border-accent bg-surface p-3 text-xs font-medium text-primary">
              Tidak ada trayek yang cocok dengan filter atau pencarian saat ini.
            </p>
          )}
          <PendingGeometrySection items={pendingGeometry} regionFilter={regionFilter} />
        </div>
      </Card>
    </div>
  );
}
