import React from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { HOW_IT_WORKS_STEPS } from "@/constants/landingContent";

export function HowItWorksSection() {
  return (
    <section className="border-t border-accent/60 py-16 md:py-24">
      <PageContainer className="space-y-8">
        <h2 className="text-h2 font-bold text-ink">Cara Kerja AngGo</h2>

        <div className="grid gap-4 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <Card key={item.step} className="space-y-3 p-6">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-pill bg-primary text-sm font-bold text-surface tabular-nums">
                {item.step}
              </span>
              <h3 className="text-h3 font-bold text-ink">{item.title}</h3>
              <p className="text-body font-medium text-primary">{item.description}</p>
            </Card>
          ))}
        </div>
      </PageContainer>
    </section>
  );
}

