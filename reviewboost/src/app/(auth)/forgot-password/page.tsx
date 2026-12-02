import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton, AuthHeader } from "@/components/auth/auth-header";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <>
      <AuthHeader
        title="Reset your password"
        description="Enter the email you signed up with and we'll send you a link to choose a new password."
      />
      <Suspense fallback={<AuthFormSkeleton fields={1} />}>
        <FormWithParams searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function FormWithParams({ searchParams }: { searchParams: PageProps<"/forgot-password">["searchParams"] }) {
  const params = await searchParams;
  return <ForgotPasswordForm expired={params.error === "expired"} />;
}
