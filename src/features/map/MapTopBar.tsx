"use client";

import { Compass, Cube, ListBullets, MapTrifold, WifiSlash } from "@phosphor-icons/react";
import Link from "next/link";
import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Wordmark } from "@/components/ui/Wordmark";
import { APP_ROUTES } from "@/constants/routes";

interface MapTopBarProps {
  connectionLost: boolean;
  offlineTiles: boolean;
  is3DNav: boolean;
  hasActiveSession: boolean;
  cameraFollowActive: boolean;
  activeRegionLabel?: string | null;
  corridorCount?: number;
  onFollow3D: () => void;
  onToggle3D: () => void;
  onOpenLegend: () => void;
}

export function MapTopBar(props: MapTopBarProps) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-5 lg:pt-4">
      <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-accent bg-surface/95 px-2.5 py-1.5 shadow-sm">
        <Link href={APP_ROUTES.home} aria-label="Kembali ke beranda AngGo" className="inline-flex min-h-touch items-center">
          <Wordmark compact />
        </Link>
        {props.connectionLost && <Badge tone="ink">Koneksi putus</Badge>}
        {props.offlineTiles && (
          <Badge tone="ink">
            <WifiSlash size={13} weight="bold" aria-hidden="true" />
            <span>Peta terbatas</span>
          </Badge>
        )}
      </div>

      <div className="pointer-events-auto flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<ListBullets size={16} weight="bold" aria-hidden="true" />}
          onClick={props.onOpenLegend}
        >
          {props.activeRegionLabel
            ? `Trayek · ${props.activeRegionLabel}`
            : typeof props.corridorCount === "number" && props.corridorCount > 0
              ? `Trayek (${props.corridorCount})`
              : "Trayek"}
        </Button>
        {(props.is3DNav || props.hasActiveSession) && !props.cameraFollowActive && (
          <Button variant="primary" size="sm" leftIcon={<Compass size={16} weight="bold" aria-hidden="true" />} onClick={props.onFollow3D}>
            Ikuti
          </Button>
        )}
        <Button
          variant={props.is3DNav ? "primary" : "secondary"}
          size="sm"
          aria-pressed={props.is3DNav}
          leftIcon={props.is3DNav ? <MapTrifold size={16} weight="bold" aria-hidden="true" /> : <Cube size={16} weight="bold" aria-hidden="true" />}
          onClick={props.onToggle3D}
        >
          {props.is3DNav ? "2D" : "3D"}
        </Button>
      </div>
    </header>
  );
}
