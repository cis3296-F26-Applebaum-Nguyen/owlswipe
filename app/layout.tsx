import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import type { ReactNode } from "react";

import "./globals.css";

// One family for everything. Its optical-size axis tightens headings and opens up body text,
// and its heavy weights match the OwlSwipe wordmark.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  axes: ["opsz", "wdth"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "OwlSwipe",
    template: "%s | OwlSwipe",
  },
  description: "A student marketplace for campus meal swipes.",
  icons: { icon: "/brand/owlswipe-icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1a1b" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html className={bricolage.variable} lang="en">
      <body className="min-h-dvh bg-background font-sans text-foreground">{children}</body>
    </html>
  );
}
