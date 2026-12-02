import type { NextRequest } from "next/server";
import { handleReviewRedirect } from "@/lib/redirect";

// QR code destination: /q/<code> → records a QR scan → Google review page.
export async function GET(request: NextRequest, ctx: RouteContext<"/q/[slug]">) {
  const { slug } = await ctx.params;
  return handleReviewRedirect(request, slug, "qr_scan");
}

export async function HEAD(request: NextRequest, ctx: RouteContext<"/q/[slug]">) {
  const { slug } = await ctx.params;
  return handleReviewRedirect(request, slug, "qr_scan");
}
