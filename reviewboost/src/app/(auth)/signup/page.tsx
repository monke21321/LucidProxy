import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton, AuthHeader } from "@/components/auth/auth-header";
import { isPlanId, PLANS } from "@/lib/plans";
import { getTrialDays } from "@/lib/billing-config";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <>
      <AuthHeader
        title="Create your account"
        description="Set up your business and get your QR code in minutes."
      />
      <Suspense fallback={<AuthFormSkeleton fields={3} />}>
        <SignupFormWithParams searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SignupFormWithParams({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const params = await searchParams;
  const plan = isPlanId(params.plan) ? PLANS[params.plan] : null;
  return (
    <SignupForm
      plan={plan ? { id: plan.id, name: plan.name, price: plan.price } : null}
      trialDays={getTrialDays()}
    />
  );
}
