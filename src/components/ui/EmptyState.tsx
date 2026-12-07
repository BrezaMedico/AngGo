import { MapPin } from "@phosphor-icons/react/dist/ssr";
import React from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-accent bg-accent/20 p-4">
      <div className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-surface">
        <MapPin size={18} weight="bold" aria-hidden="true" />
      </div>
      <p className="text-sm font-bold text-ink">{title}</p>
      <p className="text-xs font-medium leading-relaxed text-primary">{description}</p>
      {action}
    </div>
  );
}

