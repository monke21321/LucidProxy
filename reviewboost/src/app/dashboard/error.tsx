"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center rounded-2xl border border-navy-100 bg-white px-6 py-16 text-center shadow-card">
      <div className="flex size-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-lg font-semibold text-navy-950">We couldn&apos;t load this page</h1>
      <p className="mt-2 max-w-md text-[15px] text-navy-500">
        This is usually a temporary connection problem. Your data is safe.
        {error.digest ? ` (Error code ${error.digest})` : ""}
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
