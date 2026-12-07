"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_CENTER } from "@/constants/transitConfig";
import { angkotService } from "@/services/angkotService";
import type { LatLng } from "@/types/transit";

export function useMapPinPicker() {
  const [open, setOpen] = useState(false);
  const [centerCoord, setCenterCoord] = useState<LatLng>({ ...DEFAULT_CENTER });
  const [resolvedLabel, setResolvedLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      void angkotService.reverseGeocode(centerCoord.lat, centerCoord.lng).then((label) => {
        if (active) {
          setResolvedLabel(label ?? `Lokasi (${centerCoord.lat.toFixed(4)}, ${centerCoord.lng.toFixed(4)})`);
        }
      });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, centerCoord.lat, centerCoord.lng]);

  const handleCenterMove = useCallback((pos: LatLng) => {
    setCenterCoord(pos);
  }, []);

  return {
    open,
    setOpen,
    centerCoord,
    resolvedLabel,
    handleCenterMove,
  };
}

