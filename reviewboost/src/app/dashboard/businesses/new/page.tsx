import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Lock } from "lucide-react";
import { getAccount, getBusinesses } from "@/lib/dal";
import { getSiteUrl } from "@/lib/env";
import { createBusiness } from "@/app/dashboard/actions";
import { BusinessForm } from "@/components/dashboard/business-form";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Add a business" };

export default function NewBusinessPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={0} />}>
      <NewBusiness />
    </Suspense>
  );
}

async function NewBusiness() {
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const plan = account.plan;

  if (!plan || businesses.length >= plan.businessLimit) {
    return (
      <>
        <PageHeader title="Add a business" />
        <EmptyState
          icon={<Lock className="size-5" />}
          title={plan ? "You've reached your plan's limit" : "Choose a plan first"}
          description={
            plan
              ? `Your ${plan.name} plan includes ${plan.businessLimit} business${plan.businessLimit === 1 ? "" : "es"}. Upgrade to add more locations.`
              : "Pick a plan to create your QR code and review link."
          }
          action={
            <Link href="/dashboard/billing" className={buttonVariants({ size: "lg" })}>
              {plan ? "See plans" : "Choose a plan"}
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={businesses.length ? "Add another business" : "Set up your business"}
        description="Your personalized QR code and review link are created as soon as you save."
      />
      <BusinessForm
        mode="create"
        action={createBusiness}
        userId={account.user.id}
        canCustomize={plan.customQr}
        previewUrl={`${getSiteUrl()}/q/preview`}
      />
    </>
  );
}
