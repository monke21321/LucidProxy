import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except static files, public QR/link redirects and the Stripe
    // webhook (none of which need a user session).
    "/((?!_next/static|_next/image|icon|apple-icon|robots.txt|sitemap.xml|q/|r/|api/stripe/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
