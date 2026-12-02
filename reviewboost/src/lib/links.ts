import { getSiteUrl } from "@/lib/env";

/** URL encoded in the printed QR code. Visits are counted as QR scans. */
export function qrTargetUrl(slug: string) {
  return `${getSiteUrl()}/q/${slug}`;
}

/** Shareable review link (SMS, email, receipts). Visits count as link clicks. */
export function reviewLinkUrl(slug: string) {
  return `${getSiteUrl()}/r/${slug}`;
}
