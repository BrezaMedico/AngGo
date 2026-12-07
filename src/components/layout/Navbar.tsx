import { MapTrifold } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import React from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { APP_ROUTES } from "@/constants/routes";
import { PageContainer } from "./PageContainer";

interface NavbarProps {
  activeRoute?: "/" | "/peta";
}

export function Navbar({ activeRoute = "/" }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-accent bg-surface/95">
      <PageContainer className="flex min-h-16 items-center justify-between gap-4 py-2">
        <Link
          href={APP_ROUTES.home}
          aria-label="Beranda AngGo"
          className="inline-flex min-h-touch items-center rounded-md px-1"
        >
          <Wordmark />
        </Link>

        <nav aria-label="Navigasi utama" className="flex items-center gap-2">
          <Link
            href={APP_ROUTES.home}
            className={[
              "inline-flex min-h-touch items-center rounded-md px-3.5 py-2 text-sm font-bold transition-colors duration-200",
              activeRoute === "/"
                ? "bg-accent/50 text-ink"
                : "text-primary hover:bg-accent/35 hover:text-ink",
            ].join(" ")}
          >
            Beranda
          </Link>
          <Link
            href={APP_ROUTES.map}
            className={[
              "inline-flex min-h-touch items-center gap-1.5 rounded-md px-4 py-2 text-sm font-bold transition-colors duration-200",
              activeRoute === "/peta"
                ? "bg-ink text-surface"
                : "bg-primary text-surface hover:bg-ink",
            ].join(" ")}
          >
            <MapTrifold size={16} weight="bold" aria-hidden="true" />
            <span>Peta Live</span>
          </Link>
        </nav>
      </PageContainer>
    </header>
  );
}

