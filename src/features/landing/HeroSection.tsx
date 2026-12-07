import { ArrowRight, NavigationArrow } from "@phosphor-icons/react/dist/ssr";
import Image from "next/image";
import Link from "next/link";
import React from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LANDING_HERO } from "@/constants/landingContent";
import { APP_ROUTES } from "@/constants/routes";

export function HeroSection() {
  return (
    <section className="py-16 md:py-24">
      <PageContainer className="grid items-center gap-8 md:grid-cols-12">
        <div className="space-y-6 md:col-span-7">
          <h1 className="text-h1 font-bold tracking-tight text-ink">
            {LANDING_HERO.headline}
          </h1>
          <p className="max-w-xl text-body font-medium text-primary">
            {LANDING_HERO.subheadline}
          </p>
          <div>
            <Link
              href={APP_ROUTES.map}
              className="inline-flex min-h-touch items-center gap-2 rounded-md bg-primary px-6 py-3 text-sm font-bold text-surface shadow-sm transition-colors duration-200 hover:bg-ink"
            >
              <span>{LANDING_HERO.ctaLabel}</span>
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="md:col-span-5">
          <Card className="space-y-4 p-6 shadow-md">
            <div className="flex items-center justify-between gap-2">
              <Badge tone="primary">{LANDING_HERO.previewRouteCode}</Badge>
              <Badge tone="accent" live>
                {LANDING_HERO.previewEta}
              </Badge>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-accent bg-surface p-1.5">
                <Image
                  src="/images/angkot-topdown.png"
                  alt="Ikon angkot tampak atas"
                  width={129}
                  height={256}
                  unoptimized
                  className="h-12 w-auto rotate-90"
                />
              </div>
              <div className="space-y-1">
                <p className="text-h3 font-bold text-ink">Peta 2D & Navigasi 3D</p>
                <p className="text-xs font-medium text-primary">
                  {LANDING_HERO.previewSummary}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-accent bg-accent/25 px-3 py-2.5 text-xs font-bold text-ink">
              <NavigationArrow size={16} weight="fill" className="text-primary" aria-hidden="true" />
              <span>Data GTFS Transjakarta · Atribusi OpenStreetMap</span>
            </div>
          </Card>
        </div>
      </PageContainer>
    </section>
  );
}
