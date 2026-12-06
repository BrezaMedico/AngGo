"use client";

import {
  CircleNotch,
  Crosshair,
  MagnifyingGlass,
  MapPin,
  X,
} from "@phosphor-icons/react";
import React, { useEffect, useId, useRef, useState } from "react";
import type { GeocodeResult } from "@/lib/types";

interface SearchInputProps {
  label: string;
  placeholder: string;
  value: string;
  onChangeValue: (val: string) => void;
  onSelectLocation: (loc: GeocodeResult) => void;
  onUseGps?: () => void;
  gpsLoading?: boolean;
  errorText?: string | null;
  leadingTone?: "terracotta" | "espresso";
  onInputFocus?: () => void;
}

export function SearchInput({
  label,
  placeholder,
  value,
  onChangeValue,
  onSelectLocation,
  onUseGps,
  gpsLoading = false,
  errorText = null,
  leadingTone = "terracotta",
  onInputFocus,
}: SearchInputProps) {
  const inputId = useId();
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setFetchError(null);
      try {
        const params = value.trim()
          ? `?q=${encodeURIComponent(value.trim())}`
          : "";
        const res = await fetch(`/api/geocode${params}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) {
          throw new Error("Gagal mencari lokasi.");
        }
        const data = (await res.json()) as { results?: GeocodeResult[] };
        setResults(data.results ?? []);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setFetchError("Pencarian lokasi terganggu. Coba lagi.");
        }
      } finally {
        setLoading(false);
      }
    }, value.trim().length > 0 ? 350 : 0);

    return () => clearTimeout(timer);
  }, [value, open]);

  const selectItem = (item: GeocodeResult) => {
    onChangeValue(item.label);
    onSelectLocation(item);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // IME-safe Enter handling per modern web best practices
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) =>
        results.length === 0 ? -1 : (prev + 1) % results.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0
          ? -1
          : (prev - 1 + results.length) % results.length
      );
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
      <label
        htmlFor={inputId}
        className="mb-1 block text-xs font-bold tracking-wide text-espresso"
      >
        {label}
      </label>

      <div
        className={[
          "flex min-h-touch items-center gap-1.5 rounded-input border bg-cream pl-3 pr-1.5 transition-colors",
          activeError
            ? "border-espresso bg-rose/10"
            : focused
              ? "border-terracotta ring-2 ring-terracotta/25"
              : "border-rose hover:border-terracotta",
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={[
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
            leadingTone === "terracotta"
              ? "bg-terracotta text-cream"
              : "bg-espresso text-cream",
          ].join(" ")}
        >
          {leadingTone === "terracotta" ? (
            <MapPin size={13} weight="fill" />
          ) : (
            <MagnifyingGlass size={13} weight="bold" />
          )}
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
          onFocus={() => {
            setFocused(true);
            setOpen(true);
            onInputFocus?.();
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            onChangeValue(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm font-medium text-espresso placeholder:text-terracotta/80 focus:outline-none"
        />

        {loading && (
          <CircleNotch
            size={16}
            weight="bold"
            className="shrink-0 animate-spin text-terracotta"
            aria-hidden="true"
          />
        )}

        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChangeValue("");
              setOpen(true);
            }}
            aria-label={`Hapus ${label}`}
            className="inline-flex min-h-touch min-w-touch shrink-0 cursor-pointer items-center justify-center rounded-input text-terracotta hover:bg-rose/15 hover:text-espresso"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        )}

        {onUseGps && (
          <button
            type="button"
            onClick={onUseGps}
            disabled={gpsLoading}
            aria-label="Gunakan GPS perangkat"
            title="Gunakan lokasi GPS saat ini"
            className="inline-flex min-h-touch min-w-touch shrink-0 cursor-pointer items-center justify-center rounded-input bg-rose/15 text-espresso transition-colors hover:bg-terracotta hover:text-cream disabled:opacity-50"
          >
            {gpsLoading ? (
              <CircleNotch
                size={18}
                weight="bold"
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Crosshair size={18} weight="bold" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {activeError && (
        <p className="mt-1 text-xs font-semibold text-espresso" role="alert">
          {activeError}
        </p>
      )}

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`Saran lokasi ${label}`}
          className="absolute right-0 left-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-card border border-rose bg-cream p-1.5 shadow-md"
        >
          {loading && results.length === 0 ? (
            <div className="space-y-1.5 p-2">
              <div className="h-9 animate-pulse rounded-lg bg-rose/15" />
              <div className="h-9 animate-pulse rounded-lg bg-rose/15" />
            </div>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-xs font-medium text-terracotta">
              Lokasi tidak ditemukan di area Jabodetabek. Coba nama stasiun, terminal, atau jalan utama.
            </p>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(item);
                  }}
                  className={[
                    "flex min-h-touch w-full cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors",
                    isSelected
                      ? "bg-terracotta text-cream"
                      : "text-espresso hover:bg-rose/15",
                  ].join(" ")}
                >
                  <MapPin
                    size={16}
                    weight="fill"
                    aria-hidden="true"
                    className={[
                      "mt-0.5 shrink-0",
                      isSelected ? "text-cream" : "text-terracotta",
                    ].join(" ")}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {item.label}
                    </span>
                    <span
                      className={[
                        "block truncate text-xs",
                        isSelected ? "text-cream/90" : "text-terracotta",
                      ].join(" ")}
                    >
                      {item.subtitle}
                    </span>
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
