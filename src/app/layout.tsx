import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ArchiveMotion } from "@/components/archive-motion";
import "./globals.css";

export const metadata: Metadata = {
  title: "VaultMM — Analog Archive 1999",
  description: "Mikheil Meskhi’s personal collection of physical media.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Dark Reader adds attributes to the root before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <body>
        <ArchiveMotion />
        {children}
      </body>
    </html>
  );
}
