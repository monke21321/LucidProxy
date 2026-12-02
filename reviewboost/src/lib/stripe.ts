import "server-only";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlanId, type PlanId } from "@/lib/plans";

let stripeClient: Stripe | null = null;

export class BillingNotConfiguredError extends Error {
  constructor() {
    super("Billing isn't configured yet. Add your Stripe keys to the environment variables.");
  }
}

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new BillingNotConfiguredError();
  stripeClient ??= new Stripe(key, { appInfo: { name: "ReviewBoost" } });
  return stripeClient;
}

export function priceIdForPlan(plan: PlanId): string {
  const priceId = {
    starter: process.env.STRIPE_PRICE_STARTER,
    pro: process.env.STRIPE_PRICE_PRO,
    business: process.env.STRIPE_PRICE_BUSINESS,
  }[plan];
  if (!priceId) throw new BillingNotConfiguredError();
  return priceId;
}

export function planForPriceId(priceId: string | null | undefined): PlanId | null {
  if (!priceId) return null;
  if (priceId === process.env.STRIPE_PRICE_STARTER) return "starter";
  if (priceId === process.env.STRIPE_PRICE_PRO) return "pro";
  if (priceId === process.env.STRIPE_PRICE_BUSINESS) return "business";
  return null;
}

/** Find the Stripe customer for a user, creating (and remembering) one if needed. */
export async function getOrCreateCustomer(userId: string, email: string | null) {
  const admin = createAdminClient();
  const { data: existing, error } = await admin
    .from("customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load billing customer: ${error.message}`);
  if (existing?.stripe_customer_id) return existing.stripe_customer_id as string;

  const customer = await getStripe().customers.create(
    { email: email ?? undefined, metadata: { user_id: userId } },
    { idempotencyKey: `customer-${userId}` },
  );

  const { error: insertError } = await admin
    .from("customers")
    .upsert({ user_id: userId, stripe_customer_id: customer.id }, { onConflict: "user_id" });
  if (insertError) throw new Error(`Could not save billing customer: ${insertError.message}`);
  return customer.id;
}

async function userIdForSubscription(subscription: Stripe.Subscription) {
  const fromMetadata = subscription.metadata?.user_id;
  if (fromMetadata) return fromMetadata;

  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const admin = createAdminClient();
  const { data } = await admin.from("customers").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  return (data?.user_id as string | undefined) ?? null;
}

const toIso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);

/**
 * Copy the current state of a Stripe subscription into the database.
 * Always re-fetches from Stripe so out-of-order webhooks can't write stale data.
 */
export async function syncSubscription(subscriptionId: string) {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  const userId = await userIdForSubscription(subscription);
  if (!userId) {
    console.warn(`[stripe] No user found for subscription ${subscription.id}; skipping sync.`);
    return null;
  }

  const item = subscription.items.data[0];
  const priceId = item?.price?.id ?? null;
  const plan = planForPriceId(priceId);
  if (!plan) {
    console.warn(`[stripe] Subscription ${subscription.id} uses unknown price ${priceId}.`);
  }

  const row = {
    id: subscription.id,
    user_id: userId,
    status: subscription.status,
    plan: isPlanId(plan) ? plan : null,
    price_id: priceId,
    current_period_end: toIso(item?.current_period_end),
    cancel_at_period_end: subscription.cancel_at_period_end || Boolean(subscription.cancel_at),
    trial_end: toIso(subscription.trial_end),
    created_at: toIso(subscription.created) ?? new Date().toISOString(),
  };

  const { error } = await createAdminClient().from("subscriptions").upsert(row, { onConflict: "id" });
  if (error?.code === "23503") {
    // The user was deleted (e.g. account deletion cancelled this subscription).
    console.warn(`[stripe] User ${userId} no longer exists; skipping subscription ${subscription.id}.`);
    return null;
  }
  if (error) throw new Error(`Could not save subscription: ${error.message}`);
  return row;
}
