"use client";

import { Check, MapPin, X } from "@phosphor-icons/react";
import React from "react";
import { Button } from "@/components/ui/Button";
import type { LatLng } from "@/types/transit";

interface PinPickerOverlayProps {
  centerCoord: LatLng;
  resolvedLabel: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function PinPickerOverlay({
  centerCoord,
  resolvedLabel,
  onConfirm,
  onCancel,
}: PinPickerOverlayProps) {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
        <div className="-translate-y-4 flex flex-col items-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-pill border-2 border-surface bg-ink text-surface shadow-md">
            <MapPin size={22} weight="fill" aria-hidden="true" />
          </span>
          <span className="mt-1 h-2 w-2 rounded-pill bg-ink/50" aria-hidden="true" />
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-5 z-40 mx-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-accent bg-surface p-4 shadow-md">
        <p className="text-xs font-bold text-primary">Geser peta untuk menempatkan pin</p>
        <p className="mt-0.5 truncate text-sm font-bold text-ink">
          {resolvedLabel ?? "Titik terpilih di Jabodetabek"}
        </p>
        <p className="text-xs font-medium text-primary tabular-nums">
          {centerCoord.lat.toFixed(5)}, {centerCoord.lng.toFixed(5)}
        </p>
        <div className="mt-3 flex gap-2">
          <Button
            variant="primary"
            leftIcon={<Check size={16} weight="bold" aria-hidden="true" />}
            onClick={onConfirm}
            className="flex-1"
          >
            Pakai titik ini
          </Button>
          <Button
            variant="secondary"
            leftIcon={<X size={16} weight="bold" aria-hidden="true" />}
            onClick={onCancel}
          >
            Batal
          </Button>
        </div>
      </div>
    </>
  );
}

