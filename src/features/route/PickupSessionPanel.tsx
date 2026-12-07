"use client";

import { BellRinging, CheckCircle, Compass, Footprints, NavigationArrow, WarningCircle, X } from "@phosphor-icons/react";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { MatchedItinerary, PickupSessionState, PickupStatus } from "@/types/transit";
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

const STATUS_LABEL: Record<PickupStatus, string> = {
  MENUNGGU_DI_JALUR: "Menunggu di jalur",
  MENUJU_TITIK_JEMPUT: "Menuju titik jemput",
  SUDAH_NAIK: "Sudah naik",
  DI_PERJALANAN: "Di perjalanan",
  TERTINGGAL: "Tertinggal",
  CARI_ULANG: "Mencari angkot searah",
  SELESAI: "Sampai tujuan",
  BATAL: "Dibatalkan",
};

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

  const isWaiting = session.status === "MENUNGGU_DI_JALUR" || session.status === "MENUJU_TITIK_JEMPUT";
  const isRiding = session.status === "SUDAH_NAIK" || session.status === "DI_PERJALANAN";
  const cmpClass =
    session.timingComparison.tone === "ok"
      ? "bg-[var(--color-status-ok)] text-surface"
      : session.timingComparison.tone === "warn"
        ? "bg-[var(--color-status-warn)] text-surface"
        : "bg-[var(--color-status-late)] text-surface";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <Badge tone={isRiding ? "primary" : "ink"} live>
            {STATUS_LABEL[session.status]}
          </Badge>
          <RouteLine itinerary={session.itinerary} />
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={props.onChangeRoute}>Ganti rute</Button>
          <Button variant="secondary" size="icon" aria-label="Batalkan sesi" onClick={props.onCancel}>
            <X size={16} weight="bold" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {session.outsideOperatingHours && (
        <div role="status" className="rounded-lg border border-accent bg-accent/25 p-3 text-xs text-ink">
          <p className="font-bold">Di luar jam operasional ({leg.routeCode})</p>
          <p className="mt-0.5 text-primary">
            Armada beroperasi kembali pukul {session.nextOpenTimeWib.replace(":", ".")} WIB.
          </p>
        </div>
      )}

      {isWaiting && (
        <div className="space-y-2 rounded-lg border border-primary/40 bg-accent/25 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-primary">
                Angkot {leg.routeCode} ({session.trackedVehicle?.plateNumber ?? "Simulasi"})
              </p>
              <p className="text-h3 font-bold text-ink tabular-nums">
                {formatCountdown(session.etaSeconds)}
              </p>
              <p className="text-xs font-medium text-primary">
                {session.distanceToVehicleM !== null ? `${formatDistanceMeters(session.distanceToVehicleM)} lagi · ` : ""}
                Perkiraan
                {session.nextEtaSeconds !== null ? ` · Berikutnya: ${Math.max(1, Math.ceil(session.nextEtaSeconds / 60))} menit` : ""}
              </p>
            </div>
            <Badge tone="accent">Perkiraan</Badge>
          </div>
          <p className="text-xs font-medium text-ink">
            Angkot datang dari arah {session.comingFromCompass}, menuju {session.towardsLabel}.
          </p>
          {session.status === "MENUJU_TITIK_JEMPUT" && (
            <div className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs font-bold tabular-nums ${cmpClass}`}>
              <Footprints size={15} weight="bold" aria-hidden="true" />
              <span>{session.timingComparison.text} · Jarak {formatDistanceMeters(session.distancePassengerToPickupM)}</span>
            </div>
          )}
        </div>
      )}

      {isRiding && (
        <div className="space-y-2 rounded-lg border border-primary bg-accent/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-primary">Turun di {leg.alightingStopName}</p>
              <p className="text-h3 font-bold text-ink tabular-nums">
                {formatDistanceMeters(session.distanceToAlightM)} · ±{Math.max(1, Math.ceil((session.etaToAlightSeconds ?? 60) / 60))} mnt
              </p>
            </div>
            <Button variant={followVehicle ? "primary" : "secondary"} size="sm" leftIcon={<Compass size={15} weight="bold" aria-hidden="true" />} onClick={props.onToggleFollow}>
              {followVehicle ? "Mengikuti" : "Ikuti angkot"}
            </Button>
          </div>
        </div>
      )}

      {session.poorGpsAccuracy && (
        <div role="status" className="flex items-center gap-2 rounded-md border border-accent bg-surface px-3 py-2 text-xs font-medium text-primary">
          <WarningCircle size={16} weight="bold" aria-hidden="true" />
          <span>Akurasi GPS rendah (&gt; 50 m). Gunakan tombol manual di bawah jika sudah naik.</span>
        </div>
      )}

      {session.wrongRouteCandidate && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-lg bg-ink p-3 text-xs text-surface">
          <div>
            <p className="font-bold">Bergerak bersama Angkot {session.wrongRouteCandidate.routeCode}?</p>
            <p className="text-surface/85">Rute berbeda dari rencana ({leg.routeCode}).</p>
          </div>
          <Button variant="secondary" size="sm" onClick={props.onConfirmWrongRoute}>Rencanakan ulang</Button>
        </div>
      )}

      {session.replanOptions.length > 0 && (session.awaitingManualChoiceAfterMiss || session.status === "TERTINGGAL") && (
        <div className="space-y-2 rounded-lg border border-primary p-3">
          <p className="text-xs font-bold text-ink">
            {session.awaitingManualChoiceAfterMiss ? "Tertinggal 3x berturut-turut · Pilih opsi searah:" : "Opsi pengganti searah:"}
          </p>
          {session.replanOptions.map((opt) => (
            <button key={opt.id} type="button" onClick={() => props.onSelectReplan(opt)} className="flex min-h-touch w-full items-center justify-between rounded-md border border-accent bg-surface px-3 py-2 text-left text-xs font-bold text-ink hover:bg-accent/35">
              <span>{opt.legs.map((l) => l.routeCode).join(" → ")}</span>
              <span>±{opt.totalEstimatedMinutes} mnt</span>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant={isRiding ? "secondary" : "primary"} leftIcon={<CheckCircle size={16} weight="bold" aria-hidden="true" />} onClick={() => props.onManualBoard(true)}>
          Saya sudah naik
        </Button>
        <Button variant="secondary" leftIcon={<NavigationArrow size={16} weight="bold" aria-hidden="true" />} onClick={() => props.onManualBoard(false)}>
          Belum naik
        </Button>
      </div>

      <p className="text-xs font-medium text-primary">
        <BellRinging size={12} weight="bold" className="mr-1 inline" aria-hidden="true" />
        Posisi & waktu tiba angkot perkiraan (simulasi). GPS hanya aktif saat aplikasi dibuka dan tidak dikirim ke server.
      </p>
    </div>
  );
}

