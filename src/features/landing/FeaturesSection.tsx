import { Compass, Footprints, Path } from "@phosphor-icons/react/dist/ssr";
import React from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { LANDING_FEATURES } from "@/constants/landingContent";

const FEATURE_ICONS = [Path, Footprints, Compass] as const;

export function FeaturesSection() {
  return (
    <section className="border-t border-accent/60 py-16 md:py-24">
      <PageContainer className="space-y-8">
        <h2 className="text-h2 font-bold text-ink">Kenapa Pakai AngGo</h2>

        <div className="grid gap-4 md:grid-cols-3">
          {LANDING_FEATURES.map((feat, idx) => {
            const Icon = FEATURE_ICONS[idx] ?? Path;
            return (
              <Card key={feat.title} className="space-y-3 p-6">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-accent/45 text-ink">
                  <Icon size={20} weight="bold" aria-hidden="true" />
                </span>
                <h3 className="text-h3 font-bold text-ink">{feat.title}</h3>
                <p className="text-body font-medium text-primary">{feat.description}</p>
              </Card>
            );
          })}
        </div>
      </PageContainer>
    </section>
  );
}

