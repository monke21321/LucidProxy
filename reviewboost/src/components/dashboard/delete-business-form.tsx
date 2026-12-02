"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/types";
import { Field } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

export function DeleteBusinessForm({
  action: deleteAction,
  businessName,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  businessName: string;
}) {
  const [state, action] = useActionState(deleteAction, null);
  const [confirm, setConfirm] = useState("");

  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        label={`Type “${businessName}” to confirm`}
        name="confirm"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        autoComplete="off"
        className="max-w-sm"
        errors={state?.fieldErrors?.confirm}
      />
      <SubmitButton variant="danger" disabled={confirm.trim() !== businessName} pendingText="Deleting…">
        Delete business
      </SubmitButton>
    </form>
  );
}
