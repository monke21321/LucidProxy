import { PricingCards } from "@/components/marketing/pricing-cards";
import { CheckoutButton, ChangePlanButton } from "@/components/dashboard/plan-actions";
import { PLAN_ORDER, type Plan } from "@/lib/plans";
import type { Account } from "@/lib/dal";
import { getTrialDays } from "@/lib/billing-config";

/** Plan cards wired to Checkout (no plan yet) or plan changes (existing subscribers). */
export function PlanPicker({ account, businessCount }: { account: Account; businessCount: number }) {
  const trialDays = account.hasUsedTrial ? 0 : getTrialDays();
  const current = account.plan;

  return (
    <PricingCards
      compact
      currentPlanId={current?.id}
      renderAction={(plan: Plan) => {
        const variant = plan.highlighted ? "light" : "primary";
        if (!current) {
          return (
            <CheckoutButton
              plan={plan.id}
              variant={variant}
              label={trialDays > 0 ? `Start ${trialDays}-day free trial` : `Subscribe to ${plan.name}`}
            />
          );
        }
        if (current.id === plan.id) {
          return (
            <div
              className={
                plan.highlighted
                  ? "flex h-12 items-center justify-center rounded-lg border border-white/20 text-[15px] font-medium text-white"
                  : "flex h-12 items-center justify-center rounded-lg border border-navy-200 text-[15px] font-medium text-navy-600"
              }
            >
              Your current plan
            </div>
          );
        }
        const direction = PLAN_ORDER.indexOf(plan.id) > PLAN_ORDER.indexOf(current.id) ? "upgrade" : "downgrade";
        const tooMany = businessCount > plan.businessLimit;
        return (
          <ChangePlanButton
            plan={plan.id}
            planName={plan.name}
            direction={direction}
            variant={variant}
            disabledReason={
              tooMany
                ? `You have ${businessCount} businesses; ${plan.name} includes ${plan.businessLimit}.`
                : undefined
            }
          />
        );
      }}
    />
  );
}
