import React from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import {
  CtaSection,
  FeaturesSection,
  HeroSection,
  HowItWorksSection,
} from "@/features/landing";

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink">
      <Navbar activeRoute="/" />
      <main className="flex-1">
        <HeroSection />
        <HowItWorksSection />
        <FeaturesSection />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
