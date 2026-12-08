import { ArrowRight, ArrowsLeftRight } from "@phosphor-icons/react/dist/ssr";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import type { MatchedItinerary } from "@/types/transit";

interface RouteLineProps {
  itinerary: MatchedItinerary;
}

export function RouteLine({ itinerary }: RouteLineProps) {
  if (itinerary.legs.length === 0) return null;
  const transfers = itinerary.transferCount ?? Math.max(0, itinerary.legs.length - 1);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {itinerary.legs.map((leg, idx) => (
        <React.Fragment key={`${leg.routeId}-${idx}`}>
          {idx > 0 && <ArrowRight size={14} weight="bold" className="text-primary" aria-hidden="true" />}
          <span className="inline-flex items-stretch overflow-hidden rounded-sm border border-ink/25 bg-surface text-xs font-bold tracking-tight text-ink tabular-nums">
            <span
              className="w-1.5 shrink-0 bg-ink"
              style={leg.routeColor ? { backgroundColor: leg.routeColor } : undefined}
              aria-hidden="true"
            />
            <span className="px-2 py-0.5">{leg.routeCode}</span>
          </span>
        </React.Fragment>
      ))}
      {transfers > 0 && (
        <Badge tone="accent">
          <ArrowsLeftRight size={12} weight="bold" aria-hidden="true" />
          <span>{transfers}x Transit</span>
        </Badge>
      )}
    </div>
  );
}
