import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AngGo — Angkot Digital & Pelacakan Realtime Jabodetabek",
  description:
    "Temukan rute angkot Jabodetabek, posisi armada realtime, rute jalan kaki ke titik naik, panduan transit otomatis, dan navigasi 3D.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFF8EA",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="min-h-dvh overflow-hidden bg-cream font-sans text-espresso antialiased">
        {children}
      </body>
    </html>
  );
}

