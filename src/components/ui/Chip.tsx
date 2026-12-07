"use client";

import React from "react";
import { Spinner } from "./Spinner";

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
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
        "inline-flex min-h-touch shrink-0 cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-2 text-xs font-bold transition-colors duration-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        active
          ? "bg-primary text-surface hover:bg-ink"
          : "border border-accent bg-surface text-ink hover:bg-accent/45",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : leftIcon}
      <span>{children}</span>
    </button>
  );
}
