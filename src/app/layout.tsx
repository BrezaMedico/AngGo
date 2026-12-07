import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { PALETTE } from "@/constants/palette";
import "@/styles/global.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AngGo — Angkot Digital & Pelacakan Realtime Jabodetabek",
  description:
    "Pantau posisi angkot Jabodetabek secara real-time, rute jalan kaki ke titik naik, dan panduan transit.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: PALETTE.surface,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="min-h-dvh bg-surface font-sans font-medium text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
