import type { Metadata } from "next";
import { Suspense } from "react";
import { CreditCard } from "lucide-react";
import { getAccount, getBusinesses } from "@/lib/dal";
import { isPlanId, PLANS } from "@/lib/plans";
import { formatDate } from "@/lib/utils";
import { getTrialDays } from "@/lib/billing-config";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { PlanPicker } from "@/components/dashboard/plan-picker";
import { ManageBillingButton } from "@/components/dashboard/plan-actions";
import { Card, CardBody } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { Subscription } from "@/lib/types";

export const metadata: Metadata = { title: "Billing" };

export default function BillingPage({ searchParams }: PageProps<"/dashboard/billing">) {
  return (
    <Suspense fallback={<PageSkeleton cards={3} />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}

function statusBadge(subscription: Subscription) {
  if (subscription.status === "trialing") return <Badge tone="navy">Free trial</Badge>;
  if (subscription.status === "past_due") return <Badge tone="warning" dot>Payment due</Badge>;
  if (subscription.cancel_at_period_end) return <Badge tone="warning" dot>Cancels soon</Badge>;
  if (subscription.status === "active") return <Badge tone="success" dot>Active</Badge>;
  return <Badge tone="danger" dot>Inactive</Badge>;
}

function statusLine(subscription: Subscription) {
  const end = subscription.current_period_end ? formatDate(subscription.current_period_end) : null;
  if (subscription.status === "trialing" && subscription.trial_end) {
    return subscription.cancel_at_period_end
      ? `Your trial ends on ${formatDate(subscription.trial_end)} and your plan will not renew.`
      : `Your free trial ends on ${formatDate(subscription.trial_end)}. Your card will be charged then.`;
  }
  if (subscription.status === "past_due") {
    return "Your last payment failed. Update your payment method to keep your QR codes live.";
  }
  if (subscription.cancel_at_period_end && end) return `Your plan is cancelled and stays active until ${end}.`;
  if (end) return `Renews on ${end}.`;
  return null;
}

async function Billing({ searchParams }: { searchParams: PageProps<"/dashboard/billing">["searchParams"] }) {
  const params = await searchParams;
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const { plan, subscription } = account;
  const chosen = !plan && isPlanId(params.plan) ? PLANS[params.plan] : null;
  const trialDays = account.hasUsedTrial ? 0 : getTrialDays();

  return (
    <>
      <PageHeader title="Billing" description="Manage your plan, payment method and invoices." />

      {params.checkout === "canceled" && (
        <Alert tone="info" className="mb-6">
          Checkout was cancelled. You haven&apos;t been charged.
        </Alert>
      )}
      {params.checkout === "pending" && (
        <Alert tone="info" className="mb-6" title="Payment received">
          Your plan is being activated. This usually takes a few seconds. Refresh the page if it doesn&apos;t appear.
        </Alert>
      )}
      {chosen && (
        <Alert tone="info" className="mb-6" title={`Confirm your ${chosen.name} plan`}>
          {trialDays > 0
            ? `Start your ${trialDays}-day free trial below. You won't be charged until it ends, and you can cancel anytime.`
            : "Subscribe below to create your QR code and review link."}
        </Alert>
      )}

      {plan && subscription ? (
        <Card className="mb-8">
          <CardBody className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-white">
                <CreditCard className="size-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-navy-950">{plan.name} plan</h2>
                  {statusBadge(subscription)}
                </div>
                <p className="mt-0.5 text-sm text-navy-500">
                  ${plan.price}/month · {businesses.length} of {plan.businessLimit} business
                  {plan.businessLimit === 1 ? "" : "es"} used
                </p>
                {statusLine(subscription) && <p className="mt-1 text-sm text-navy-700">{statusLine(subscription)}</p>}
              </div>
            </div>
            <ManageBillingButton label="Manage payment & invoices" />
          </CardBody>
        </Card>
      ) : subscription ? (
        <Alert tone="warning" className="mb-6" title="Your subscription has ended">
          Choose a plan to reactivate your QR codes. Your businesses and analytics are saved.
        </Alert>
      ) : null}

      <h2 className="mb-4 text-lg font-semibold text-navy-950">{plan ? "Change plan" : "Choose a plan"}</h2>
      <PlanPicker account={account} businessCount={businesses.length} />
      <p className="mt-6 text-center text-sm text-navy-500">
        Prices in USD, billed monthly. Plan changes are prorated. Payments are processed securely by Stripe.
      </p>

      {!plan && account.subscription && (
        <div className="mt-8 text-center">
          <ManageBillingButton label="View past invoices" variant="ghost" />
        </div>
      )}
    </>
  );
}
