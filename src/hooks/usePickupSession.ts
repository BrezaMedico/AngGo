"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LatLng,
  MatchedItinerary,
  PassengerSample,
  PickupNotification,
  PickupSessionState,
  RouteData,
  VirtualPassengerBehavior,
} from "@/types/transit";
import { type CorridorPair, evaluateFleetAtTime } from "@/utils/fleetSimulator";
import { getWibMinutesOfDay } from "@/utils/operatingHours";
import { applyManualBoarding, createInitialPickupSession, stepPickupSession } from "@/utils/pickupStateMachine";
import { stepVirtualPassengerSample } from "@/utils/virtualPassenger";

interface UsePickupSessionProps {
  routes: readonly RouteData[];
  corridorPairs: readonly CorridorPair[];
  simClockRef: React.RefObject<number>;
  simSpeedMultiplier: number;
  wibMinutesOverride: number | null;
  passengerOrigin: LatLng | null;
  destination: LatLng | null;
  gpsSample: PassengerSample | null;
  onNotify?: (item: PickupNotification) => void;
}

export function usePickupSession(props: UsePickupSessionProps) {
  const { routes, corridorPairs, simClockRef, simSpeedMultiplier, wibMinutesOverride, passengerOrigin, destination, gpsSample, onNotify } = props;
  const [session, setSession] = useState<PickupSessionState | null>(null);
  const [testModeEnabled, setTestModeEnabled] = useState(false);
  const [virtualBehavior, setVirtualBehavior] = useState<VirtualPassengerBehavior>("IDLE");
  const [virtualSample, setVirtualSample] = useState<PassengerSample>({
    lat: -6.1855, lng: 106.8111, accuracyM: 6, speedMps: 0, heading: 0, timestampMs: 0,
  });

  const bufferRef = useRef<PassengerSample[]>([]);
  const lastNotifiedRef = useRef<Set<string>>(new Set());
  const sessionRef = useRef<PickupSessionState | null>(null);
  const virtualSampleRef = useRef<PassengerSample>(virtualSample);
  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => { virtualSampleRef.current = virtualSample; }, [virtualSample]);

  const startSession = useCallback(
    (itinerary: MatchedItinerary, customStartPos?: LatLng) => {
      const startPos = customStartPos ?? (testModeEnabled ? { lat: virtualSample.lat, lng: virtualSample.lng } : passengerOrigin);
      if (!startPos) return;
      const wibMin = wibMinutesOverride ?? getWibMinutesOfDay();
      const created = createInitialPickupSession({
        itinerary, activeLegIndex: 0, passengerPos: startPos, routes, pairs: corridorPairs,
        simClockSec: simClockRef.current, wibMinutes: wibMin,
      });
      bufferRef.current = [];
      lastNotifiedRef.current.clear();
      setSession(created);
    },
    [testModeEnabled, virtualSample, passengerOrigin, wibMinutesOverride, routes, corridorPairs, simClockRef]
  );

  const cancelSession = useCallback(() => {
    setSession(null);
    bufferRef.current = [];
  }, []);

  const moveVirtualPassenger = useCallback((pos: LatLng) => {
    setVirtualSample({ lat: pos.lat, lng: pos.lng, accuracyM: 6, speedMps: 0, heading: 0, timestampMs: Date.now() });
  }, []);

  const manualBoard = useCallback((boarded: boolean) => {
    if (!sessionRef.current) return;
    const pos = testModeEnabled ? { lat: virtualSample.lat, lng: virtualSample.lng } : (passengerOrigin ?? sessionRef.current.itinerary.legs[0]!.boardingPoint);
    setSession(applyManualBoarding(sessionRef.current, boarded, pos, routes, corridorPairs, simClockRef.current));
  }, [testModeEnabled, virtualSample, passengerOrigin, routes, corridorPairs, simClockRef]);

  const sessionActive = Boolean(session && session.status !== "SELESAI" && session.status !== "BATAL");

  useEffect(() => {
    if (!sessionActive || !destination) return;
    const tickMs = 1000;
    const timer = setInterval(() => {
      const cur = sessionRef.current;
      if (!cur || cur.status === "SELESAI" || cur.status === "BATAL") return;

      const dtSec = Math.max(0.5, simSpeedMultiplier);
      const wibMin = wibMinutesOverride ?? getWibMinutesOfDay();
      const fleet = evaluateFleetAtTime(corridorPairs, simClockRef.current, wibMin);
      const leg = cur.itinerary.legs[cur.activeLegIndex];
      const boardedVeh = cur.trackedVehicleId ? fleet.find((v) => v.id === cur.trackedVehicleId) ?? null : null;

      let sample = gpsSample ?? {
        lat: passengerOrigin?.lat ?? leg?.boardingPoint.lat ?? -6.1855,
        lng: passengerOrigin?.lng ?? leg?.boardingPoint.lng ?? 106.8111,
        accuracyM: 18, speedMps: 0, heading: 0, timestampMs: Date.now(),
      };

      if (testModeEnabled) {
        const nextVirtual = stepVirtualPassengerSample({
          prev: virtualSampleRef.current, behavior: virtualBehavior,
          pickupPoint: leg?.boardingPoint ?? null, boardedVehicle: boardedVeh,
          dtSec, nowMs: Date.now(),
        });
        virtualSampleRef.current = nextVirtual;
        setVirtualSample(nextVirtual);
        sample = nextVirtual;
      }

      const stepped = stepPickupSession({
        session: cur, rawPassenger: sample, smoothedBuffer: bufferRef.current,
        destination, routes, pairs: corridorPairs, vehicles: fleet,
        simClockSec: simClockRef.current, wibMinutes: wibMin, dtSec, isVirtualSource: testModeEnabled,
      });
      bufferRef.current = stepped.smoothedBuffer;
      setSession(stepped.session);

      for (const n of stepped.session.notifications) {
        if (!lastNotifiedRef.current.has(n.id)) {
          lastNotifiedRef.current.add(n.id);
          if (n.vibrate && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate([180, 90, 180]);
          }
          onNotify?.(n);
        }
      }
    }, tickMs);
    return () => clearInterval(timer);
  }, [sessionActive, corridorPairs, destination, gpsSample, onNotify, passengerOrigin, routes, simClockRef, simSpeedMultiplier, testModeEnabled, virtualBehavior, wibMinutesOverride]);

  const effectivePassengerPos: LatLng | null = testModeEnabled
    ? { lat: virtualSample.lat, lng: virtualSample.lng, label: "Penumpang Uji" }
    : passengerOrigin;

  return {
    session, setSession, testModeEnabled, setTestModeEnabled, virtualBehavior, setVirtualBehavior,
    virtualSample, effectivePassengerPos, startSession, cancelSession, moveVirtualPassenger, manualBoard,
  };
}
