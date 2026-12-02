import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { isActiveStatus, isPlanId, PLANS, type Plan } from "@/lib/plans";
import type { Breakdown, Business, BusinessStats, DailyStat, Profile, Subscription } from "@/lib/types";

// Data Access Layer: every read goes through the signed-in user's Supabase
// session, so Row Level Security guarantees users only see their own data.

export type SessionUser = { id: string; email: string | null };

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  // Always evaluate per request, never at build time.
  await connection();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub, email: (data.claims.email as string | undefined) ?? null };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export type Account = {
  user: SessionUser;
  profile: Profile;
  /** The subscription in effect, or the most recent one if none is active. */
  subscription: Subscription | null;
  /** The plan currently in effect, or null when the account has no active plan. */
  plan: Plan | null;
  hasUsedTrial: boolean;
};

export const getAccount = cache(async (): Promise<Account> => {
  const user = await requireUser();
  const supabase = await createClient();

  const [profileRes, subsRes] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, timezone").eq("id", user.id).maybeSingle(),
    supabase.from("subscriptions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);

  if (profileRes.error) throw new Error(`Could not load your profile: ${profileRes.error.message}`);
  if (subsRes.error) throw new Error(`Could not load your subscription: ${subsRes.error.message}`);

  const subscriptions = (subsRes.data ?? []) as Subscription[];
  const active = subscriptions
    .filter((s) => isActiveStatus(s.status) && isPlanId(s.plan))
    .sort((a, b) => PLANS[b.plan!].businessLimit - PLANS[a.plan!].businessLimit)[0];

  const profile: Profile = (profileRes.data as Profile | null) ?? {
    id: user.id,
    email: user.email,
    full_name: null,
    timezone: "UTC",
  };

  return {
    user,
    profile,
    subscription: active ?? subscriptions[0] ?? null,
    plan: active ? PLANS[active.plan!] : null,
    hasUsedTrial: subscriptions.length > 0,
  };
});

export const getBusinesses = cache(async (): Promise<Business[]> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(`Could not load your businesses: ${error.message}`);
  return (data ?? []) as Business[];
});

export async function getBusinessOrNotFound(id: string): Promise<Business> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const businesses = await getBusinesses();
  const business = businesses.find((b) => b.id === id);
  if (!business) notFound();
  return business;
}

/**
 * QR codes stay live while the owner has an active plan and the business is
 * within the plan's limit (oldest first). Mirrors resolve_review_link().
 */
export function isBusinessLive(businesses: Business[], businessId: string, plan: Plan | null) {
  if (!plan) return false;
  const index = businesses.findIndex((b) => b.id === businessId);
  return index !== -1 && index < plan.businessLimit;
}

// ---------------------------------------------------------------- analytics

export async function getDailyStats(days: number, timezone: string, businessId?: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_daily", {
    p_days: days,
    p_business_id: businessId ?? null,
    p_tz: timezone,
  });
  if (error) throw new Error(`Could not load analytics: ${error.message}`);
  return ((data ?? []) as DailyStat[]).map((d) => ({
    // Calendar day as YYYY-MM-DD (PostgREST returns dates in this form).
    day: String(d.day).slice(0, 10),
    qr_scans: Number(d.qr_scans),
    link_clicks: Number(d.link_clicks),
  }));
}

export async function getTotals(businessId?: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_totals", { p_business_id: businessId ?? null });
  if (error) throw new Error(`Could not load analytics: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as { qr_scans: number; link_clicks: number } | undefined;
  return { qrScans: Number(row?.qr_scans ?? 0), linkClicks: Number(row?.link_clicks ?? 0) };
}

export async function getBreakdown(days: number, timezone: string, businessId?: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_breakdown", {
    p_days: days,
    p_business_id: businessId ?? null,
    p_tz: timezone,
  });
  if (error) throw new Error(`Could not load analytics: ${error.message}`);
  return (data ?? { devices: {}, weekdays: {}, hours: {} }) as Breakdown;
}

export async function getStatsByBusiness(days: number, timezone: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_by_business", { p_days: days, p_tz: timezone });
  if (error) throw new Error(`Could not load analytics: ${error.message}`);
  return ((data ?? []) as BusinessStats[]).map((r) => ({
    business_id: r.business_id,
    qr_scans_period: Number(r.qr_scans_period),
    link_clicks_period: Number(r.link_clicks_period),
    qr_scans_total: Number(r.qr_scans_total),
    link_clicks_total: Number(r.link_clicks_total),
  }));
}
