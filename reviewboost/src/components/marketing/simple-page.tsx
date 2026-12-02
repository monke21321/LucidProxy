import type { ReactNode } from "react";
import { Navbar } from "@/components/marketing/navbar";
import { Footer } from "@/components/marketing/footer";

export function SimplePage({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <>
      <Navbar />
      <main className="flex-1">
        <div className="relative overflow-hidden bg-navy-950 pt-32 pb-14 text-white">
          <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
          <div className="relative mx-auto max-w-3xl px-4 sm:px-6">
            <h1 className="animate-fade-up text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-3 animate-fade-up text-navy-300">{subtitle}</p>}
          </div>
        </div>
        <article className="mx-auto max-w-3xl px-4 py-14 text-[15px] leading-relaxed text-navy-700 sm:px-6 [&_a]:font-medium [&_a]:text-navy-950 [&_a]:underline [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-navy-950 [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </article>
      </main>
      <Footer />
    </>
  );
}
