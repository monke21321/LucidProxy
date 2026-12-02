import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { PLAN_ORDER, PLANS, type Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";

/** The three plan cards. `renderAction` supplies the CTA for each plan. */
export function PricingCards({
  renderAction,
  currentPlanId,
  compact = false,
}: {
  renderAction: (plan: Plan) => ReactNode;
  currentPlanId?: string | null;
  compact?: boolean;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {PLAN_ORDER.map((id) => {
        const plan = PLANS[id];
        const featured = plan.highlighted;
        const current = currentPlanId === id;
        return (
          <div
            key={id}
            className={cn(
              "relative flex flex-col rounded-2xl border p-6 transition-all duration-300 sm:p-7",
              featured
                ? "border-navy-950 bg-navy-950 text-white shadow-lift lg:-translate-y-2"
                : "border-navy-100 bg-white hover:-translate-y-1 hover:shadow-lift",
              current && !featured && "ring-2 ring-navy-950",
            )}
          >
            {featured && (
              <span className="absolute -top-3 left-6 rounded-full bg-star px-3 py-1 text-xs font-semibold text-navy-950">
                Recommended
              </span>
            )}
            <div className="flex items-center justify-between gap-2">
              <h3 className={cn("text-lg font-semibold", featured ? "text-white" : "text-navy-950")}>{plan.name}</h3>
              {current && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    featured ? "bg-white/15 text-white" : "bg-navy-100 text-navy-800",
                  )}
                >
                  Current plan
                </span>
              )}
            </div>
            <p className={cn("mt-1.5 text-sm", featured ? "text-navy-200" : "text-navy-500")}>{plan.tagline}</p>
            <p className="mt-5 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight">${plan.price}</span>
              <span className={cn("text-sm", featured ? "text-navy-300" : "text-navy-500")}>/month</span>
            </p>
            <ul className={cn("mt-6 flex-1 space-y-3 text-sm", compact && "space-y-2.5")}>
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5">
                  <Check
                    className={cn("mt-0.5 size-4 shrink-0", featured ? "text-star" : "text-navy-950")}
                    aria-hidden="true"
                  />
                  <span className={featured ? "text-navy-100" : "text-navy-700"}>{feature}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7">{renderAction(plan)}</div>
          </div>
        );
      })}
    </div>
  );
}
