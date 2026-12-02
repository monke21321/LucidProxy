"use client";

import { useActionState } from "react";
import { changePlan, openBillingPortal, startCheckout } from "@/app/dashboard/billing/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonVariant } from "@/components/ui/button";

export function CheckoutButton({
  plan,
  label,
  variant = "primary",
}: {
  plan: string;
  label: string;
  variant?: ButtonVariant;
}) {
  const [state, action] = useActionState(startCheckout, null);
  return (
    <form action={action}>
      <input type="hidden" name="plan" value={plan} />
      <SubmitButton variant={variant} size="lg" className="w-full" pendingText="Opening secure checkout…">
        {label}
      </SubmitButton>
      {state?.error && <p className="mt-2 text-center text-[13px] text-red-500">{state.error}</p>}
    </form>
  );
}

export function ChangePlanButton({
  plan,
  planName,
  direction,
  disabledReason,
  variant = "primary",
}: {
  plan: string;
  planName: string;
  direction: "upgrade" | "downgrade";
  disabledReason?: string;
  variant?: ButtonVariant;
}) {
  const [state, action] = useActionState(changePlan, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const message =
          direction === "upgrade"
            ? `Upgrade to ${planName}? You'll be charged the prorated difference for the rest of this billing period.`
            : `Switch to ${planName}? The change applies now and any unused time is credited to your next invoice.`;
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      <input type="hidden" name="plan" value={plan} />
      {disabledReason ? (
        <>
          <Button variant={variant} size="lg" className="w-full" disabled>
            {direction === "upgrade" ? "Upgrade" : "Switch"} to {planName}
          </Button>
          <p className="mt-2 text-center text-[13px] opacity-80">{disabledReason}</p>
        </>
      ) : (
        <SubmitButton variant={variant} size="lg" className="w-full" pendingText="Updating plan…">
          {direction === "upgrade" ? "Upgrade" : "Switch"} to {planName}
        </SubmitButton>
      )}
      {state?.error && <p className="mt-2 text-center text-[13px] text-red-500">{state.error}</p>}
      {state?.success && <p className="mt-2 text-center text-[13px] text-emerald-600">{state.success}</p>}
    </form>
  );
}

export function ManageBillingButton({ label = "Manage billing", variant = "secondary" }: { label?: string; variant?: ButtonVariant }) {
  const [state, action] = useActionState(openBillingPortal, null);
  return (
    <form action={action} className="inline-flex flex-col items-start">
      <SubmitButton variant={variant} pendingText="Opening…">
        {label}
      </SubmitButton>
      {state?.error && (
        <Alert tone="error" className="mt-3">
          {state.error}
        </Alert>
      )}
    </form>
  );
}
