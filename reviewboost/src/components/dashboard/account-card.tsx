import { LogOut } from "lucide-react";
import { getAccount } from "@/lib/dal";
import { signOut } from "@/app/(auth)/actions";

export async function AccountCard() {
  const { profile, user, plan, subscription } = await getAccount();
  const name = profile.full_name || user.email || "Your account";
  const initials =
    (profile.full_name || user.email || "?")
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?";
  const planLabel = plan
    ? `${plan.name} plan${subscription?.status === "trialing" ? " · trial" : ""}`
    : "No active plan";

  return (
    <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy-950 text-xs font-semibold text-white">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-navy-950">{name}</p>
        <p className="truncate text-xs text-navy-500">{planLabel}</p>
      </div>
      <form action={signOut}>
        <button
          type="submit"
          className="inline-flex size-8 items-center justify-center rounded-md text-navy-400 transition-colors hover:bg-navy-50 hover:text-navy-950"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export function AccountCardSkeleton() {
  return (
    <div className="flex items-center gap-3 px-2 py-1.5" aria-hidden="true">
      <div className="skeleton size-9 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <div className="skeleton h-3.5 w-24 rounded" />
        <div className="skeleton h-3 w-16 rounded" />
      </div>
    </div>
  );
}
