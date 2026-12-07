"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_CENTER } from "@/constants/transitConfig";
import { angkotService } from "@/services/angkotService";
import type { LatLng, PassengerSample } from "@/types/transit";
import { isInsideJabodetabek } from "@/utils/bezierArc";

export function useGeolocation(watchActive: boolean) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [userGpsPos, setUserGpsPos] = useState<LatLng | null>(null);
  const [accuracyM, setAccuracyM] = useState<number>(35);
  const [liveSample, setLiveSample] = useState<PassengerSample | null>(null);

  useEffect(() => {
    if (!watchActive || typeof navigator === "undefined" || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed, heading } = pos.coords;
        if (!isInsideJabodetabek(latitude, longitude)) return;
        setUserGpsPos({ lat: latitude, lng: longitude });
        setAccuracyM(Math.round(accuracy || 30));
        setLiveSample({
          lat: latitude,
          lng: longitude,
          accuracyM: accuracy || 30,
          speedMps: typeof speed === "number" && Number.isFinite(speed) ? Math.max(0, speed) : 0,
          heading: typeof heading === "number" && Number.isFinite(heading) ? heading : 0,
          timestampMs: pos.timestamp || Date.now(),
        });
      },
      () => { /* Keep last known sample */ },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [watchActive]);

  const requestCurrentLocation = useCallback(
    (onResolved: (loc: LatLng) => void, onFallback?: (fallback: LatLng) => void) => {
      const fallbackLoc: LatLng = { ...DEFAULT_CENTER };
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setGpsError("Browser ini tidak mendukung GPS. Peta dibuka di Pusat Jakarta, pilih titik awal manual.");
        onFallback?.(fallbackLoc);
        return;
      }

      setGpsLoading(true);
      setGpsError(null);
      setGpsNotice(null);

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude, accuracy, speed, heading } = pos.coords;
          if (!isInsideJabodetabek(latitude, longitude)) {
            setGpsLoading(false);
            setGpsError("Lokasi GPS di luar cakupan Jabodetabek. Peta dibuka di Pusat Jakarta, pilih titik manual.");
            onFallback?.(fallbackLoc);
            return;
          }
          setAccuracyM(Math.round(accuracy || 25));
          if (accuracy > 150) {
            setGpsNotice(`Akurasi GPS ±${Math.round(accuracy)} m. Kamu tetap bisa geser pin secara manual.`);
          }
          let label = `Lokasi Saya (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
          try {
            const resolved = await angkotService.reverseGeocode(latitude, longitude);
            if (resolved) label = resolved;
          } catch { /* Keep coordinate fallback */ }

          const loc: LatLng = { lat: latitude, lng: longitude, label };
          setUserGpsPos(loc);
          setLiveSample({
            lat: latitude,
            lng: longitude,
            accuracyM: accuracy || 25,
            speedMps: typeof speed === "number" && Number.isFinite(speed) ? Math.max(0, speed) : 0,
            heading: typeof heading === "number" && Number.isFinite(heading) ? heading : 0,
            timestampMs: Date.now(),
          });
          setGpsLoading(false);
          onResolved(loc);
        },
        (err) => {
          setGpsLoading(false);
          setGpsError(
            err.code === err.PERMISSION_DENIED
              ? "Izin lokasi ditolak. Peta dibuka di Pusat Jakarta — tentukan titik asal secara manual."
              : "Sinyal GPS gagal dibaca. Pilih titik awal melalui pencarian atau geser pin."
          );
          onFallback?.(fallbackLoc);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    },
    []
  );

  const clearGpsFeedback = useCallback(() => {
    setGpsError(null);
    setGpsNotice(null);
  }, []);

  return { gpsLoading, gpsError, gpsNotice, userGpsPos, accuracyM, liveSample, requestCurrentLocation, clearGpsFeedback };
}
