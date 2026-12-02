import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFormSkeleton, AuthHeader } from "@/components/auth/auth-header";
import { Alert } from "@/components/ui/alert";
import { getCurrentUser } from "@/lib/dal";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeader title="Choose a new password" description="Pick a strong password you don't use anywhere else." />
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <ResetPasswordGate />
      </Suspense>
    </>
  );
}

async function ResetPasswordGate() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="space-y-5">
        <Alert tone="warning" title="This reset link has expired">
          For your security, reset links work once and expire after an hour.
        </Alert>
        <Link
          href="/forgot-password"
          className="flex h-12 w-full items-center justify-center rounded-lg bg-navy-950 text-[15px] font-medium text-white transition-colors hover:bg-navy-800"
        >
          Request a new link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm email={user.email} />;
}
