"use client";

import { useCallback, useEffect, useState } from "react";
import { angkotService } from "@/services/angkotService";
import type { GeocodeResult } from "@/types/transit";

export function useLocationSearch(query: string, open: boolean) {
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [results, setResults] = useState<GeocodeResult[]>([]);

  const fetchSuggestions = useCallback(async (q: string, signal?: AbortSignal) => {
    setLoading(true);
    setFetchError(null);
    try {
      const items = await angkotService.searchLocations(q, signal);
      setResults(items);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setFetchError("Pencarian lokasi terganggu. Coba lagi.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const delay = query.trim().length > 0 ? 350 : 0;
    const timer = setTimeout(() => {
      void fetchSuggestions(query, ctrl.signal);
    }, delay);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, open, fetchSuggestions]);

  return { loading, fetchError, results };
}

