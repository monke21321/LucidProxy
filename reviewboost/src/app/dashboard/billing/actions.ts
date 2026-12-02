"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getAccount, getBusinesses } from "@/lib/dal";
import { getSiteUrl } from "@/lib/env";
import { isPlanId, PLANS } from "@/lib/plans";
import { getTrialDays } from "@/lib/billing-config";
import {
  BillingNotConfiguredError,
  getOrCreateCustomer,
  getStripe,
  priceIdForPlan,
  syncSubscription,
} from "@/lib/stripe";
import type { FormState } from "@/lib/types";

function billingError(error: unknown, fallback: string): FormState {
  if (error instanceof BillingNotConfiguredError) return { error: error.message };
  console.error("[billing]", error);
  return { error: fallback };
}

/** Start a Stripe Checkout session for a new subscription. */
export async function startCheckout(_prev: FormState, formData: FormData): Promise<FormState> {
  const plan = formData.get("plan");
  if (!isPlanId(plan)) return { error: "Choose a plan to continue." };

  const account = await getAccount();
  if (account.plan) {
    return { error: "You already have an active plan. Use “Switch plan” to change it." };
  }

  let url: string | null = null;
  try {
    const stripe = getStripe();
    const price = priceIdForPlan(plan);
    const customer = await getOrCreateCustomer(account.user.id, account.user.email);
    const trialDays = account.hasUsedTrial ? 0 : getTrialDays();
    const site = getSiteUrl();

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: account.user.id,
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: true,
      subscription_data: {
        metadata: { user_id: account.user.id },
        ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
      },
      metadata: { user_id: account.user.id, plan },
      success_url: `${site}/api/stripe/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/dashboard/billing?checkout=canceled`,
    });
    url = session.url;
  } catch (error) {
    return billingError(error, "We couldn't start checkout. Please try again in a moment.");
  }

  if (!url) return { error: "We couldn't start checkout. Please try again in a moment." };
  redirect(url);
}

/** Open the Stripe customer portal (payment methods, invoices, cancellation). */
export async function openBillingPortal(): Promise<FormState> {
  const account = await getAccount();
  let url: string | null = null;
  try {
    const customer = await getOrCreateCustomer(account.user.id, account.user.email);
    const session = await getStripe().billingPortal.sessions.create({
      customer,
      return_url: `${getSiteUrl()}/dashboard/billing`,
    });
    url = session.url;
  } catch (error) {
    return billingError(error, "We couldn't open the billing portal. Please try again in a moment.");
  }
  if (!url) return { error: "We couldn't open the billing portal. Please try again in a moment." };
  redirect(url);
}

/** Move an existing subscription to a different plan (prorated). */
export async function changePlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const plan = formData.get("plan");
  if (!isPlanId(plan)) return { error: "Choose a plan to continue." };

  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const subscription = account.subscription;
  if (!account.plan || !subscription) return { error: "You don't have an active plan to change." };
  if (account.plan.id === plan) return { success: `You're already on the ${PLANS[plan].name} plan.` };

  const target = PLANS[plan];
  if (businesses.length > target.businessLimit) {
    const extra = businesses.length - target.businessLimit;
    return {
      error: `The ${target.name} plan includes ${target.businessLimit} business${target.businessLimit === 1 ? "" : "es"}. Delete ${extra} business${extra === 1 ? "" : "es"} first, then switch plans.`,
    };
  }

  try {
    const stripe = getStripe();
    const current = await stripe.subscriptions.retrieve(subscription.id);
    const item = current.items.data[0];
    if (!item) throw new Error(`Subscription ${subscription.id} has no items`);

    await stripe.subscriptions.update(subscription.id, {
      items: [{ id: item.id, price: priceIdForPlan(plan) }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
      metadata: { ...current.metadata, user_id: account.user.id },
    });
    await syncSubscription(subscription.id);
  } catch (error) {
    return billingError(error, "We couldn't change your plan. You have not been charged. Please try again.");
  }

  refresh();
  return { success: `You're now on the ${target.name} plan.` };
}
