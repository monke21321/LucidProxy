import Link from "next/link";
import { cacheLife } from "next/cache";
import { Logo } from "@/components/logo";
import { SUPPORT_EMAIL } from "@/lib/env";

export function Footer() {
  const columns = [
    {
      title: "Product",
      links: [
        { href: "/#how-it-works", label: "How it works" },
        { href: "/#features", label: "Features" },
        { href: "/#pricing", label: "Pricing" },
        { href: "/#faq", label: "FAQ" },
      ],
    },
    {
      title: "Account",
      links: [
        { href: "/signup", label: "Create account" },
        { href: "/login", label: "Log in" },
        { href: "/forgot-password", label: "Reset password" },
      ],
    },
    {
      title: "Company",
      links: [
        { href: "/privacy", label: "Privacy policy" },
        { href: "/terms", label: "Terms of service" },
        ...(SUPPORT_EMAIL ? [{ href: `mailto:${SUPPORT_EMAIL}`, label: "Contact support" }] : []),
      ],
    },
  ];

  return (
    <footer className="bg-navy-950 text-navy-300">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo inverted />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-navy-400">
              Personalized QR codes and review links that help local businesses earn more Google reviews, honestly.
            </p>
          </div>
          {columns.map((column) => (
            <div key={column.title}>
              <h3 className="text-sm font-semibold text-white">{column.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm transition-colors hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-navy-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© <CopyrightYear /> ReviewBoost. All rights reserved.</p>
          <p>Google is a trademark of Google LLC. ReviewBoost is not affiliated with or endorsed by Google.</p>
        </div>
      </div>
    </footer>
  );
}

async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}
