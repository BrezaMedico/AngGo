"use client";

import { ArrowUp } from "@phosphor-icons/react";
import React from "react";
import { formatDistanceMeters } from "@/utils/formatters";
import type { OffscreenTrackerInfo } from "@/utils/mapOffscreen";

interface OffscreenTrackerPillProps {
  info: OffscreenTrackerInfo;
  onFocusBoth: () => void;
}

export function OffscreenTrackerPill({ info, onFocusBoth }: OffscreenTrackerPillProps) {
  return (
    <button
      type="button"
      onClick={onFocusBoth}
      aria-label={`Angkot ${info.routeCode} berada ${formatDistanceMeters(info.distanceM)} di luar layar. Ketuk untuk memusatkan peta.`}
      className="fixed top-18 right-4 z-30 inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-pill border border-primary bg-ink px-3.5 py-2 text-xs font-bold text-surface shadow-md transition-colors duration-200 hover:bg-primary lg:right-5"
    >
      <span
        className="inline-flex h-6 w-6 items-center justify-center rounded-pill bg-surface text-ink"
        style={{ transform: `rotate(${info.angleDeg}deg)` }}
        aria-hidden="true"
      >
        <ArrowUp size={14} weight="bold" />
      </span>
      <span className="tabular-nums">
        {info.routeCode} · {formatDistanceMeters(info.distanceM)}
      </span>
    </button>
  );
}

