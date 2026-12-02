import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { getStripe, syncSubscription } from "@/lib/stripe";

/**
 * Stripe Checkout returns here. We sync the new subscription immediately so
 * the dashboard unlocks without waiting for the webhook (which also syncs it).
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const sessionId = request.nextUrl.searchParams.get("session_id");
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/dashboard", origin));

  if (sessionId && /^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(sessionId);
      if (session.client_reference_id === user.id && session.subscription) {
        const id = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
        await syncSubscription(id);
        return NextResponse.redirect(new URL("/dashboard?welcome=1", origin));
      }
    } catch (error) {
      console.error("[stripe] checkout success sync failed", error);
    }
  }

  return NextResponse.redirect(new URL("/dashboard/billing?checkout=pending", origin));
}
