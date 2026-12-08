import React from "react";

interface BadgeProps {
  children: React.ReactNode;
  tone?: "primary" | "ink" | "accent";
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
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-bold tracking-tight tabular-nums",
        TONE_MAP[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}

