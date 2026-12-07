import React from "react";

interface StopListProps {
  steps: readonly string[];
  compact?: boolean;
}

export function StopList({ steps, compact = false }: StopListProps) {
  if (steps.length === 0) return null;

  return (
    <ol className="space-y-2">
      {steps.map((step, idx) => (
        <li
          key={idx}
          className={[
            "flex items-start gap-2.5 text-xs font-medium text-ink",
            compact ? "rounded-md border border-accent/70 bg-accent/20 px-3 py-2" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-pill bg-primary text-xs font-bold text-surface tabular-nums">
            {idx + 1}
          </span>
          <span className="pt-0.5 leading-relaxed">{step}</span>
        </li>
      ))}
    </ol>
  );
}

