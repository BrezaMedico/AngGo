"use client";

import { Clock, Flask, NavigationArrow, Play, Stop, X } from "@phosphor-icons/react";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { VirtualPassengerBehavior } from "@/types/transit";
import { formatWibTime } from "@/utils/formatters";
import { getWibMinutesOfDay } from "@/utils/operatingHours";

interface TestModePanelProps {
  enabled: boolean;
  behavior: VirtualPassengerBehavior;
  speedMultiplier: number;
  wibMinutesOverride: number | null;
  hasActiveSession: boolean;
  onToggleEnabled: () => void;
  onChangeBehavior: (next: VirtualPassengerBehavior) => void;
  onChangeSpeed: (mult: number) => void;
  onChangeWibMinutes: (min: number | null) => void;
  onPlaceNearPickup: () => void;
  onPlaceFarPickup: () => void;
  onClose: () => void;
}

const CLOCK_PRESETS = [
  { label: "04.50 (Buka)", min: 4 * 60 + 50 },
  { label: "07.30 (Sibuk)", min: 7 * 60 + 30 },
  { label: "12.00 (Normal)", min: 12 * 60 },
  { label: "21.52 (Tutup)", min: 21 * 60 + 52 },
  { label: "Real-time", min: null },
] as const;

export function TestModePanel(props: TestModePanelProps) {
  const currentWib = props.wibMinutesOverride ?? getWibMinutesOfDay();

  return (
    <div className="fixed right-4 bottom-20 z-40 w-[calc(100%-2rem)] max-w-sm rounded-lg border border-ink bg-surface p-4 shadow-md lg:right-5">
      <div className="flex items-center justify-between gap-2 border-b border-accent pb-2.5">
        <div className="flex items-center gap-2">
          <Flask size={18} weight="bold" className="text-ink" aria-hidden="true" />
          <Badge tone="ink">Mode Uji</Badge>
          <span className="text-xs font-bold text-primary tabular-nums">{formatWibTime(currentWib)}</span>
        </div>
        <Button variant="secondary" size="icon" aria-label="Tutup mode uji" onClick={props.onClose}>
          <X size={16} weight="bold" aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-3 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-ink">Sumber Posisi Penumpang</span>
          <Button variant={props.enabled ? "primary" : "secondary"} size="sm" onClick={props.onToggleEnabled}>
            {props.enabled ? "Penumpang Virtual Aktif" : "Aktifkan Penumpang Virtual"}
          </Button>
        </div>

        <div className="space-y-1">
          <p className="font-bold text-primary">Kecepatan Simulasi &amp; Jam WIB</p>
          <div className="flex flex-wrap gap-1.5">
            {[1, 4, 10].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => props.onChangeSpeed(m)}
                className={[
                  "min-h-touch cursor-pointer rounded-md border px-2.5 text-xs font-bold",
                  props.speedMultiplier === m ? "border-ink bg-ink text-surface" : "border-accent bg-surface text-ink",
                ].join(" ")}
              >
                {m}x
              </button>
            ))}
            {CLOCK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => props.onChangeWibMinutes(p.min)}
                className={[
                  "min-h-touch inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 text-xs font-bold",
                  props.wibMinutesOverride === p.min ? "border-primary bg-primary text-surface" : "border-accent bg-surface text-ink",
                ].join(" ")}
              >
                <Clock size={12} weight="bold" aria-hidden="true" />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {props.enabled && (
          <div className="space-y-2 border-t border-accent pt-2.5">
            <p className="font-bold text-ink">Perilaku Penumpang Virtual (Ketuk peta untuk geser)</p>
            <div className="grid grid-cols-3 gap-1.5">
              <Button variant={props.behavior === "IDLE" ? "primary" : "secondary"} size="sm" leftIcon={<Stop size={13} weight="bold" />} onClick={() => props.onChangeBehavior("IDLE")}>
                Diam
              </Button>
              <Button variant={props.behavior === "WALK_TO_PICKUP" ? "primary" : "secondary"} size="sm" leftIcon={<Play size={13} weight="bold" />} onClick={() => props.onChangeBehavior("WALK_TO_PICKUP")}>
                Jalan 4.5km/j
              </Button>
              <Button variant={props.behavior === "BOARD_NEXT" ? "primary" : "secondary"} size="sm" leftIcon={<NavigationArrow size={13} weight="bold" />} onClick={() => props.onChangeBehavior("BOARD_NEXT")}>
                Ikut Naik
              </Button>
            </div>
            {props.hasActiveSession && (
              <div className="grid grid-cols-2 gap-1.5">
                <Button variant="secondary" size="sm" onClick={props.onPlaceNearPickup}>Taruh di Jalur (S1)</Button>
                <Button variant="secondary" size="sm" onClick={props.onPlaceFarPickup}>Taruh 420m (S2/S3)</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
