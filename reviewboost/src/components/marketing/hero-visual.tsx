import QRCode from "qrcode";
import { Star } from "lucide-react";
import { getSiteUrl } from "@/lib/env";

/**
 * Illustration of the product: a printed table card with a real, scannable QR
 * code (it points to this site) and the review screen a customer lands on.
 * No metrics or testimonials are shown — nothing here is invented data.
 */
export async function HeroVisual() {
  const qrSvg = await QRCode.toString(getSiteUrl(), {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#0b1530", light: "#ffffff" },
  });

  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[460px] sm:h-[480px]" aria-hidden="true">
      {/* glow */}
      <div className="absolute inset-0 -z-10 rounded-full bg-accent-500/20 blur-3xl" />

      {/* Table card */}
      <div className="absolute left-0 top-6 w-[260px] -rotate-3 animate-float sm:left-2 sm:w-[280px]">
        <div className="rounded-2xl bg-white p-6 text-center shadow-glow">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-navy-950 text-sm font-semibold text-white">
            YB
          </div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-navy-400">Your Business</p>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-navy-950">Enjoyed your visit?</p>
          <p className="mt-1 text-[13px] text-navy-500">Scan to leave us a Google review</p>
          <div
            className="mx-auto mt-4 w-36 [&_svg]:h-auto [&_svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div className="mt-4 flex items-center justify-center gap-0.5 text-star">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} className="size-3.5 fill-current" />
            ))}
          </div>
        </div>
      </div>

      {/* Phone */}
      <div
        className="absolute bottom-0 right-0 w-[200px] rotate-2 animate-fade-up sm:right-2 sm:w-[220px]"
        style={{ animationDelay: "350ms" }}
      >
        <div className="rounded-[2.2rem] border border-white/15 bg-navy-900 p-2 shadow-glow">
          <div className="overflow-hidden rounded-[1.8rem] bg-white">
            <div className="flex justify-center pt-2.5">
              <div className="h-1.5 w-14 rounded-full bg-navy-100" />
            </div>
            <div className="px-4 pb-5 pt-4">
              <div className="flex items-center gap-2.5">
                <div className="size-8 rounded-full bg-navy-100" />
                <div className="space-y-1.5">
                  <div className="h-2 w-20 rounded-full bg-navy-200" />
                  <div className="h-2 w-12 rounded-full bg-navy-100" />
                </div>
              </div>
              <p className="mt-5 text-[13px] font-semibold text-navy-950">Rate your experience</p>
              <div className="mt-2 flex gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="size-6 animate-scale-in fill-star text-star"
                    style={{ animationDelay: `${700 + i * 120}ms` }}
                  />
                ))}
              </div>
              <div className="mt-4 space-y-1.5 rounded-lg border border-navy-100 p-2.5">
                <div className="h-1.5 w-full rounded-full bg-navy-100" />
                <div className="h-1.5 w-4/5 rounded-full bg-navy-100" />
                <div className="h-1.5 w-3/5 rounded-full bg-navy-100" />
              </div>
              <div className="mt-4 flex justify-end">
                <div className="rounded-full bg-navy-950 px-3.5 py-1.5 text-[11px] font-medium text-white">Post</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scan notification */}
      <div
        className="absolute right-2 top-0 animate-fade-up rounded-xl bg-white/95 px-3.5 py-2.5 shadow-lift backdrop-blur sm:right-6"
        style={{ animationDelay: "600ms" }}
      >
        <div className="flex items-center gap-2.5">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
          <div>
            <p className="text-xs font-semibold text-navy-950">QR code scanned</p>
            <p className="text-[11px] text-navy-500">Sent straight to your review page</p>
          </div>
        </div>
      </div>
    </div>
  );
}
