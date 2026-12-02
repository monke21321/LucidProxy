import type { Metadata } from "next";
import { Suspense } from "react";
import { getAccount, getBusinessOrNotFound } from "@/lib/dal";
import { logoPublicUrl } from "@/lib/env";
import { qrTargetUrl, reviewLinkUrl } from "@/lib/links";
import { DEFAULT_QR_BG, DEFAULT_QR_FG } from "@/lib/validation";
import { PrintSheet } from "./print-sheet";

export const metadata: Metadata = { title: "Print table card", robots: { index: false } };

export default function PrintPage({ params }: PageProps<"/print/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-sm text-navy-500">Preparing your card…</div>
      }
    >
      <Print params={params} />
    </Suspense>
  );
}

async function Print({ params }: { params: PageProps<"/print/[id]">["params"] }) {
  const { id } = await params;
  const [account, business] = await Promise.all([getAccount(), getBusinessOrNotFound(id)]);
  const custom = Boolean(account.plan?.customQr);

  return (
    <PrintSheet
      businessId={business.id}
      name={business.name}
      location={business.location}
      logoUrl={logoPublicUrl(business.logo_path)}
      qrText={qrTargetUrl(business.slug)}
      shortLink={reviewLinkUrl(business.slug).replace(/^https?:\/\//, "")}
      fg={custom ? business.qr_fg_color : DEFAULT_QR_FG}
      bg={custom ? business.qr_bg_color : DEFAULT_QR_BG}
      includeLogo={custom && business.qr_include_logo}
    />
  );
}
