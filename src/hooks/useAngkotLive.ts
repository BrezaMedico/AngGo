"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getRegionMeta } from "@/constants/regions";
import { angkotService } from "@/services/angkotService";
import type {
  FleetCategory,
  PendingGeometryRoute,
  RegionsManifest,
  RouteData,
  VehicleSnapshot,
} from "@/types/transit";
import { buildCorridorPairs, evaluateFleetAtTime } from "@/utils/fleetSimulator";
import { getWibMinutesOfDay } from "@/utils/operatingHours";

export function useAngkotLive(
  simClockRef: React.RefObject<number>,
  wibMinutesOverride?: number | null,
  regionFilter: string = "ALL",
  fleetCategoryFilter: FleetCategory | "ALL" = "ALL"
) {
  const [allRoutes, setAllRoutes] = useState<RouteData[]>([]);
  const [manifest, setManifest] = useState<RegionsManifest | null>(null);
  const [pendingGeometry, setPendingGeometry] = useState<PendingGeometryRoute[]>([]);
  const [vehicles, setVehicles] = useState<VehicleSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionLost, setConnectionLost] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const visibleRoutes = useMemo(() => {
    const filterMeta = regionFilter !== "ALL" ? getRegionMeta(regionFilter) : undefined;
    return allRoutes.filter((r) => {
      if (regionFilter !== "ALL") {
        const matchPrimary =
          r.regionSlug === regionFilter ||
          r.region === regionFilter ||
          (filterMeta ? r.regionSlug === filterMeta.slug || r.region === filterMeta.label : false);
        const matchSecondary = filterMeta ? Boolean(r.secondaryRegions?.includes(filterMeta.label)) : false;
        if (!matchPrimary && !matchSecondary) return false;
      }
      if (fleetCategoryFilter !== "ALL" && (r.fleetCategory ?? "PEMERINTAH") !== fleetCategoryFilter) {
        return false;
      }
      return true;
    });
  }, [allRoutes, regionFilter, fleetCategoryFilter]);

  const corridorPairs = useMemo(() => buildCorridorPairs(visibleRoutes), [visibleRoutes]);

  const refreshNow = useCallback(async () => {
    try {
      const cat = await angkotService.fetchRoutesCatalog();
      setAllRoutes(cat.routes);
      setManifest(cat.manifest);
      setPendingGeometry(cat.pendingGeometry);
      setConnectionLost(false);
      setLastUpdatedAt(new Date().toISOString());
    } catch {
      setConnectionLost(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    angkotService
      .fetchRoutesCatalog()
      .then((cat) => {
        if (!active) return;
        setAllRoutes(cat.routes);
        setManifest(cat.manifest);
        setPendingGeometry(cat.pendingGeometry);
        setConnectionLost(false);
        setLastUpdatedAt(new Date().toISOString());
      })
      .catch(() => {
        if (active) setConnectionLost(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (corridorPairs.length === 0) return;
    const sync = () => {
      const clockSec = simClockRef.current || Math.floor(Date.now() / 1000);
      const wibMin = wibMinutesOverride ?? getWibMinutesOfDay();
      setVehicles(evaluateFleetAtTime(corridorPairs.slice(0, 60), clockSec, wibMin));
      setLastUpdatedAt(new Date().toISOString());
    };
    const timer = setInterval(sync, 2500);
    const immediate = setTimeout(sync, 0);
    return () => { clearInterval(timer); clearTimeout(immediate); };
  }, [corridorPairs, simClockRef, wibMinutesOverride]);

  return {
    allRoutes,
    routes: visibleRoutes,
    corridorPairs,
    manifest,
    pendingGeometry,
    vehicles,
    loading,
    connectionLost,
    lastUpdatedAt,
    refreshNow,
  };
}
