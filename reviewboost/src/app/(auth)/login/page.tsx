import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton, AuthHeader } from "@/components/auth/auth-header";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <AuthHeader title="Welcome back" description="Log in to your ReviewBoost dashboard." />
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "";
  return <LoginForm next={next} linkError={params.error === "link"} />;
}
