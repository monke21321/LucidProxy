"use client";

import { useActionState } from "react";
import { updatePassword } from "../actions";
import { PasswordField } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

export function ResetPasswordForm({ email }: { email: string | null }) {
  const [state, action] = useActionState(updatePassword, null);

  return (
    <form action={action} className="space-y-5" noValidate>
      {email && (
        <p className="text-sm text-navy-500">
          Resetting the password for <strong className="text-navy-950">{email}</strong>
        </p>
      )}
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {/* Helps password managers associate the new password with the account. */}
      {email && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        autoFocus
        hint="At least 8 characters."
        errors={state?.fieldErrors?.password}
      />
      <PasswordField
        label="Confirm new password"
        name="confirm"
        autoComplete="new-password"
        required
        errors={state?.fieldErrors?.confirm}
      />
      <SubmitButton className="w-full" size="lg" pendingText="Updating password…">
        Update password
      </SubmitButton>
    </form>
  );
}
