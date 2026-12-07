"use client";

import { WarningCircle } from "@phosphor-icons/react";
import React from "react";
import { Button } from "./Button";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = "Coba Lagi",
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2.5 rounded-lg border border-ink bg-accent/30 p-3.5"
    >
      <div className="flex items-start gap-2 text-xs font-bold text-ink">
        <WarningCircle size={18} weight="fill" className="shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

