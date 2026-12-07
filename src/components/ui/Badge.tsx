import React from "react";

interface BadgeProps {
  children: React.ReactNode;
  tone?: "primary" | "ink" | "accent";
  live?: boolean;
  className?: string;
}

const TONE_MAP = {
  primary: "bg-primary text-surface",
  ink: "bg-ink text-surface",
  accent: "border border-accent bg-accent/45 text-ink",
} as const;

export function Badge({
  children,
  tone = "primary",
  live = false,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-xs font-bold tabular-nums",
        TONE_MAP[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {live && (
        <span
          aria-hidden="true"
          className={[
            "h-2 w-2 rounded-pill animate-pulse",
            tone === "accent" ? "bg-primary" : "bg-surface",
          ].join(" ")}
        />
      )}
      {children}
    </span>
  );
}

