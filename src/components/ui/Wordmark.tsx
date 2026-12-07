import Image from "next/image";
import React from "react";

interface WordmarkProps {
  compact?: boolean;
}

export function Wordmark({ compact = false }: WordmarkProps) {
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <Image
        src="/images/anggo-logo.png"
        alt="AngGo"
        width={480}
        height={121}
        unoptimized
        priority
        className={compact ? "h-6 w-auto" : "h-7 w-auto sm:h-8"}
      />
      {!compact && (
        <span className="hidden rounded-pill border border-accent bg-surface px-2 py-0.5 text-xs font-bold text-primary sm:inline-block">
          Jabodetabek
        </span>
      )}
    </div>
  );
}
