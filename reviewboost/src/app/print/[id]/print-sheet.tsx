"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Printer, Star } from "lucide-react";
import { useQrSvg } from "@/components/dashboard/qr-code";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  businessId: string;
  name: string;
  location: string | null;
  logoUrl: string | null;
  qrText: string;
  shortLink: string;
  fg: string;
  bg: string;
  includeLogo: boolean;
};

const HEADLINES = ["Enjoyed your visit?", "Loved your experience?", "How did we do?"];

export function PrintSheet(props: Props) {
  const [layout, setLayout] = useState<"single" | "grid">("single");
  const [headline, setHeadline] = useState(HEADLINES[0]);
  const svg = useQrSvg({ text: props.qrText, fg: props.fg, bg: props.bg, logoUrl: props.logoUrl, includeLogo: props.includeLogo });

  const cards = layout === "single" ? 1 : 4;

  return (
    <div className="min-h-dvh bg-navy-50/60 print:bg-white">
      <style>{`@page { size: letter; margin: 0.4in; } @media print { html, body { background: #fff !important; } }`}</style>

      <div className="no-print sticky top-0 z-10 border-b border-navy-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-3">
          <Link
            href={`/dashboard?b=${props.businessId}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back
          </Link>
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-navy-200 p-0.5" role="group" aria-label="Layout">
              {(
                [
                  { id: "single", label: "1 per page" },
                  { id: "grid", label: "4 per page" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={layout === option.id}
                  onClick={() => setLayout(option.id)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                    layout === option.id ? "bg-navy-950 text-white" : "text-navy-600 hover:text-navy-950",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <label className="sr-only" htmlFor="headline">
              Headline
            </label>
            <select
              id="headline"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-[13px] text-navy-800"
            >
              {HEADLINES.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </div>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden="true" /> Print
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-8 print:p-0">
        <div
          className={cn(
            "mx-auto bg-white shadow-lift print:shadow-none",
            layout === "single" ? "max-w-[6.5in] p-10 print:p-0" : "grid max-w-[7.7in] grid-cols-2 gap-0",
          )}
        >
          {Array.from({ length: cards }).map((_, i) => (
            <Card key={i} {...props} svg={svg} headline={headline} compact={layout === "grid"} />
          ))}
        </div>
        <p className="no-print mx-auto mt-6 max-w-md text-center text-[13px] text-navy-500">
          Tip: print on card stock and fold, or place it in a table stand. The QR code works at any size above 2 cm (0.8 in).
        </p>
      </div>
    </div>
  );
}

function Card({
  name,
  location,
  logoUrl,
  shortLink,
  svg,
  headline,
  compact,
}: Props & { svg: string; headline: string; compact: boolean }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center text-navy-950",
        compact ? "border border-dashed border-navy-200 px-6 py-8 print:break-inside-avoid" : "py-6",
      )}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className={cn("object-contain", compact ? "mb-3 h-10" : "mb-5 h-16")} />
      ) : (
        <p className={cn("font-semibold tracking-tight", compact ? "mb-2 text-base" : "mb-4 text-2xl")}>{name}</p>
      )}
      {logoUrl && (
        <p className={cn("font-medium text-navy-600", compact ? "text-xs" : "text-sm")}>
          {name}
          {location ? ` · ${location}` : ""}
        </p>
      )}
      <h1 className={cn("font-semibold tracking-tight", compact ? "mt-2 text-xl" : "mt-3 text-4xl")}>{headline}</h1>
      <p className={cn("text-navy-600", compact ? "mt-1 text-sm" : "mt-3 text-lg")}>
        Scan to leave us a review on Google
      </p>
      <div
        className={cn("my-5 [&_svg]:block [&_svg]:size-full", compact ? "size-36" : "size-64")}
        role="img"
        aria-label="QR code"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className="flex items-center gap-1 text-star" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className={cn("fill-current", compact ? "size-4" : "size-6")} />
        ))}
      </div>
      <p className={cn("text-navy-500", compact ? "mt-3 text-[11px]" : "mt-5 text-sm")}>
        Or visit <span className="font-medium text-navy-800">{shortLink}</span>
      </p>
      <p className={cn("text-navy-400", compact ? "mt-1 text-[10px]" : "mt-2 text-xs")}>
        Thank you for your support!
      </p>
    </div>
  );
}
