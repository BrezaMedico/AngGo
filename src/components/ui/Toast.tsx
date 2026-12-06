"use client";

import { BellRinging, WarningCircle, X } from "@phosphor-icons/react";
import React, { useEffect, useRef, useState } from "react";

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  tone?: "transit" | "info";
  durationMs?: number;
}

interface ToastRegionProps {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
}

function SingleToast({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof el.showPopover === "function") {
      try {
        if (!el.matches(":popover-open")) {
          el.showPopover();
        }
      } catch {
        // Fallback when element isn't connected yet
      }
    }
  }, []);

  useEffect(() => {
    if (!toast.durationMs || paused) return;
    const timer = setTimeout(() => onDismiss(toast.id), toast.durationMs);
    return () => clearTimeout(timer);
  }, [toast.durationMs, toast.id, paused, onDismiss]);

  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live={toast.tone === "transit" ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className={[
        "anggo-toast pointer-events-auto fixed top-16 right-4 left-4 z-50 mx-auto max-w-md rounded-card shadow-md lg:top-5 lg:right-5 lg:left-auto lg:w-96",
      ].join(" ")}
    >
      <div className="flex items-start gap-3 rounded-card border border-espresso bg-espresso p-3.5 text-cream">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-terracotta text-cream"
        >
          {toast.tone === "transit" ? (
            <BellRinging size={18} weight="fill" />
          ) : (
            <WarningCircle size={18} weight="fill" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-cream">
            {toast.title}
          </p>
          <p className="mt-0.5 text-xs font-medium leading-relaxed text-cream/90">
            {toast.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label={`Tutup notifikasi: ${toast.title}`}
          className="inline-flex min-h-touch min-w-touch shrink-0 cursor-pointer items-center justify-center rounded-input text-cream hover:bg-terracotta"
        >
          <X size={18} weight="bold" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ToastRegion({ toasts, onDismiss }: ToastRegionProps) {
  return (
    <div role="region" aria-label="Notifikasi AngGo">
      {toasts.map((t) => (
        <SingleToast key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
