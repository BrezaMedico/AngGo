"use client";

import { Compass, MapPin, ShieldCheck } from "@phosphor-icons/react";
import React from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Wordmark } from "@/components/ui/Wordmark";

interface LocationIntroOverlayProps {
  loading: boolean;
  onEnableLocation: () => void;
  onChooseManual: () => void;
}

export function LocationIntroOverlay({
  loading,
  onEnableLocation,
  onChooseManual,
}: LocationIntroOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="anggo-loc-intro-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
    >
      <Card className="w-full max-w-md space-y-5 p-6 shadow-md">
        <Wordmark compact />
        <div className="space-y-2">
          <h1 id="anggo-loc-intro-title" className="text-h2 font-bold text-ink">
            Izinkan lokasi agar angkot terdekat langsung terdeteksi
          </h1>
          <p className="text-sm font-medium text-primary">
            AngGo memakai posisi GPS perangkat untuk mencari koridor terdekat, menghitung jarak jalan kaki ke titik naik, dan mengenali saat kamu naik angkot.
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-accent bg-accent/25 p-3 text-xs font-medium text-ink">
          <ShieldCheck size={18} weight="bold" className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Pelacakan hanya aktif saat aplikasi dibuka. Data lokasi diproses langsung di perangkat, tidak disimpan, dan tidak dikirim ke server.
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          <Button
            variant="primary"
            loading={loading}
            onClick={onEnableLocation}
            leftIcon={<Compass size={18} weight="bold" aria-hidden="true" />}
            className="w-full"
          >
            Nyalakan lokasi
          </Button>
          <Button
            variant="secondary"
            onClick={onChooseManual}
            leftIcon={<MapPin size={18} weight="bold" aria-hidden="true" />}
            className="w-full"
          >
            Tentukan titik manual di peta
          </Button>
        </div>
      </Card>
    </div>
  );
}

