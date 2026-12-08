"use client";

import { CaretDown, CaretUp } from "@phosphor-icons/react";
import React, { useRef } from "react";

export type SheetSnap = "peek" | "half" | "full";

interface MapPanelSheetProps {
  snap: SheetSnap;
  onChangeSnap: (next: SheetSnap) => void;
  title?: string;
  children: React.ReactNode;
}

const MOBILE_HEIGHT_CLASS: Record<SheetSnap, string> = {
  peek: "max-lg:h-[23dvh] max-lg:min-h-[168px]",
  half: "max-lg:h-[52dvh]",
  full: "max-lg:h-[84dvh]",
};

export function MapPanelSheet({
  snap,
  onChangeSnap,
  title = "Panel Rute AngGo",
  children,
}: MapPanelSheetProps) {
  const touchStartY = useRef<number | null>(null);

  const cycleUp = () => {
    if (snap === "peek") onChangeSnap("half");
    else if (snap === "half") onChangeSnap("full");
    else onChangeSnap("half");
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartY.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
    const delta = endY - touchStartY.current;
    touchStartY.current = null;
    if (delta < -42) {
      if (snap === "peek") onChangeSnap("half");
      else if (snap === "half") onChangeSnap("full");
    } else if (delta > 42) {
      if (snap === "full") onChangeSnap("half");
      else if (snap === "half") onChangeSnap("peek");
    }
  };

  return (
    <section
      aria-label={title}
      className={[
        "fixed inset-x-0 bottom-0 z-20 flex flex-col rounded-t-lg border-t border-accent bg-surface shadow-md transition-[height] duration-200 ease-out",
        "lg:top-20 lg:right-auto lg:bottom-auto lg:left-5 lg:h-auto lg:max-h-[calc(100dvh-6.25rem)] lg:w-panel lg:rounded-lg lg:border",
        MOBILE_HEIGHT_CLASS[snap],
      ].join(" ")}
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex shrink-0 items-center justify-center px-4 pt-2 pb-1 lg:hidden"
      >
        <button
          type="button"
          onClick={cycleUp}
          aria-label={snap === "full" ? "Perkecil panel rute" : "Perbesar panel rute"}
          className="inline-flex min-h-touch min-w-18 cursor-pointer flex-col items-center justify-center gap-1 rounded-pill px-4"
        >
          <span className="h-1.5 w-10 rounded-pill bg-accent" aria-hidden="true" />
          <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
            {snap === "full" ? (
              <>
                <CaretDown size={12} weight="bold" aria-hidden="true" />
                <span>Turunkan</span>
              </>
            ) : (
              <>
                <CaretUp size={12} weight="bold" aria-hidden="true" />
                <span>{snap === "peek" ? "Buka Panel" : "Perluas"}</span>
              </>
            )}
          </span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pt-4">
        {children}
      </div>
    </section>
  );
}

