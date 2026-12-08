import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/Shell";
import { DeskProvider } from "@/lib/desk";

export const metadata: Metadata = { title: "AI Trading Desk", description: "Multi-agent paper trading command center" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <DeskProvider>
          <Shell>{children}</Shell>
        </DeskProvider>
      </body>
    </html>
  );
}
