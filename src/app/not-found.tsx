import Link from "next/link";
import React from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { PageContainer } from "@/components/layout/PageContainer";
import { EmptyState } from "@/components/ui/EmptyState";
import { APP_ROUTES } from "@/constants/routes";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink">
      <Navbar />
      <main className="flex flex-1 items-center py-16">
        <PageContainer className="max-w-lg">
          <EmptyState
            title="Halaman tidak ditemukan (404)"
            description="Alamat yang kamu buka tidak tersedia di AngGo. Kembali ke beranda atau buka peta angkot langsung."
            action={
              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href={APP_ROUTES.map}
                  className="inline-flex min-h-touch items-center rounded-md bg-primary px-4 py-2 text-sm font-bold text-surface hover:bg-ink"
                >
                  Buka Peta Angkot
                </Link>
                <Link
                  href={APP_ROUTES.home}
                  className="inline-flex min-h-touch items-center rounded-md border border-accent bg-surface px-4 py-2 text-sm font-bold text-ink hover:bg-accent/40"
                >
                  Ke Beranda
                </Link>
              </div>
            }
          />
        </PageContainer>
      </main>
      <Footer />
    </div>
  );
}

