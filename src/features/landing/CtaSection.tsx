import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import React from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { LANDING_CTA } from "@/constants/landingContent";
import { APP_ROUTES } from "@/constants/routes";

export function CtaSection() {
  return (
    <section className="border-t border-accent/60 py-16 md:py-24">
      <PageContainer>
        <div className="flex flex-col items-start justify-between gap-6 rounded-lg bg-ink p-8 text-surface md:flex-row md:items-center">
          <div className="space-y-2">
            <h2 className="text-h2 font-bold text-surface">{LANDING_CTA.title}</h2>
            <p className="text-body font-medium text-accent">{LANDING_CTA.description}</p>
          </div>
          <Link
            href={APP_ROUTES.map}
            className="inline-flex min-h-touch shrink-0 items-center gap-2 rounded-md bg-primary px-6 py-3 text-sm font-bold text-surface transition-colors duration-200 hover:bg-accent hover:text-ink"
          >
            <span>{LANDING_CTA.buttonLabel}</span>
            <ArrowRight size={18} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </PageContainer>
    </section>
  );
}

