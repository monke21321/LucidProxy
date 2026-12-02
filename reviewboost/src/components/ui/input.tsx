import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass = cn(
  "block h-10 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-950 shadow-[0_1px_1px_rgb(11_21_48/0.03)]",
  "placeholder:text-navy-400 transition-[border-color,box-shadow] duration-150 outline-none",
  "focus:border-navy-500 focus:ring-4 focus:ring-navy-500/10",
  "aria-invalid:border-red-400 aria-invalid:focus:ring-red-500/10",
  "disabled:cursor-not-allowed disabled:bg-navy-50 disabled:text-navy-400",
);

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(inputClass, className)} {...props} />;
});

export function Label({ htmlFor, children, className }: { htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("block text-[13px] font-medium text-navy-900", className)}>
      {children}
    </label>
  );
}

export function FieldError({ id, errors }: { id?: string; errors?: string[] | string }) {
  const messages = typeof errors === "string" ? [errors] : errors;
  if (!messages?.length) return null;
  return (
    <p id={id} className="mt-1.5 text-[13px] text-red-600" role="alert">
      {messages[0]}
    </p>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
  errors?: string[] | string;
  trailing?: ReactNode;
};

/** Label + input + hint + error, wired up for accessibility. */
export function Field({ label, hint, errors, trailing, id, className, ...props }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const hasError = Boolean(typeof errors === "string" ? errors : errors?.length);
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Label htmlFor={inputId}>{label}</Label>
        {trailing}
      </div>
      <Input
        id={inputId}
        aria-invalid={hasError || undefined}
        aria-describedby={[hasError ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {hint && !hasError && (
        <p id={hintId} className="mt-1.5 text-[13px] text-navy-500">
          {hint}
        </p>
      )}
      <FieldError id={errorId} errors={errors} />
    </div>
  );
}
