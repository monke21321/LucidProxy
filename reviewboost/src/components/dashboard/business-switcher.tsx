"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Select that swaps the `b` (business) search param. */
export function BusinessSwitcher({
  businesses,
  value,
  allowAll = false,
  className,
}: {
  businesses: { id: string; name: string; location: string | null }[];
  value: string;
  allowAll?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  return (
    <div className={cn("relative", className)}>
      <label htmlFor="business-switcher" className="sr-only">
        Business
      </label>
      <select
        id="business-switcher"
        value={value}
        onChange={(e) => {
          const params = new URLSearchParams(searchParams.toString());
          params.delete("created");
          if (e.target.value === "all") params.delete("b");
          else params.set("b", e.target.value);
          startTransition(() => router.push(`${pathname}?${params.toString()}`, { scroll: false }));
        }}
        className="h-10 w-full appearance-none rounded-lg border border-navy-200 bg-white pl-3 pr-9 text-sm font-medium text-navy-950 shadow-[0_1px_1px_rgb(11_21_48/0.03)] outline-none transition focus:border-navy-500 focus:ring-4 focus:ring-navy-500/10 sm:w-64"
      >
        {allowAll && <option value="all">All businesses</option>}
        {businesses.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
            {b.location ? ` · ${b.location}` : ""}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-navy-400">
        {pending ? <Spinner className="size-4" /> : <ChevronDown className="size-4" />}
      </span>
    </div>
  );
}
