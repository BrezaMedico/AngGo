import { Clock } from "@phosphor-icons/react/dist/ssr";
import React from "react";
import { formatTimeClock } from "@/utils/formatters";

interface LastUpdatedBadgeProps {
  lastUpdatedAt: string | null;
  connectionLost?: boolean;
}

export function LastUpdatedBadge({
  lastUpdatedAt,
  connectionLost = false,
}: LastUpdatedBadgeProps) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-pill border border-accent bg-surface px-2.5 py-1 text-xs font-medium text-primary tabular-nums">
      <Clock size={13} weight="bold" aria-hidden="true" />
      <span>
        {connectionLost
          ? "Koneksi terputus"
          : `Terakhir diperbarui: ${formatTimeClock(lastUpdatedAt)}`}
      </span>
    </div>
  );
}

