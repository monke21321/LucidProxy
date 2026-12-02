import type { PlanId } from "@/lib/plans";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  timezone: string;
};

export type Subscription = {
  id: string;
  user_id: string;
  status: string;
  plan: PlanId | null;
  price_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  trial_end: string | null;
  created_at: string;
};

export type Business = {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  business_type: string;
  location: string | null;
  google_review_url: string;
  logo_path: string | null;
  qr_fg_color: string;
  qr_bg_color: string;
  qr_include_logo: boolean;
  created_at: string;
  updated_at: string;
};

export type DailyStat = { day: string; qr_scans: number; link_clicks: number };

export type Breakdown = {
  devices: Partial<Record<"mobile" | "tablet" | "desktop" | "unknown", number>>;
  /** ISO weekday (1 = Monday) → count */
  weekdays: Record<string, number>;
  /** Hour of day (0-23) → count */
  hours: Record<string, number>;
};

export type BusinessStats = {
  business_id: string;
  qr_scans_period: number;
  link_clicks_period: number;
  qr_scans_total: number;
  link_clicks_total: number;
};

/** Shape returned by form Server Actions to useActionState. */
export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
} | null;
