import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { getSiteUrl } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "ReviewBoost — Turn happy customers into 5-star reviews",
    template: "%s · ReviewBoost",
  },
  description:
    "Personalized QR codes and review links that take customers straight to your Google review page. Built for local businesses.",
  openGraph: {
    title: "ReviewBoost — Turn happy customers into 5-star reviews",
    description:
      "Personalized QR codes and review links that take customers straight to your Google review page.",
    type: "website",
    siteName: "ReviewBoost",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0b1530",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* Enables scroll-reveal animations only when JavaScript runs. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
