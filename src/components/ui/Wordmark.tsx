"use client";

import React from "react";

interface WordmarkProps {
  compact?: boolean;
}

export function Wordmark({ compact = false }: WordmarkProps) {
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="11" fill="#815B5B" />
        {/* Stylized angkot front cabin + dynamic route arc */}
        <path
          d="M8.5 23.5C8.5 18.2 11.4 12.5 18 12.5C24.6 12.5 27.5 18.2 27.5 23.5"
          stroke="#FFF8EA"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <rect
          x="10.5"
          y="15"
          width="15"
          height="9"
          rx="3"
          fill="#FFF8EA"
        />
        <rect x="12.5" y="16.8" width="11" height="4" rx="1.2" fill="#594545" />
        <circle cx="13.5" cy="25.8" r="1.7" fill="#FFF8EA" />
        <circle cx="22.5" cy="25.8" r="1.7" fill="#FFF8EA" />
        <path
          d="M11 9.2C14.5 7.4 21.5 7.4 25 9.2"
          stroke="#FFF8EA"
          strokeOpacity="0.85"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-lg font-extrabold tracking-tight text-espresso">
            Ang<span className="text-terracotta">Go</span>
          </span>
          <span className="text-micro font-semibold tracking-wide text-terracotta">
            Jabodetabek
          </span>
        </div>
      )}
    </div>
  );
}
