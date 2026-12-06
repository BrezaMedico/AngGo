"use client";

import React from "react";

interface EtaBadgeProps {
  minutes: number;
  label?: string;
  live?: boolean;
  emphasis?: "solid" | "soft";
}

export function EtaBadge({
  minutes,
  label,
  live = true,
  emphasis = "solid",
}: EtaBadgeProps) {
  const display =
    label ?? (minutes <= 1 ? "±1 mnt" : `${minutes} mnt`);

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold tabular-nums",
        emphasis === "solid"
          ? "bg-terracotta text-cream"
          : "border border-rose/70 bg-rose/12 text-espresso",
      ].join(" ")}
    >
      {live && (
        <span
          aria-hidden="true"
          className={[
            "h-2 w-2 rounded-full",
            emphasis === "solid" ? "bg-cream animate-pulse" : "bg-terracotta animate-pulse",
          ].join(" ")}
        />
      )}
      <span>{display}</span>
    </span>
  );
}
