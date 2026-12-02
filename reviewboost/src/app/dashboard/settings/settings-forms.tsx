"use client";

import { useActionState, useState } from "react";
import { deleteAccount, updateProfile } from "@/app/dashboard/actions";
import { updatePassword } from "@/app/(auth)/actions";
import { Field, FieldError, inputClass, Label } from "@/components/ui/input";
import { PasswordField } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export function ProfileForm({
  email,
  fullName,
  timezone,
  zones,
}: {
  email: string;
  fullName: string;
  timezone: string;
  zones: string[];
}) {
  const [state, action] = useActionState(updateProfile, null);
  const [name, setName] = useState(fullName);
  const [tz, setTz] = useState(timezone);

  return (
    <form action={action} className="space-y-5">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Full name"
          name="fullName"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          maxLength={120}
          errors={state?.fieldErrors?.fullName}
        />
        <Field label="Email" value={email} readOnly disabled hint="Contact support to change your email." />
      </div>
      <div>
        <Label htmlFor="timezone" className="mb-1.5">
          Time zone
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            id="timezone"
            name="timezone"
            value={tz}
            onChange={(e) => setTz(e.target.value)}
            className={cn(inputClass, "sm:max-w-sm")}
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="text-left text-[13px] font-medium text-navy-600 hover:text-navy-950 sm:px-2"
            onClick={() => {
              try {
                const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
                if (zones.includes(local)) setTz(local);
              } catch {
                /* ignore */
              }
            }}
          >
            Use this device&apos;s time zone
          </button>
        </div>
        <FieldError errors={state?.fieldErrors?.timezone} />
      </div>
      <SubmitButton pendingText="Saving…">Save profile</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm({ email }: { email: string | null }) {
  const [state, action] = useActionState(updatePassword, null);
  return (
    <form action={action} className="space-y-5">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <input type="hidden" name="redirectTo" value="settings" />
      {email && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
      <div className="grid gap-5 sm:grid-cols-2">
        <PasswordField
          label="New password"
          name="password"
          autoComplete="new-password"
          minLength={8}
          required
          errors={state?.fieldErrors?.password}
        />
        <PasswordField
          label="Confirm new password"
          name="confirm"
          autoComplete="new-password"
          required
          errors={state?.fieldErrors?.confirm}
        />
      </div>
      <SubmitButton pendingText="Updating…">Update password</SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccount, null);
  const [confirm, setConfirm] = useState("");
  return (
    <form
      action={action}
      className="space-y-4"
      onSubmit={(e) => {
        if (!window.confirm("Delete your account permanently? This cannot be undone.")) e.preventDefault();
      }}
    >
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        label="Type DELETE to confirm"
        name="confirm"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        autoComplete="off"
        className="max-w-xs"
        errors={state?.fieldErrors?.confirm}
      />
      <SubmitButton variant="danger" disabled={confirm.trim().toUpperCase() !== "DELETE"} pendingText="Deleting account…">
        Delete my account
      </SubmitButton>
    </form>
  );
}
