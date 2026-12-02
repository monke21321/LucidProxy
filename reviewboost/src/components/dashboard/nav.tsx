"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { BarChart3, CreditCard, LayoutDashboard, Menu, Settings, Store, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/businesses", label: "Businesses", icon: Store },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  // The pathname is request data on dynamic routes, so stream the active state.
  return (
    <Suspense fallback={<NavList pathname={null} onNavigate={onNavigate} />}>
      <NavListWithPath onNavigate={onNavigate} />
    </Suspense>
  );
}

function NavListWithPath({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {NAV.map((item) => {
        const active = pathname !== null && (item.exact ? pathname === item.href : pathname.startsWith(item.href));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150",
                active
                  ? "bg-navy-950 text-white shadow-sm"
                  : "text-navy-600 hover:bg-navy-100/70 hover:text-navy-950",
              )}
            >
              <item.icon
                className={cn("size-4 shrink-0", active ? "text-white" : "text-navy-400 group-hover:text-navy-700")}
                aria-hidden="true"
              />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Desktop sidebar + mobile top bar/drawer. `account` is the (streamed) user card. */
export function DashboardNav({ account }: { account: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-navy-100 bg-white lg:flex">
        <div className="flex h-16 items-center px-5">
          <Logo href="/dashboard" />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Dashboard">
          <NavLinks />
        </nav>
        <div className="border-t border-navy-100 p-3">{account}</div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-navy-100 bg-white/90 px-4 backdrop-blur-lg lg:hidden">
        <Logo href="/dashboard" />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex size-10 items-center justify-center rounded-lg text-navy-700 hover:bg-navy-50"
          aria-expanded={open}
          aria-controls="dashboard-mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 top-14 z-20 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 animate-fade-in bg-navy-950/30"
            onClick={() => setOpen(false)}
          />
          <nav
            id="dashboard-mobile-nav"
            aria-label="Dashboard"
            className="relative animate-fade-up border-b border-navy-100 bg-white p-3 shadow-lift"
          >
            <NavLinks onNavigate={() => setOpen(false)} />
            <div className="mt-3 border-t border-navy-100 pt-3">{account}</div>
          </nav>
        </div>
      )}
    </>
  );
}
