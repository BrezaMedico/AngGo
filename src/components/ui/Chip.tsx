"use client";

import { CircleNotch } from "@phosphor-icons/react";
import React from "react";

export interface ChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
}

export function Chip({
  active = false,
  loading = false,
  leftIcon,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ChipProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-pressed={active}
      aria-busy={loading || undefined}
      className={[
        "inline-flex min-h-touch shrink-0 cursor-pointer items-center gap-1.5 rounded-chip px-3.5 py-2 text-xs font-semibold transition-colors duration-150",
        "disabled:cursor-not-allowed disabled:opacity-50",
        active
          ? "bg-terracotta text-cream hover:bg-espresso active:bg-espresso"
          : "border border-rose/80 bg-cream text-espresso hover:bg-rose/15 active:bg-rose/25",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {loading ? (
        <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
    </button>
  );
}
