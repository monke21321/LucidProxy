"use client";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";
import { MailCheck } from "lucide-react";
import { signUp } from "../actions";
import { Field } from "@/components/ui/input";
import { PasswordField } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

type PlanSummary = { id: string; name: string; price: number } | null;

const noopSubscribe = () => () => {};
function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function SignupForm({ plan, trialDays }: { plan: PlanSummary; trialDays: number }) {
  const [state, action] = useActionState(signUp, null);
  // The browser's time zone (UTC during server rendering), used for analytics days.
  const timezone = useSyncExternalStore(noopSubscribe, browserTimeZone, () => "UTC");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  if (state?.success) {
    return (
      <div className="animate-fade-up rounded-xl border border-navy-100 bg-navy-50/60 p-6 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-navy-950 text-white">
          <MailCheck className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-semibold text-navy-950">Check your email</h2>
        <p className="mt-2 text-sm leading-relaxed text-navy-600">{state.success}</p>
        <Link href="/login" className="mt-5 inline-block text-sm font-medium text-navy-950 hover:underline">
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      {plan && (
        <div className="rounded-lg border border-navy-100 bg-navy-50/60 px-4 py-3 text-sm text-navy-700">
          You picked the <strong className="text-navy-950">{plan.name}</strong> plan: ${plan.price}/month
          {trialDays > 0 ? ` after your ${trialDays}-day free trial` : ""}. You&apos;ll confirm it after signing up.
        </div>
      )}
      {state?.error && <Alert tone="error">{state.error}</Alert>}

      <input type="hidden" name="plan" value={plan?.id ?? ""} />
      <input type="hidden" name="timezone" value={timezone} />
      <Field
        label="Your name"
        name="fullName"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        autoComplete="name"
        placeholder="Jane Doe"
        required
        autoFocus
        errors={state?.fieldErrors?.fullName}
      />
      <Field
        label="Work email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@business.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        errors={state?.fieldErrors?.email}
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        errors={state?.fieldErrors?.password}
      />
      <SubmitButton className="w-full" size="lg" pendingText="Creating account…">
        Create account
      </SubmitButton>

      <p className="text-center text-xs leading-relaxed text-navy-500">
        By creating an account you agree to our{" "}
        <Link href="/terms" className="underline hover:text-navy-950">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-navy-950">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="text-center text-sm text-navy-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-navy-950 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
