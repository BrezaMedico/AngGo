"use client";

import React from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import type { MatchedItinerary, NearestBoardingSuggestion } from "@/types/transit";
import { formatDistanceMeters } from "@/utils/formatters";
import { AngkotCard } from "./AngkotCard";

interface NearbyAngkotListProps {
  loading: boolean;
  error: string | null;
  hasSearched: boolean;
  itineraries: readonly MatchedItinerary[];
  nearestSuggestion: NearestBoardingSuggestion | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRetry: () => void;
}

export function NearbyAngkotList({
  loading,
  error,
  hasSearched,
  itineraries,
  nearestSuggestion,
  selectedId,
  onSelect,
  onRetry,
}: NearbyAngkotListProps) {
  if (loading) {
    return (
      <div className="space-y-2.5" aria-busy="true">
        <div className="h-24 animate-pulse rounded-lg bg-accent/35" />
        <div className="h-24 animate-pulse rounded-lg bg-accent/35" />
      </div>
    );
  }

  if (error) return <ErrorState message={error} onRetry={onRetry} />;

  if (hasSearched && itineraries.length === 0) {
    return (
      <EmptyState
        title="Belum ada rute dalam batas maksimal 2x transit"
        description={
          nearestSuggestion
            ? `Saran titik naik terdekat: ${nearestSuggestion.stopName} (${nearestSuggestion.routeCode}, jarak ${formatDistanceMeters(nearestSuggestion.distanceM)}).`
            : "Coba ubah titik asal, geser pin ke jalan utama, atau pilih rute populer Jabodetabek."
        }
      />
    );
  }

  if (itineraries.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-ink">Pilihan Rute ({itineraries.length})</h2>
        <span className="text-xs font-medium text-primary">Urut waktu tercepat</span>
      </div>

      {itineraries.map((item) => (
        <AngkotCard
          key={item.id}
          itinerary={item}
          selected={item.id === selectedId}
          onSelect={() => onSelect(item.id)}
        />
      ))}
    </div>
  );
}
