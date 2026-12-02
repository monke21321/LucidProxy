import type { NextRequest } from "next/server";
import { handleReviewRedirect } from "@/lib/redirect";

// Shareable review link: /r/<code> → records a link click → Google review page.
export async function GET(request: NextRequest, ctx: RouteContext<"/r/[slug]">) {
  const { slug } = await ctx.params;
  return handleReviewRedirect(request, slug, "link_click");
}

export async function HEAD(request: NextRequest, ctx: RouteContext<"/r/[slug]">) {
  const { slug } = await ctx.params;
  return handleReviewRedirect(request, slug, "link_click");
}
