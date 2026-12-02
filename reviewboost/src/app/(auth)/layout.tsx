import { Check } from "lucide-react";
import { Logo } from "@/components/logo";

const POINTS = [
  "A unique QR code and review link for your business",
  "Customers land directly on your Google review form",
  "Real scan and click analytics, updated live",
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <div className="flex flex-col px-4 py-6 sm:px-8">
        <Logo />
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm animate-fade-up">{children}</div>
        </main>
      </div>

      <aside className="relative hidden overflow-hidden bg-navy-950 text-white lg:flex lg:flex-col lg:justify-end lg:p-12">
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_70%)]" />
        <div className="absolute -right-32 -top-32 size-[420px] rounded-full bg-accent-500/20 blur-3xl" />
        <div className="relative">
          <p className="text-3xl font-semibold leading-tight tracking-tight">
            Every happy customer is a potential 5-star review.
          </p>
          <p className="mt-4 text-navy-300">Make it effortless for them to share it.</p>
          <ul className="mt-10 space-y-4">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[15px] text-navy-100">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/10">
                  <Check className="size-3 text-star" aria-hidden="true" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
