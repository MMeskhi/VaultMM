import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VaultMM — Physical Media",
  description: "Mikheil Meskhi’s personal collection of physical media.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Dark Reader adds attributes to the root before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
