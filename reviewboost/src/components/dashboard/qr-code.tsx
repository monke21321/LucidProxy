"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, FileCode2, Printer } from "lucide-react";
import { buildQrSvg, downloadBlob, fetchAsDataUrl, fileSafeName, svgToPngBlob } from "@/lib/qr";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Loads a logo URL as a data: URL (needed to embed it in the QR SVG/PNG). */
export function useLogoDataUrl(url: string | null | undefined) {
  const [state, setState] = useState<{ url: string; data: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetchAsDataUrl(url).then((data) => {
      if (!cancelled) setState({ url, data });
    });
    return () => {
      cancelled = true;
    };
  }, [url]);
  return url && state?.url === url ? state.data : null;
}

export type QrStyle = {
  text: string;
  fg: string;
  bg: string;
  logoUrl?: string | null;
  includeLogo?: boolean;
};

export function useQrSvg({ text, fg, bg, logoUrl, includeLogo }: QrStyle) {
  const logoData = useLogoDataUrl(includeLogo ? logoUrl : null);
  return useMemo(
    () => buildQrSvg({ text, fg, bg, logoDataUrl: includeLogo ? logoData : null }),
    [text, fg, bg, includeLogo, logoData],
  );
}

export function QrPreview({ className, label, ...style }: QrStyle & { className?: string; label?: string }) {
  const svg = useQrSvg(style);
  return (
    <div
      role="img"
      aria-label={label ?? "QR code"}
      className={cn("aspect-square w-full [&_svg]:block [&_svg]:size-full", className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/** QR preview plus PNG / SVG download and print buttons. */
export function QrDownloadCard({
  businessId,
  businessName,
  ...style
}: QrStyle & { businessId: string; businessName: string }) {
  const svg = useQrSvg(style);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `${fileSafeName(businessName)}-review-qr`;

  async function downloadPng() {
    setBusy(true);
    setError(null);
    try {
      downloadBlob(await svgToPngBlob(svg, 1600), `${base}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Download failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function downloadSvg() {
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${base}.svg`);
  }

  return (
    <div>
      <div className="mx-auto max-w-[240px] rounded-xl border border-navy-100 bg-white p-3 shadow-card">
        <div
          role="img"
          aria-label={`QR code for ${businessName}`}
          className="aspect-square w-full [&_svg]:block [&_svg]:size-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button onClick={downloadPng} loading={busy} className="col-span-2">
          {!busy && <Download className="size-4" aria-hidden="true" />}
          Download QR code
        </Button>
        <Button variant="secondary" size="sm" onClick={downloadSvg}>
          <FileCode2 className="size-4" aria-hidden="true" />
          SVG (print)
        </Button>
        <Link href={`/print/${businessId}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <Printer className="size-4" aria-hidden="true" />
          Table card
        </Link>
      </div>
      {error && (
        <p className="mt-2 text-center text-[13px] text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
