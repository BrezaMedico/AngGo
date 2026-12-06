"use client";

import { CaretDown, CaretUp } from "@phosphor-icons/react";
import React, { useRef } from "react";

export type SheetSnap = "peek" | "half" | "full";

interface BottomSheetProps {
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

export function BottomSheet({
  snap,
  onChangeSnap,
  title = "Panel Rute AngGo",
  children,
}: BottomSheetProps) {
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
        "fixed inset-x-0 bottom-0 z-20 flex flex-col rounded-t-sheet border-t border-rose/80 bg-cream shadow-sheet transition-[height] duration-200 ease-out",
        "lg:top-20 lg:right-auto lg:bottom-5 lg:left-5 lg:h-auto lg:max-h-[calc(100dvh-6.25rem)] lg:w-panel lg:rounded-sheet lg:border",
        MOBILE_HEIGHT_CLASS[snap],
      ].join(" ")}
    >
      {/* Drag / button toggle bar (mobile only) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex shrink-0 items-center justify-between px-4 pt-2 pb-1 lg:hidden"
      >
        <div className="w-11" aria-hidden="true" />
        <button
          type="button"
          onClick={cycleUp}
          aria-label={
            snap === "full"
              ? "Perkecil panel rute"
              : "Perbesar panel rute"
          }
          className="inline-flex min-h-touch min-w-18 cursor-pointer flex-col items-center justify-center gap-1 rounded-full px-4"
        >
          <span className="h-1.5 w-10 rounded-full bg-rose" aria-hidden="true" />
          <span className="inline-flex items-center gap-1 text-micro font-semibold text-terracotta">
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
        <div className="w-11" aria-hidden="true" />
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pt-4">
        {children}
      </div>
    </section>
  );
}
