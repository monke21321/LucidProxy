import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardNav } from "@/components/dashboard/nav";
import { AccountCard, AccountCardSkeleton } from "@/components/dashboard/account-card";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · ReviewBoost" },
  robots: { index: false },
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="min-h-dvh bg-navy-50/50 lg:pl-64">
      <DashboardNav
        account={
          <Suspense fallback={<AccountCardSkeleton />}>
            <AccountCard />
          </Suspense>
        }
      />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  );
}
