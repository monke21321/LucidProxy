import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, detectDevice, isBot, visitorHash } from "@/lib/tracking";

type EventType = "qr_scan" | "link_click";

const NO_STORE = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

function unavailable(request: NextRequest, reason: "not_found" | "inactive" | "error", name?: string | null) {
  const url = new URL("/link-unavailable", request.nextUrl.origin);
  url.searchParams.set("reason", reason);
  if (name) url.searchParams.set("name", name.slice(0, 100));
  return NextResponse.redirect(url, { status: 302, headers: NO_STORE });
}

/**
 * Resolve a public code, record the visit (unless it's a bot, a HEAD request
 * or the owner's own preview) and send the visitor straight to Google.
 * Every visitor goes to the same page: there is no sentiment filtering.
 */
export async function handleReviewRedirect(request: NextRequest, slug: string, eventType: EventType) {
  const userAgent = request.headers.get("user-agent");
  const record =
    request.method === "GET" && !isBot(userAgent) && request.nextUrl.searchParams.get("preview") !== "1";

  try {
    const { data, error } = await createAdminClient()
      .rpc("resolve_review_link", {
        p_slug: slug,
        p_event_type: eventType,
        p_device: detectDevice(userAgent),
        p_visitor_hash: visitorHash(clientIp(request.headers), userAgent),
        p_record: record,
      })
      .maybeSingle<{ status: string; review_url: string | null; business_name: string | null }>();

    if (error) throw error;
    if (!data || data.status === "not_found") return unavailable(request, "not_found");
    if (data.status !== "ok" || !data.review_url) return unavailable(request, "inactive", data.business_name);

    return NextResponse.redirect(data.review_url, { status: 302, headers: NO_STORE });
  } catch (error) {
    console.error(`[redirect] failed to resolve ${eventType} for "${slug}"`, error);
    return unavailable(request, "error");
  }
}
