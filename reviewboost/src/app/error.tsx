"use client";

import { useEffect } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <LogoMark className="size-10" />
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-navy-950">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-navy-500">
        An unexpected error occurred. Please try again. If it keeps happening, contact support
        {error.digest ? ` and mention code ${error.digest}` : ""}.
      </p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className={buttonVariants({ variant: "secondary" })}>
          Home
        </Link>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
