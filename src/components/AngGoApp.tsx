"use client";

import {
  ArrowLeft,
  ArrowsDownUp,
  BellRinging,
  Compass,
  Cube,
  Footprints,
  MapTrifold,
  NavigationArrow,
  WarningCircle,
  WifiSlash,
} from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEMO_PRESETS, type DemoPreset } from "@/lib/landmarks";
import { checkTransitProximity } from "@/lib/transit-detection";
import type {
  GeocodeResult,
  LatLng,
  MatchedItinerary,
  RouteData,
  TransitAlertState,
  VehicleSnapshot,
} from "@/lib/types";
import { findNearestApproachingVehicles } from "@/lib/vehicle-eta";
import { BottomSheet, type SheetSnap } from "./ui/BottomSheet";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";
import { EtaBadge } from "./ui/EtaBadge";
import { RouteCard } from "./ui/RouteCard";
import { SearchInput } from "./ui/SearchInput";
import { type ToastItem, ToastRegion } from "./ui/Toast";
import { Wordmark } from "./ui/Wordmark";

const AngGoMap = dynamic(
  () => import("./AngGoMap").then((mod) => mod.AngGoMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-cream">
        <p className="text-sm font-semibold text-terracotta">
          Memuat peta Jabodetabek...
        </p>
      </div>
    ),
  }
);

const DEFAULT_TRANSIT_ALERT_RADIUS_M = 250;

export function AngGoApp() {
  const [routes, setRoutes] = useState<RouteData[]>([]);
  const [vehicles, setVehicles] = useState<VehicleSnapshot[]>([]);
  const [originText, setOriginText] = useState("");
  const [destText, setDestText] = useState("");
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [destination, setDestination] = useState<LatLng | null>(null);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [userGpsPos, setUserGpsPos] = useState<LatLng | null>(null);

  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [itineraries, setItineraries] = useState<MatchedItinerary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [snap, setSnap] = useState<SheetSnap>("half");
  const [is3DNav, setIs3DNav] = useState(false);
  const [cameraFollowActive, setCameraFollowActive] = useState(true);
  const [offlineTiles, setOfflineTiles] = useState(false);
  const [connectionLost, setConnectionLost] = useState(false);
  const [alertRadiusM, setAlertRadiusM] = useState(
    DEFAULT_TRANSIT_ALERT_RADIUS_M
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastAlertedItineraryRef = useRef<string | null>(null);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load route network once on mount
  useEffect(() => {
    let active = true;
    fetch("/api/routes")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("routes"))))
      .then((data: { routes?: RouteData[] }) => {
        if (active && data.routes) setRoutes(data.routes);
      })
      .catch(() => {
        if (active) setConnectionLost(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll live vehicle positions every 3 seconds
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/vehicles", { cache: "no-store" });
        if (!res.ok) throw new Error("poll");
        const data = (await res.json()) as { vehicles?: VehicleSnapshot[] };
        if (!active) return;
        if (data.vehicles) setVehicles(data.vehicles);
        setConnectionLost(false);
      } catch {
        if (active) setConnectionLost(true);
      }
    };

    poll();
    const timer = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const selectedItinerary = useMemo(
    () => itineraries.find((item) => item.id === selectedId) ?? null,
    [itineraries, selectedId]
  );

  // Refresh live nearest vehicle ETA on selected itinerary as vehicles move
  const liveSelectedItinerary = useMemo<MatchedItinerary | null>(() => {
    if (!selectedItinerary) return null;
    const routeById = new Map(routes.map((r) => [r.id, r]));
    const updatedLegs = selectedItinerary.legs.map((leg) => {
      const route = routeById.get(leg.routeId);
      if (!route) return leg;
      const approaching = findNearestApproachingVehicles(
        route,
        vehicles,
        leg.boardingDistanceAlongM
      );
      return {
        ...leg,
        nearestVehicle: approaching[0] ?? leg.nearestVehicle,
      };
    });
    return { ...selectedItinerary, legs: updatedLegs };
  }, [selectedItinerary, routes, vehicles]);

  const focusVehicleId = useMemo(() => {
    return liveSelectedItinerary?.legs[0]?.nearestVehicle?.vehicle.id ?? null;
  }, [liveSelectedItinerary]);

  // Transit proximity alert during active navigation
  const transitAlert = useMemo<TransitAlertState | null>(() => {
    if (!is3DNav || !liveSelectedItinerary) return null;
    if (liveSelectedItinerary.kind !== "TRANSFER") return null;
    const trackedVeh = vehicles.find((v) => v.id === focusVehicleId);
    const probePos: LatLng | null = userGpsPos
      ? userGpsPos
      : trackedVeh
        ? { lat: trackedVeh.lat, lng: trackedVeh.lng }
        : null;
    if (!probePos) return null;
    return checkTransitProximity(probePos, liveSelectedItinerary, alertRadiusM);
  }, [is3DNav, liveSelectedItinerary, vehicles, focusVehicleId, userGpsPos, alertRadiusM]);

  useEffect(() => {
    if (
      transitAlert?.shouldAlert &&
      liveSelectedItinerary &&
      lastAlertedItineraryRef.current !== liveSelectedItinerary.id
    ) {
      lastAlertedItineraryRef.current = liveSelectedItinerary.id;
      pushToast({
        tone: "transit",
        title: `Sebentar lagi transit di ${transitAlert.transferStopName}`,
        message: `±${transitAlert.distanceM} m lagi. Bersiap turun dan lanjut naik angkot ${transitAlert.nextRouteCode}.`,
        durationMs: 9000,
      });
    }
  }, [transitAlert, liveSelectedItinerary, pushToast]);

  // Watch device GPS when 3D navigation is active
  useEffect(() => {
    if (!is3DNav || typeof navigator === "undefined" || !navigator.geolocation) {
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserGpsPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        // Ignore watch errors once navigation started; fallback to tracked vehicle
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [is3DNav]);

  const runMatch = useCallback(
    async (orig: LatLng, dest: LatLng) => {
      setMatching(true);
      setMatchError(null);
      setHasSearched(true);
      setIs3DNav(false);
      lastAlertedItineraryRef.current = null;

      try {
        const res = await fetch("/api/routes/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ origin: orig, destination: dest }),
        });
        const data = (await res.json()) as {
          error?: string;
          itineraries?: MatchedItinerary[];
          config?: { transitAlertRadiusM?: number };
        };
        if (!res.ok) {
          throw new Error(data.error || "Gagal mencocokkan rute angkot.");
        }
        const found = data.itineraries ?? [];
        setItineraries(found);
        setSelectedId(found[0]?.id ?? null);
        if (data.config?.transitAlertRadiusM) {
          setAlertRadiusM(data.config.transitAlertRadiusM);
        }
        setSnap("half");
      } catch (err) {
        setMatchError(
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke server AngGo."
        );
        setItineraries([]);
        setSelectedId(null);
      } finally {
        setMatching(false);
      }
    },
    []
  );

  const handleUseGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Browser ini tidak mendukung GPS perangkat. Pilih lokasi manual.");
      return;
    }

    setGpsLoading(true);
    setGpsError(null);
    setGpsNotice(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (
          latitude < -7.2 ||
          latitude > -5.5 ||
          longitude < 106.0 ||
          longitude > 107.6
        ) {
          setGpsLoading(false);
          setGpsError(
            "Lokasi GPS berada di luar cakupan Jabodetabek. Pilih titik awal manual di Jabodetabek."
          );
          return;
        }

        if (accuracy > 150) {
          setGpsNotice(
            `Akurasi GPS ±${Math.round(accuracy)} m (kurang presisi). Kamu tetap bisa mengedit titik awal secara manual.`
          );
        }

        let label = `Lokasi Saya (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
        try {
          const rev = await fetch(
            `/api/geocode?lat=${latitude}&lng=${longitude}`
          );
          if (rev.ok) {
            const data = (await rev.json()) as { results?: GeocodeResult[] };
            if (data.results?.[0]) label = data.results[0].label;
          }
        } catch {
          // Keep coordinate label fallback
        }

        const loc: LatLng = { lat: latitude, lng: longitude, label };
        setUserGpsPos(loc);
        setOrigin(loc);
        setOriginText(label);
        setGpsLoading(false);
        if (destination) {
          void runMatch(loc, destination);
        }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            "Izin lokasi ditolak. Aktifkan izin lokasi atau ketik titik awal secara manual."
          );
        } else {
          setGpsError(
            "Sinyal GPS tidak terbaca. Pilih lokasi awal lewat kolom pencarian."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  }, [destination, runMatch]);

  const handleSelectPreset = (preset: DemoPreset) => {
    setGpsError(null);
    setGpsNotice(null);
    setOrigin(preset.origin);
    setOriginText(preset.origin.label);
    setDestination(preset.destination);
    setDestText(preset.destination.label);
    void runMatch(preset.origin, preset.destination);
  };

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
    setOriginText(destText);
    setDestText(originText);
    if (destination && origin) {
      void runMatch(destination, origin);
    }
  };

  const handleStart3DNav = () => {
    setIs3DNav(true);
    setCameraFollowActive(true);
    setSnap("peek");
  };

  const handleStop3DNav = () => {
    setIs3DNav(false);
    setCameraFollowActive(false);
    setSnap("half");
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-cream">
      {/* Full-screen MapLibre canvas */}
      <AngGoMap
        routes={routes}
        vehicles={vehicles}
        origin={origin}
        destination={destination}
        selectedItinerary={liveSelectedItinerary}
        is3DNav={is3DNav}
        cameraFollowActive={cameraFollowActive}
        onUserPanMap={() => setCameraFollowActive(false)}
        focusVehicleId={focusVehicleId}
        onOfflineTiles={setOfflineTiles}
      />

      {/* Top Floating Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-5 lg:pt-4">
        <div className="pointer-events-auto flex items-center gap-3 rounded-card border border-rose/70 bg-cream/95 px-3.5 py-2 shadow-sm">
          <Wordmark />
          {(connectionLost || offlineTiles) && (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded-chip bg-espresso px-2.5 py-1 text-micro font-bold text-cream"
            >
              <WifiSlash size={13} weight="bold" aria-hidden="true" />
              {connectionLost ? "Koneksi terputus" : "Peta terbatas"}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {is3DNav && !cameraFollowActive && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Compass size={16} weight="bold" aria-hidden="true" />}
              onClick={() => setCameraFollowActive(true)}
            >
              Ikuti 3D
            </Button>
          )}
          <Button
            variant={is3DNav ? "primary" : "secondary"}
            size="sm"
            aria-pressed={is3DNav}
            leftIcon={
              is3DNav ? (
                <MapTrifold size={16} weight="bold" aria-hidden="true" />
              ) : (
                <Cube size={16} weight="bold" aria-hidden="true" />
              )
            }
            onClick={() => {
              if (is3DNav) handleStop3DNav();
              else handleStart3DNav();
            }}
          >
            {is3DNav ? "Mode Peta" : "Tampilan 3D"}
          </Button>
        </div>
      </header>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />

      {/* Responsive Bottom Sheet (mobile) / Floating Left Panel (desktop) */}
      <BottomSheet snap={snap} onChangeSnap={setSnap}>
        {is3DNav && liveSelectedItinerary ? (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Kembali ke detail rute"
                  onClick={handleStop3DNav}
                >
                  <ArrowLeft size={18} weight="bold" aria-hidden="true" />
                </Button>
                <div>
                  <p className="text-xs font-bold tracking-wide text-terracotta">
                    Navigasi 3D Aktif
                  </p>
                  <h1 className="text-base font-extrabold text-espresso">
                    {liveSelectedItinerary.legs.map((l) => l.routeCode).join(" → ")}
                  </h1>
                </div>
              </div>
              <EtaBadge minutes={liveSelectedItinerary.totalEstimatedMinutes} />
            </div>

            {transitAlert?.shouldAlert && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-card bg-espresso p-3 text-cream"
              >
                <BellRinging
                  size={18}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="text-xs">
                  <p className="font-bold">
                    Sebentar lagi turun di {transitAlert.transferStopName}
                  </p>
                  <p className="mt-0.5 text-cream/90">
                    Jarak ±{transitAlert.distanceM} m · Lanjut naik angkot{" "}
                    {transitAlert.nextRouteCode}.
                  </p>
                </div>
              </div>
            )}

            <ol className="space-y-2">
              {liveSelectedItinerary.steps.map((step, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-rose/60 bg-rose/10 px-3 py-2 text-xs font-semibold text-espresso"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-terracotta text-micro font-bold text-cream tabular-nums">
                    {i + 1}
                  </span>
                  <span className="pt-0.5 leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Search & Route Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (origin && destination) {
                  void runMatch(origin, destination);
                }
              }}
              className="space-y-2.5"
            >
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <SearchInput
                    label="Titik Awal"
                    placeholder="Lokasi awal atau tekan ikon GPS"
                    value={originText}
                    onChangeValue={(v) => {
                      setOriginText(v);
                      if (!v) setOrigin(null);
                    }}
                    onSelectLocation={(loc) => {
                      setOrigin({
                        lat: loc.lat,
                        lng: loc.lng,
                        label: loc.label,
                      });
                      setGpsError(null);
                      if (destination) {
                        void runMatch(
                          { lat: loc.lat, lng: loc.lng, label: loc.label },
                          destination
                        );
                      }
                    }}
                    onUseGps={handleUseGps}
                    gpsLoading={gpsLoading}
                    errorText={gpsError}
                    leadingTone="terracotta"
                    onInputFocus={() => {
                      if (snap === "peek") setSnap("half");
                    }}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Tukar titik awal dan tujuan"
                  onClick={handleSwap}
                >
                  <ArrowsDownUp size={18} weight="bold" aria-hidden="true" />
                </Button>
              </div>

              {gpsNotice && (
                <p className="rounded-xl border border-rose/70 bg-rose/10 px-3 py-2 text-xs font-semibold text-espresso">
                  {gpsNotice}
                </p>
              )}

              <SearchInput
                label="Tujuan"
                placeholder="Mau naik angkot ke mana?"
                value={destText}
                onChangeValue={(v) => {
                  setDestText(v);
                  if (!v) setDestination(null);
                }}
                onSelectLocation={(loc) => {
                  const nextDest = {
                    lat: loc.lat,
                    lng: loc.lng,
                    label: loc.label,
                  };
                  setDestination(nextDest);
                  if (origin) {
                    void runMatch(origin, nextDest);
                  }
                }}
                leadingTone="espresso"
                onInputFocus={() => {
                  if (snap === "peek") setSnap("half");
                }}
              />

              <Button
                type="submit"
                variant="primary"
                loading={matching}
                disabled={!origin || !destination}
                className="w-full"
              >
                Cari Rute Angkot
              </Button>
            </form>

            {/* Quick demo routes for fast exploration */}
            <div>
              <p className="mb-1.5 text-xs font-bold text-terracotta">
                Rute Populer Jabodetabek
              </p>
              <div className="flex flex-wrap gap-2">
                {DEMO_PRESETS.map((preset) => (
                  <Chip
                    key={preset.id}
                    active={
                      origin?.label === preset.origin.label &&
                      destination?.label === preset.destination.label
                    }
                    onClick={() => handleSelectPreset(preset)}
                  >
                    {preset.label}
                  </Chip>
                ))}
              </div>
            </div>

            {/* Loading / Error / Empty / Results */}
            {matching && (
              <div className="space-y-2.5" aria-busy="true">
                <div className="h-24 animate-pulse rounded-card bg-rose/15" />
                <div className="h-24 animate-pulse rounded-card bg-rose/15" />
              </div>
            )}

            {matchError && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-card border border-espresso bg-rose/10 p-3.5"
              >
                <div className="flex items-start gap-2 text-xs font-semibold text-espresso">
                  <WarningCircle
                    size={18}
                    weight="fill"
                    className="shrink-0"
                    aria-hidden="true"
                  />
                  <span>{matchError}</span>
                </div>
                {origin && destination && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void runMatch(origin, destination)}
                  >
                    Coba Lagi
                  </Button>
                )}
              </div>
            )}

            {!matching && !matchError && hasSearched && itineraries.length === 0 && (
              <div className="rounded-card border border-rose bg-rose/10 p-4">
                <p className="text-sm font-bold text-espresso">
                  Belum ada rute angkot yang cocok
                </p>
                <p className="mt-1 text-xs font-medium leading-relaxed text-terracotta">
                  Cakupan saat ini melayani 9 koridor utama JakLingko (Tanah Abang, Kota Tua, Grogol, Blok M, Lebak Bulus, Tebet, Kebayoran Lama, Pasar Minggu, Gondangdia). Coba pilih salah satu rute populer di atas.
                </p>
              </div>
            )}

            {!matching && itineraries.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-espresso">
                    Pilihan Rute ({itineraries.length})
                  </h2>
                  <span className="text-xs font-semibold text-terracotta">
                    Urut waktu tercepat
                  </span>
                </div>

                {itineraries.map((item) => (
                  <RouteCard
                    key={item.id}
                    itinerary={item}
                    selected={item.id === selectedId}
                    onSelect={() => setSelectedId(item.id)}
                  />
                ))}
              </div>
            )}

            {/* Selected Route Detail Panel */}
            {!matching && liveSelectedItinerary && (
              <div className="space-y-3 border-t border-rose/50 pt-3.5">
                {liveSelectedItinerary.legs[0]?.nearestVehicle ? (
                  <div className="flex items-center justify-between gap-2 rounded-card border border-terracotta/40 bg-rose/12 px-3.5 py-2.5">
                    <div>
                      <p className="text-xs font-bold text-terracotta">
                        Angkot terdekat di jalur {liveSelectedItinerary.legs[0].routeCode}
                      </p>
                      <p className="text-sm font-extrabold text-espresso tabular-nums">
                        {liveSelectedItinerary.legs[0].nearestVehicle.vehicle.plateNumber}{" "}
                        ·{" "}
                        {liveSelectedItinerary.legs[0].nearestVehicle.distanceAlongPolylineM}{" "}
                        m lagi
                      </p>
                    </div>
                    <EtaBadge
                      minutes={
                        liveSelectedItinerary.legs[0].nearestVehicle.etaMinutes
                      }
                    />
                  </div>
                ) : (
                  liveSelectedItinerary.legs[0] && (
                    <div className="rounded-card border border-rose/70 bg-rose/10 px-3.5 py-2.5">
                      <p className="text-xs font-bold text-terracotta">
                        Armada {liveSelectedItinerary.legs[0].routeCode}
                      </p>
                      <p className="text-xs font-semibold text-espresso">
                        Menunggu armada berikutnya berangkat dari{" "}
                        {liveSelectedItinerary.legs[0].boardingStopName}.
                      </p>
                    </div>
                  )
                )}

                {liveSelectedItinerary.needsWalkingToBoard && (
                  <div className="flex items-start gap-2.5 rounded-card border border-rose/70 bg-cream px-3.5 py-2.5">
                    <Footprints
                      size={18}
                      weight="bold"
                      className="mt-0.5 shrink-0 text-terracotta"
                      aria-hidden="true"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-espresso tabular-nums">
                        Jalan kaki {liveSelectedItinerary.walkToBoardDistanceM} m (±
                        {Math.max(
                          1,
                          Math.ceil(
                            liveSelectedItinerary.walkToBoardDurationSeconds / 60
                          )
                        )}{" "}
                        mnt) ke titik naik
                      </p>
                      <p className="mt-0.5 text-terracotta">
                        Ikuti garis putus-putus di peta menuju{" "}
                        {liveSelectedItinerary.legs[0]?.boardingStopName}.
                        {liveSelectedItinerary.walkToBoard?.isFallback &&
                          " (Estimasi garis lurus)"}
                      </p>
                    </div>
                  </div>
                )}

                <ol className="space-y-1.5">
                  {liveSelectedItinerary.steps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-xs font-semibold text-espresso"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-terracotta text-micro font-bold text-cream tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5 leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>

                <Button
                  variant="primary"
                  onClick={handleStart3DNav}
                  leftIcon={
                    <NavigationArrow
                      size={18}
                      weight="fill"
                      aria-hidden="true"
                    />
                  }
                  className="w-full"
                >
                  Mulai Navigasi 3D
                </Button>
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </main>
  );
}
