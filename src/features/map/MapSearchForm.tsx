"use client";

import { ArrowsDownUp, Crosshair, PushPin } from "@phosphor-icons/react";
import React from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { DEMO_PRESETS, type DemoPreset } from "@/constants/landmarks";
import type { GeocodeResult, LatLng } from "@/types/transit";
import { LocationSearchInput } from "./LocationSearchInput";

interface MapSearchFormProps {
  originText: string;
  destText: string;
  origin: LatLng | null;
  destination: LatLng | null;
  gpsLoading: boolean;
  gpsError: string | null;
  gpsNotice: string | null;
  matching: boolean;
  onOriginTextChange: (val: string) => void;
  onDestTextChange: (val: string) => void;
  onSelectOrigin: (loc: GeocodeResult) => void;
  onSelectDest: (loc: GeocodeResult) => void;
  onUseGps: () => void;
  onOpenPinPicker: () => void;
  onSwap: () => void;
  onSubmit: () => void;
  onSelectPreset: (preset: DemoPreset) => void;
  onInputFocus: () => void;
}

export function MapSearchForm(props: MapSearchFormProps) {
  return (
    <div className="space-y-3.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          props.onSubmit();
        }}
        className="space-y-2.5"
      >
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <LocationSearchInput
              label="Titik Awal (GPS, Cari, atau Geser Pin)"
              placeholder="Cari lokasi Jabodetabek..."
              value={props.originText}
              onChangeValue={props.onOriginTextChange}
              onSelectLocation={props.onSelectOrigin}
              onUseGps={props.onUseGps}
              gpsLoading={props.gpsLoading}
              errorText={props.gpsError}
              leadingTone="primary"
              onInputFocus={props.onInputFocus}
            />
          </div>
          <Button variant="secondary" size="icon" aria-label="Tukar titik awal dan tujuan" onClick={props.onSwap}>
            <ArrowsDownUp size={18} weight="bold" aria-hidden="true" />
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" leftIcon={<Crosshair size={15} weight="bold" />} loading={props.gpsLoading} onClick={props.onUseGps}>
            GPS Saya
          </Button>
          <Button variant="secondary" size="sm" leftIcon={<PushPin size={15} weight="bold" />} onClick={props.onOpenPinPicker}>
            Geser Pin Peta
          </Button>
        </div>

        {props.gpsNotice && (
          <p className="rounded-md border border-accent bg-accent/25 px-3 py-2 text-xs font-bold text-ink">
            {props.gpsNotice}
          </p>
        )}

        <LocationSearchInput
          label="Tujuan (Cari atau Ketuk Peta)"
          placeholder="Mau naik angkot ke mana?"
          value={props.destText}
          onChangeValue={props.onDestTextChange}
          onSelectLocation={props.onSelectDest}
          leadingTone="ink"
          onInputFocus={props.onInputFocus}
        />

        <Button
          type="submit"
          variant="primary"
          loading={props.matching}
          disabled={!props.origin || !props.destination}
          className="w-full"
        >
          Cari Rute Angkot
        </Button>
      </form>

      <div>
        <p className="mb-1.5 text-xs font-bold text-primary">Rute Populer Jabodetabek</p>
        <div className="flex flex-wrap gap-2">
          {DEMO_PRESETS.map((preset) => (
            <Chip
              key={preset.id}
              active={props.origin?.label === preset.origin.label && props.destination?.label === preset.destination.label}
              onClick={() => props.onSelectPreset(preset)}
            >
              {preset.label}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}
