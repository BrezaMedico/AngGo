"use client";

import React from "react";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "md" | "sm" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  active?: boolean;
  leftIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-primary text-surface hover:bg-ink active:bg-ink shadow-sm",
  secondary: "bg-surface text-ink border border-accent hover:bg-accent/40 active:bg-accent/60",
  ghost: "bg-transparent text-ink hover:bg-accent/35 active:bg-accent/55",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-touch px-4 py-2.5 text-sm font-bold rounded-md",
  sm: "min-h-touch px-3.5 py-2 text-xs font-bold rounded-md",
  icon: "min-h-touch min-w-touch p-2.5 rounded-md",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  active = false,
  leftIcon,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      data-active={active || undefined}
      className={[
        "inline-flex cursor-pointer items-center justify-center gap-2 transition-colors duration-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        active && variant === "secondary" ? "border-primary bg-accent/50" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {loading ? <Spinner size={18} /> : leftIcon}
      {children}
    </button>
  );
}
