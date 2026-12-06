"use client";

import { CircleNotch } from "@phosphor-icons/react";
import React from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "md" | "sm" | "icon";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  active?: boolean;
  leftIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-terracotta text-cream hover:bg-espresso active:bg-espresso active:scale-[0.98] shadow-sm",
  secondary:
    "bg-cream text-espresso border border-rose hover:bg-rose/15 active:bg-rose/25",
  ghost:
    "bg-transparent text-espresso hover:bg-rose/15 active:bg-rose/25",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-touch px-4 py-2.5 text-sm font-semibold rounded-input",
  sm: "min-h-touch px-3 py-2 text-xs font-semibold rounded-input",
  icon: "min-h-touch min-w-touch p-2.5 rounded-input",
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
        "inline-flex cursor-pointer items-center justify-center gap-2 transition-[background-color,border-color,transform,opacity] duration-150",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        active && variant === "secondary" ? "border-terracotta bg-rose/20" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {loading ? (
        <CircleNotch
          size={18}
          weight="bold"
          className="animate-spin"
          aria-hidden="true"
        />
      ) : (
        leftIcon
      )}
      {children}
    </button>
  );
}
