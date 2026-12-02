"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn } from "../actions";
import { Field } from "@/components/ui/input";
import { PasswordField } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [state, action] = useActionState(signIn, null);
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="space-y-5" noValidate>
      {linkError && !state && (
        <Alert tone="error">That link is invalid or has expired. Log in below or request a new link.</Alert>
      )}
      {state?.error && <Alert tone="error">{state.error}</Alert>}

      <input type="hidden" name="next" value={next} />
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
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        required
        errors={state?.fieldErrors?.password}
        trailing={
          <Link href="/forgot-password" className="text-[13px] font-medium text-navy-600 hover:text-navy-950">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton className="w-full" size="lg" pendingText="Logging in…">
        Log in
      </SubmitButton>

      <p className="text-center text-sm text-navy-500">
        Don&apos;t have an account?{" "}
        <Link href="/signup" className="font-medium text-navy-950 hover:underline">
          Create one
        </Link>
      </p>
    </form>
  );
}
