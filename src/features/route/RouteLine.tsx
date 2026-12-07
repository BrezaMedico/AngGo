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
          <span
            className="inline-flex items-center gap-1.5 rounded-pill bg-ink px-2.5 py-0.5 text-xs font-bold text-surface"
            style={leg.routeColor ? { backgroundColor: leg.routeColor } : undefined}
          >
            <span className="h-1.5 w-1.5 rounded-pill bg-surface" aria-hidden="true" />
            <span>{leg.routeCode}</span>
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
