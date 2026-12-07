import Link from "next/link";
import React from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { APP_ROUTES } from "@/constants/routes";
import { PageContainer } from "./PageContainer";

export function Footer() {
  return (
    <footer className="border-t border-accent bg-surface py-8">
      <PageContainer className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <Wordmark />
          <p className="text-xs font-medium text-primary">
            Peta berbasis OpenStreetMap & data koridor Mikrotrans Jabodetabek.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={APP_ROUTES.home}
            className="inline-flex min-h-touch items-center rounded-md px-3 text-xs font-bold text-primary hover:bg-accent/35 hover:text-ink"
          >
            Beranda
          </Link>
          <Link
            href={APP_ROUTES.map}
            className="inline-flex min-h-touch items-center rounded-md px-3 text-xs font-bold text-primary hover:bg-accent/35 hover:text-ink"
          >
            Peta Live
          </Link>
        </div>
      </PageContainer>
    </footer>
  );
}

