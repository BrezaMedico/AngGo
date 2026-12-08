"use client";

import { CheckCircle, Compass, Footprints, NavigationArrow, WarningCircle, X } from "@phosphor-icons/react";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { MatchedItinerary, PickupSessionState } from "@/types/transit";
import { formatDistanceMeters } from "@/utils/formatters";
import { RouteLine } from "./RouteLine";

interface PickupSessionPanelProps {
  session: PickupSessionState;
  followVehicle: boolean;
  onToggleFollow: () => void;
  onManualBoard: (boarded: boolean) => void;
  onSelectReplan: (itinerary: MatchedItinerary) => void;
  onConfirmWrongRoute: () => void;
  onChangeRoute: () => void;
  onCancel: () => void;
}

function formatCountdown(sec: number | null): string {
  if (sec === null) return "Jadwal berikutnya";
  if (sec <= 30) return "< 1 menit";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 1 ? `${m} mnt ${String(s).padStart(2, "0")} dtk` : `${s} dtk`;
}

export function PickupSessionPanel(props: PickupSessionPanelProps) {
  const { session, followVehicle } = props;
  const leg = session.itinerary.legs[session.activeLegIndex];
  if (!leg) return null;

  const isRiding = session.status === "SUDAH_NAIK" || session.status === "DI_PERJALANAN";
  const isWaiting = !isRiding && session.status !== "SELESAI";
  const rideTotal = Math.max(1, leg.rideDistanceM);
  const remainM = Math.max(0, Math.min(rideTotal, session.distanceToAlightM));
  const progressPct = Math.round(((rideTotal - remainM) / rideTotal) * 100);
  const speedKmh = Math.round((session.trackedVehicle?.speedMps ?? 5.6) * 3.6);
  const cmpClass =
    session.timingComparison.tone === "ok"
      ? "bg-[var(--color-status-ok)] text-surface"
      : session.timingComparison.tone === "warn"
        ? "bg-[var(--color-status-warn)] text-surface"
        : "bg-[var(--color-status-late)] text-surface";

  if (session.status === "SELESAI") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge tone="primary">Sampai tujuan</Badge>
            <RouteLine itinerary={session.itinerary} />
          </div>
          <Button variant="secondary" size="icon" aria-label="Tutup sesi tiba" onClick={props.onCancel}>
            <X size={16} weight="bold" aria-hidden="true" />
          </Button>
        </div>

        <div className="space-y-1.5 rounded-md border border-primary/40 bg-accent/20 p-3">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <CheckCircle size={18} weight="bold" className="shrink-0 text-[var(--color-status-ok)]" aria-hidden="true" />
            <span>Anda sudah sampai</span>
          </div>
          <p className="text-xs font-medium text-primary">Turun di {leg.alightingStopName}</p>
          {session.itinerary.walkFromAlightDistanceM > 60 && (
            <p className="text-xs font-medium text-ink">
              Lanjut jalan kaki ±{formatDistanceMeters(session.itinerary.walkFromAlightDistanceM)} ke tujuan.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="primary" onClick={props.onCancel}>
            Selesai · Cari Rute Baru
          </Button>
          <Button variant="secondary" onClick={props.onChangeRoute}>
            Cari lain
          </Button>
        </div>
      </div>
    );
  }

  if (isRiding) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge tone="ink">Di Perjalanan · {speedKmh} km/jam</Badge>
            <RouteLine itinerary={session.itinerary} />
          </div>
          <Button variant="secondary" size="icon" aria-label="Batalkan perjalanan" onClick={props.onCancel}>
            <X size={16} weight="bold" aria-hidden="true" />
          </Button>
        </div>

        <div className="space-y-2.5 rounded-md border border-primary bg-ink p-3.5 text-surface">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-accent">Turun di {leg.alightingStopName}</p>
              <p className="text-h3 font-bold text-surface tabular-nums">
                {formatDistanceMeters(session.distanceToAlightM)} · ±{Math.max(1, Math.ceil((session.etaToAlightSeconds ?? 60) / 60))} mnt lagi
              </p>
            </div>
            <span className="text-xs font-bold text-accent tabular-nums">{progressPct}%</span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-sm bg-[var(--color-route-remaining)]" aria-hidden="true">
            <div className="h-full bg-[var(--color-route-passed)] transition-[width] duration-300" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs font-medium text-surface/85">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-3 bg-[var(--color-route-passed)]" aria-hidden="true" />
              Sudah dilalui
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-3 bg-[var(--color-route-remaining)]" aria-hidden="true" />
              Belum dilalui
            </span>
          </div>
        </div>

        {session.poorGpsAccuracy && (
          <div role="status" className="flex items-center gap-2 rounded-md border border-accent bg-surface px-3 py-2 text-xs font-medium text-primary">
            <WarningCircle size={16} weight="bold" aria-hidden="true" />
            <span>Akurasi GPS rendah (&gt; 50 m). Gunakan tombol kontrol di bawah jika belum naik.</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button variant={followVehicle ? "primary" : "secondary"} leftIcon={<Compass size={16} weight="bold" aria-hidden="true" />} onClick={props.onToggleFollow}>
            {followVehicle ? "Mengikuti" : "Ikuti angkot"}
          </Button>
          <Button variant="secondary" leftIcon={<NavigationArrow size={16} weight="bold" aria-hidden="true" />} onClick={() => props.onManualBoard(false)}>
            Belum naik
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge tone="primary">Menjemput</Badge>
          <RouteLine itinerary={session.itinerary} />
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={props.onChangeRoute}>Cari lain</Button>
          <Button variant="secondary" size="icon" aria-label="Batalkan sesi" onClick={props.onCancel}>
            <X size={16} weight="bold" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {session.outsideOperatingHours && (
        <div role="status" className="rounded-md border border-accent bg-accent/25 p-3 text-xs text-ink">
          <p className="font-bold">Di luar jam operasional ({leg.routeCode})</p>
          <p className="mt-0.5 text-primary">Beroperasi kembali pukul {session.nextOpenTimeWib.replace(":", ".")} WIB.</p>
        </div>
      )}

      {isWaiting && (
        <div className="space-y-2 rounded-md border border-primary/40 bg-accent/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-primary">
                Angkot {leg.routeCode} ({session.trackedVehicle?.plateNumber ?? "Simulasi"})
              </p>
              <p className="text-h3 font-bold text-ink tabular-nums">{formatCountdown(session.etaSeconds)}</p>
              <p className="text-xs font-medium text-primary">
                {session.distanceToVehicleM !== null ? `${formatDistanceMeters(session.distanceToVehicleM)} lagi · ` : ""}
                Menuju {leg.boardingStopName}
              </p>
            </div>
            <Button variant={followVehicle ? "primary" : "secondary"} size="sm" leftIcon={<Compass size={15} weight="bold" aria-hidden="true" />} onClick={props.onToggleFollow}>
              {followVehicle ? "Mengikuti" : "Ikuti"}
            </Button>
          </div>
          <p className="text-xs font-medium text-ink">
            Datang dari arah {session.comingFromCompass}, tujuan akhir {session.towardsLabel}.
          </p>
          {session.status === "MENUJU_TITIK_JEMPUT" && (
            <div className={`flex items-center gap-2 rounded-sm px-3 py-2 text-xs font-bold tabular-nums ${cmpClass}`}>
              <Footprints size={15} weight="bold" aria-hidden="true" />
              <span>{session.timingComparison.text} · Jarak {formatDistanceMeters(session.distancePassengerToPickupM)}</span>
            </div>
          )}
        </div>
      )}

      {session.wrongRouteCandidate && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-md bg-ink p-3 text-xs text-surface">
          <div>
            <p className="font-bold">Bergerak bersama Angkot {session.wrongRouteCandidate.routeCode}?</p>
            <p className="text-surface/85">Rute berbeda dari rencana ({leg.routeCode}).</p>
          </div>
          <Button variant="secondary" size="sm" onClick={props.onConfirmWrongRoute}>Rencanakan ulang</Button>
        </div>
      )}

      {session.replanOptions.length > 0 && (session.awaitingManualChoiceAfterMiss || session.status === "TERTINGGAL") && (
        <div className="space-y-2 rounded-md border border-primary p-3">
          <p className="text-xs font-bold text-ink">
            {session.awaitingManualChoiceAfterMiss ? "Tertinggal 3x berturut-turut · Pilih opsi searah:" : "Opsi pengganti searah:"}
          </p>
          {session.replanOptions.map((opt) => (
            <button key={opt.id} type="button" onClick={() => props.onSelectReplan(opt)} className="flex min-h-touch w-full items-center justify-between rounded-sm border border-accent bg-surface px-3 py-2 text-left text-xs font-bold text-ink hover:bg-accent/35">
              <span>{opt.legs.map((l) => l.routeCode).join(" → ")}</span>
              <span>±{opt.totalEstimatedMinutes} mnt</span>
            </button>
          ))}
        </div>
      )}

      <Button variant="primary" className="w-full" leftIcon={<CheckCircle size={16} weight="bold" aria-hidden="true" />} onClick={() => props.onManualBoard(true)}>
        Saya sudah naik angkot
      </Button>
    </div>
  );
}
