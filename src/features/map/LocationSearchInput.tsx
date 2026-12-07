"use client";

import { Crosshair, MagnifyingGlass, MapPin, X } from "@phosphor-icons/react";
import React, { useEffect, useId, useRef, useState } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { useLocationSearch } from "@/hooks/useLocationSearch";
import type { GeocodeResult } from "@/types/transit";

interface LocationSearchInputProps {
  label: string;
  placeholder: string;
  value: string;
  onChangeValue: (val: string) => void;
  onSelectLocation: (loc: GeocodeResult) => void;
  onUseGps?: () => void;
  gpsLoading?: boolean;
  errorText?: string | null;
  leadingTone?: "primary" | "ink";
  onInputFocus?: () => void;
}

export function LocationSearchInput({
  label, placeholder, value, onChangeValue, onSelectLocation,
  onUseGps, gpsLoading = false, errorText = null, leadingTone = "primary", onInputFocus,
}: LocationSearchInputProps) {
  const inputId = useId();
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const { loading, fetchError, results } = useLocationSearch(value, open);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const selectItem = (item: GeocodeResult) => {
    onChangeValue(item.label);
    onSelectLocation(item);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => (results.length === 0 ? -1 : (prev + 1) % results.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (results.length === 0 ? -1 : (prev - 1 + results.length) % results.length));
    } else if (e.key === "Enter" && open && results.length > 0) {
      e.preventDefault();
      const chosen = results[activeIndex >= 0 ? activeIndex : 0];
      if (chosen) selectItem(chosen);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const activeError = errorText || fetchError;

  return (
    <div ref={containerRef} className="relative w-full">
      <label htmlFor={inputId} className="mb-1 block text-xs font-bold text-ink">{label}</label>
      <div
        className={[
          "flex min-h-touch items-center gap-1.5 rounded-md border bg-surface pl-3 pr-1.5 transition-colors duration-200",
          activeError ? "border-ink bg-accent/25" : focused ? "border-primary ring-2 ring-primary/20" : "border-accent hover:border-primary",
        ].join(" ")}
      >
        <span aria-hidden="true" className={["flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-surface", leadingTone === "primary" ? "bg-primary" : "bg-ink"].join(" ")}>
          {leadingTone === "primary" ? <MapPin size={13} weight="fill" /> : <MagnifyingGlass size={13} weight="bold" />}
        </span>
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={Boolean(activeError)}
          value={value}
          placeholder={placeholder}
          onFocus={() => { setFocused(true); setOpen(true); onInputFocus?.(); }}
          onBlur={() => setFocused(false)}
          onChange={(e) => { onChangeValue(e.target.value); setOpen(true); setActiveIndex(-1); }}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm font-medium text-ink placeholder:text-primary/80 focus:outline-none"
        />
        {loading && <Spinner size={16} />}
        {value.length > 0 && (
          <button type="button" onClick={() => { onChangeValue(""); setOpen(true); }} aria-label={`Hapus ${label}`} className="inline-flex min-h-touch min-w-touch shrink-0 cursor-pointer items-center justify-center rounded-md text-primary hover:bg-accent/35 hover:text-ink">
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        )}
        {onUseGps && (
          <button type="button" onClick={onUseGps} disabled={gpsLoading} aria-label="Gunakan GPS perangkat" title="Gunakan lokasi GPS saat ini" className="inline-flex min-h-touch min-w-touch shrink-0 cursor-pointer items-center justify-center rounded-md bg-accent/45 text-ink transition-colors duration-200 hover:bg-primary hover:text-surface disabled:opacity-50">
            {gpsLoading ? <Spinner size={18} /> : <Crosshair size={18} weight="bold" aria-hidden="true" />}
          </button>
        )}
      </div>
      {activeError && <p className="mt-1 text-xs font-bold text-ink" role="alert">{activeError}</p>}
      {open && (
        <div id={listboxId} role="listbox" aria-label={`Saran lokasi ${label}`} className="absolute right-0 left-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-lg border border-accent bg-surface p-1.5 shadow-md">
          {loading && results.length === 0 ? (
            <div className="space-y-1.5 p-2"><div className="h-9 animate-pulse rounded-sm bg-accent/35" /><div className="h-9 animate-pulse rounded-sm bg-accent/35" /></div>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-xs font-medium text-primary">Lokasi tidak ditemukan di Jabodetabek. Coba nama stasiun atau jalan utama.</p>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button key={item.id} type="button" role="option" aria-selected={isSelected} onMouseDown={(e) => { e.preventDefault(); selectItem(item); }} className={["flex min-h-touch w-full cursor-pointer items-start gap-2.5 rounded-md px-3 py-2 text-left transition-colors", isSelected ? "bg-primary text-surface" : "text-ink hover:bg-accent/35"].join(" ")}>
                  <MapPin size={16} weight="fill" aria-hidden="true" className={["mt-0.5 shrink-0", isSelected ? "text-surface" : "text-primary"].join(" ")} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{item.label}</span>
                    <span className={["block truncate text-xs", isSelected ? "text-surface/90" : "text-primary"].join(" ")}>{item.subtitle}</span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

