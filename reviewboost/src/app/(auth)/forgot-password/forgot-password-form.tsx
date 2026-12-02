"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { requestPasswordReset } from "../actions";
import { Field } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

export function ForgotPasswordForm({ expired }: { expired: boolean }) {
  const [state, action] = useActionState(requestPasswordReset, null);
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="space-y-5" noValidate>
      {expired && !state && (
        <Alert tone="warning">That reset link is invalid or has expired. Request a new one below.</Alert>
      )}
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}

      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@business.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoFocus
        errors={state?.fieldErrors?.email}
      />
      <SubmitButton className="w-full" size="lg" pendingText="Sending link…">
        {state?.success ? "Send another link" : "Send reset link"}
      </SubmitButton>
      <Link
        href="/login"
        className="flex items-center justify-center gap-1.5 text-sm font-medium text-navy-600 hover:text-navy-950"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to log in
      </Link>
    </form>
  );
}
