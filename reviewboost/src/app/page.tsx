import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Link2,
  MousePointerClick,
  Printer,
  QrCode,
  ScanLine,
  ShieldCheck,
  Store,
} from "lucide-react";
import { Navbar } from "@/components/marketing/navbar";
import { Footer } from "@/components/marketing/footer";
import { HeroVisual } from "@/components/marketing/hero-visual";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Faq } from "@/components/marketing/faq";
import { Reveal } from "@/components/marketing/reveal";
import { buttonVariants } from "@/components/ui/button";
import { getTrialDays } from "@/lib/billing-config";

const STEPS = [
  {
    icon: Store,
    title: "Set up your business",
    body: "Add your business name, type, logo and Google review link. It takes about two minutes.",
  },
  {
    icon: QrCode,
    title: "Print or share your code",
    body: "Download your personalized QR code or a print-ready table card, and copy your review link for texts, emails and receipts.",
  },
  {
    icon: ScanLine,
    title: "Customers leave reviews",
    body: "One scan opens your Google review form directly. Every scan and click shows up in your dashboard.",
  },
];

const FEATURES = [
  {
    icon: QrCode,
    title: "Personalized QR codes",
    body: "A unique code for every business. Pro adds your brand colors and logo right in the center.",
  },
  {
    icon: MousePointerClick,
    title: "Straight to Google",
    body: "No landing pages or extra taps. Customers go directly to your Google review form.",
  },
  {
    icon: BarChart3,
    title: "Real-time analytics",
    body: "See scans and clicks as they happen, with daily trends, devices and the busiest days and hours.",
  },
  {
    icon: Link2,
    title: "Shareable review link",
    body: "A short link for SMS follow-ups, email signatures, invoices, receipts and social bios.",
  },
  {
    icon: Building2,
    title: "Multiple locations",
    body: "Give each location its own code, link and stats, and compare them side by side.",
  },
  {
    icon: ShieldCheck,
    title: "Built for Google's rules",
    body: "Every customer is invited the same way. No review gating, no fake reviews, no incentives.",
  },
];

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold text-accent-600">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">{title}</h2>
      {body && <p className="mt-4 text-lg leading-relaxed text-navy-500">{body}</p>}
    </Reveal>
  );
}

export default function HomePage() {
  const trialDays = getTrialDays();

  return (
    <>
      <Navbar />
      <main className="flex-1">
        {/* ------------------------------------------------------------ Hero */}
        <section className="relative overflow-hidden bg-navy-950 pt-28 pb-20 text-white sm:pt-36 sm:pb-28">
          <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
          <div className="absolute -top-40 left-1/2 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-accent-500/15 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr]">
            <div className="text-center lg:text-left">
              <p className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[13px] text-navy-200">
                <span className="size-1.5 rounded-full bg-star" aria-hidden="true" />
                Google review growth for local businesses
              </p>
              <h1
                className="mt-6 animate-fade-up text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl"
                style={{ animationDelay: "80ms" }}
              >
                Turn Happy Customers Into <span className="text-gradient whitespace-nowrap">5-Star Reviews.</span>
              </h1>
              <p
                className="mx-auto mt-6 max-w-xl animate-fade-up text-lg leading-relaxed text-navy-200 lg:mx-0"
                style={{ animationDelay: "160ms" }}
              >
                ReviewBoost gives your business a personalized QR code and review link that take customers straight to
                your Google review page. Put it on tables, counters and receipts, and track every scan in a real-time
                dashboard.
              </p>
              <div
                className="mt-9 flex animate-fade-up flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start"
                style={{ animationDelay: "240ms" }}
              >
                <Link href="/signup" className={buttonVariants({ variant: "light", size: "lg", className: "group w-full sm:w-auto" })}>
                  Get Started
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
                <a href="#how-it-works" className={buttonVariants({ variant: "outlineLight", size: "lg", className: "w-full sm:w-auto" })}>
                  See how it works
                </a>
              </div>
              <p className="mt-5 animate-fade-up text-sm text-navy-400" style={{ animationDelay: "320ms" }}>
                {trialDays > 0 ? `${trialDays}-day free trial · ` : ""}Plans from $9/month · Cancel anytime
              </p>
            </div>
            <HeroVisual />
          </div>
        </section>

        {/* ---------------------------------------------------- How it works */}
        <section id="how-it-works" className="py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="How it works"
              title="From happy customer to Google review in one scan"
              body="Most satisfied customers never leave a review simply because it takes too many steps. ReviewBoost removes them."
            />
            <ol className="mt-16 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <Reveal as="li" key={step.title} delay={i * 120} className="relative">
                  <div className="h-full rounded-2xl border border-navy-100 bg-white p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
                    <div className="flex items-center justify-between">
                      <div className="flex size-11 items-center justify-center rounded-xl bg-navy-950 text-white">
                        <step.icon className="size-5" aria-hidden="true" />
                      </div>
                      <span className="font-mono text-sm text-navy-300">0{i + 1}</span>
                    </div>
                    <h3 className="mt-6 text-lg font-semibold text-navy-950">{step.title}</h3>
                    <p className="mt-2 leading-relaxed text-navy-500">{step.body}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* -------------------------------------------------------- Features */}
        <section id="features" className="bg-navy-50/60 py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Features"
              title="Everything you need to ask every customer for a review"
              body="Simple enough to set up on your lunch break, with the insight to know what's working."
            />
            <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature, i) => (
                <Reveal key={feature.title} delay={(i % 3) * 100}>
                  <div className="group h-full rounded-2xl border border-navy-100 bg-white p-7 transition-all duration-300 hover:-translate-y-1 hover:border-navy-200 hover:shadow-lift">
                    <div className="flex size-10 items-center justify-center rounded-lg bg-navy-50 text-navy-950 ring-1 ring-navy-100 transition-colors duration-300 group-hover:bg-navy-950 group-hover:text-white">
                      <feature.icon className="size-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-5 font-semibold text-navy-950">{feature.title}</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-navy-500">{feature.body}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal className="mt-6">
              <div className="flex flex-col items-start gap-5 rounded-2xl bg-navy-950 p-7 text-white sm:flex-row sm:items-center sm:p-8">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  <Printer className="size-5" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold">Print-ready table cards included</h3>
                  <p className="mt-1 text-[15px] text-navy-300">
                    Every plan includes a ready-to-print card with your logo, a friendly prompt and your QR code. Print
                    it at home or send it to any print shop.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* --------------------------------------------------------- Pricing */}
        <section id="pricing" className="py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Pricing"
              title="Simple pricing that pays for itself"
              body={
                trialDays > 0
                  ? `Start with a ${trialDays}-day free trial on any plan. Upgrade, downgrade or cancel anytime.`
                  : "Upgrade, downgrade or cancel anytime."
              }
            />
            <Reveal className="mt-16">
              <PricingCards
                renderAction={(plan) => (
                  <Link
                    href={`/signup?plan=${plan.id}`}
                    className={buttonVariants({
                      variant: plan.highlighted ? "light" : "primary",
                      size: "lg",
                      className: "w-full",
                    })}
                  >
                    {trialDays > 0 ? "Start free trial" : `Choose ${plan.name}`}
                  </Link>
                )}
              />
            </Reveal>
            <p className="mt-8 text-center text-sm text-navy-500">
              Prices in USD, billed monthly. Secure payments by Stripe.
            </p>
          </div>
        </section>

        {/* ------------------------------------------------------------- FAQ */}
        <section id="faq" className="bg-navy-50/60 py-24 sm:py-32">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <SectionHeading eyebrow="FAQ" title="Questions, answered" />
            <Reveal className="mt-12">
              <Faq />
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------------- CTA */}
        <section className="px-4 py-24 sm:px-6 sm:py-28">
          <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-navy-950 px-6 py-16 text-center text-white sm:px-12">
            <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
            <div className="relative">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Your next 5-star review is one scan away.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-lg text-navy-300">
                Set up your business, print your code, and start inviting every customer to share their experience.
              </p>
              <Link
                href="/signup"
                className={buttonVariants({ variant: "light", size: "lg", className: "group mt-8" })}
              >
                Get Started
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </>
  );
}
