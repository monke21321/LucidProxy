// Plan catalogue shared by the marketing site, dashboard and billing code.
// Business limits must stay in sync with public.plan_business_limit() in the
// database migration.

export type PlanId = "starter" | "pro" | "business";

export type Plan = {
  id: PlanId;
  name: string;
  price: number;
  tagline: string;
  businessLimit: number;
  /** Longest analytics window available, in days. */
  analyticsDays: number;
  advancedAnalytics: boolean;
  customQr: boolean;
  features: string[];
  highlighted?: boolean;
};

export const PLANS: Record<PlanId, Plan> = {
  starter: {
    id: "starter",
    name: "Starter",
    price: 9,
    tagline: "For a single shop, salon or restaurant.",
    businessLimit: 1,
    analyticsDays: 30,
    advancedAnalytics: false,
    customQr: false,
    features: [
      "1 business",
      "QR code generation",
      "Basic analytics",
      "Shareable review link",
      "Print-ready table card",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 19,
    tagline: "For growing businesses that want more insight.",
    businessLimit: 3,
    analyticsDays: 90,
    advancedAnalytics: true,
    customQr: true,
    highlighted: true,
    features: [
      "3 businesses",
      "Advanced analytics",
      "Custom QR codes (colors & logo)",
      "Device & time-of-day insights",
      "CSV export",
    ],
  },
  business: {
    id: "business",
    name: "Business",
    price: 39,
    tagline: "For multi-location brands and franchises.",
    businessLimit: 10,
    analyticsDays: 90,
    advancedAnalytics: true,
    customQr: true,
    features: [
      "10 businesses",
      "All Pro features",
      "Multiple locations",
      "Per-location QR codes & links",
      "Compare locations side by side",
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ["starter", "pro", "business"];

export function isPlanId(value: unknown): value is PlanId {
  return value === "starter" || value === "pro" || value === "business";
}

export function getPlan(id: PlanId | null | undefined): Plan | null {
  return id ? PLANS[id] : null;
}

/** Subscription statuses that keep an account (and its QR codes) live. */
export const ACTIVE_STATUSES = ["active", "trialing", "past_due"] as const;

export function isActiveStatus(status: string | null | undefined) {
  return !!status && (ACTIVE_STATUSES as readonly string[]).includes(status);
}
