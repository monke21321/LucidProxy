import type { Metadata } from "next";
import { Suspense } from "react";
import { getAccount } from "@/lib/dal";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { signOut } from "@/app/(auth)/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { ChangePasswordForm, DeleteAccountForm, ProfileForm } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

function timeZones(current: string) {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf("timeZone");
  } catch {
    zones = [];
  }
  if (!zones.includes("UTC")) zones.unshift("UTC");
  if (current && !zones.includes(current)) zones.unshift(current);
  return zones;
}

export default function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  return (
    <Suspense fallback={<PageSkeleton cards={0} />}>
      <Settings searchParams={searchParams} />
    </Suspense>
  );
}

async function Settings({ searchParams }: { searchParams: PageProps<"/dashboard/settings">["searchParams"] }) {
  const params = await searchParams;
  const account = await getAccount();

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Manage your profile and account security." />
      {params.updated === "password" && (
        <Alert tone="success" className="mb-6">
          Your password has been updated.
        </Alert>
      )}

      <div className="space-y-6">
        <Card>
          <CardHeader title="Profile" description="Your time zone is used for daily analytics." />
          <CardBody>
            <ProfileForm
              email={account.user.email ?? account.profile.email ?? ""}
              fullName={account.profile.full_name ?? ""}
              timezone={account.profile.timezone}
              zones={timeZones(account.profile.timezone)}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Password" description="Use at least 8 characters." />
          <CardBody>
            <ChangePasswordForm email={account.user.email} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Sign out" description="Sign out of ReviewBoost on this device." />
          <CardBody>
            <form action={signOut}>
              <SubmitButton variant="secondary" pendingText="Signing out…">
                Sign out
              </SubmitButton>
            </form>
          </CardBody>
        </Card>

        <Card className="border-red-200">
          <CardHeader
            className="border-red-100"
            title="Delete account"
            description="Permanently deletes your account, businesses, logos and analytics, and cancels your subscription. Your QR codes will stop working. This can't be undone."
          />
          <CardBody>
            <DeleteAccountForm />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
