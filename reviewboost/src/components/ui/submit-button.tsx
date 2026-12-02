"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";

/** A submit button that shows a spinner while its parent <form> is submitting. */
export function SubmitButton({
  children,
  pendingText,
  variant,
  size,
  className,
  disabled,
  name,
  value,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  disabled?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      className={className}
      loading={pending}
      disabled={disabled}
      name={name}
      value={value}
    >
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
