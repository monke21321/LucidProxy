"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccount, getBusinesses, requireUser } from "@/lib/dal";
import { LOGO_BUCKET } from "@/lib/env";
import { getStripe } from "@/lib/stripe";
import {
  businessSchema,
  DEFAULT_QR_BG,
  DEFAULT_QR_FG,
  isValidTimeZone,
  normalizeReviewUrl,
  profileSchema,
  qrColorProblem,
} from "@/lib/validation";
import type { FormState } from "@/lib/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function str(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

type DbError = { code?: string; message: string; hint?: string | null };

function friendlyDbError(error: DbError): string {
  if (error.hint === "plan_required" || error.hint === "plan_limit") return error.message;
  if (error.code === "23514") {
    if (error.message.includes("google_review_url")) return "That review link isn't a Google link.";
    return "Some details aren't valid. Please check the form and try again.";
  }
  console.error("[businesses]", error);
  return "We couldn't save your business. Please try again.";
}

/** Parse + validate the business form. Returns the row to write, or form errors. */
async function parseBusinessForm(formData: FormData, userId: string, canCustomize: boolean) {
  const parsed = businessSchema.safeParse({
    name: str(formData, "name"),
    businessType: str(formData, "businessType"),
    location: str(formData, "location"),
    googleReviewUrl: str(formData, "googleReviewUrl"),
    logoPath: str(formData, "logoPath"),
    qrFgColor: str(formData, "qrFgColor") || DEFAULT_QR_FG,
    qrBgColor: str(formData, "qrBgColor") || DEFAULT_QR_BG,
    qrIncludeLogo: formData.get("qrIncludeLogo") === "on",
  });

  const fieldErrors: Record<string, string[]> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return { fieldErrors } as const;
  }

  const input = parsed.data;
  const review = normalizeReviewUrl(input.googleReviewUrl);
  if ("error" in review) fieldErrors.googleReviewUrl = [review.error];

  if (input.logoPath && !input.logoPath.startsWith(`${userId}/`)) {
    fieldErrors.logoPath = ["Please upload your logo again."];
  }

  let fg = DEFAULT_QR_FG;
  let bg = DEFAULT_QR_BG;
  let includeLogo = false;
  if (canCustomize) {
    fg = input.qrFgColor.toUpperCase();
    bg = input.qrBgColor.toUpperCase();
    includeLogo = input.qrIncludeLogo && Boolean(input.logoPath);
    const colorProblem = qrColorProblem(fg, bg);
    if (colorProblem) fieldErrors.qrColors = [colorProblem];
  }

  if (Object.keys(fieldErrors).length) return { fieldErrors } as const;

  return {
    row: {
      name: input.name,
      business_type: input.businessType,
      location: input.location,
      google_review_url: "url" in review ? review.url : "",
      logo_path: input.logoPath,
      qr_fg_color: fg,
      qr_bg_color: bg,
      qr_include_logo: includeLogo,
    },
  } as const;
}

async function removeLogo(path: string | null | undefined) {
  if (!path) return;
  const supabase = await createClient();
  const { error } = await supabase.storage.from(LOGO_BUCKET).remove([path]);
  if (error) console.warn("[logos] could not remove old logo", error.message);
}

export async function createBusiness(_prev: FormState, formData: FormData): Promise<FormState> {
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  if (!account.plan) return { error: "Choose a plan before adding a business." };
  if (businesses.length >= account.plan.businessLimit) {
    return {
      error: `Your ${account.plan.name} plan includes ${account.plan.businessLimit} business${account.plan.businessLimit === 1 ? "" : "es"}. Upgrade to add more.`,
    };
  }

  const result = await parseBusinessForm(formData, account.user.id, account.plan.customQr);
  if ("fieldErrors" in result) return { fieldErrors: result.fieldErrors, error: "Please fix the highlighted fields." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("businesses").insert(result.row).select("id").single();
  if (error) return { error: friendlyDbError(error) };

  redirect(`/dashboard?b=${data.id}&created=1`);
}

export async function updateBusiness(businessId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID_RE.test(businessId)) return { error: "Business not found." };
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const existing = businesses.find((b) => b.id === businessId);
  if (!existing) return { error: "Business not found." };

  const result = await parseBusinessForm(formData, account.user.id, Boolean(account.plan?.customQr));
  if ("fieldErrors" in result) return { fieldErrors: result.fieldErrors, error: "Please fix the highlighted fields." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update(result.row)
    .eq("id", businessId)
    .eq("user_id", account.user.id);
  if (error) return { error: friendlyDbError(error) };

  if (existing.logo_path && existing.logo_path !== result.row.logo_path) {
    await removeLogo(existing.logo_path);
  }

  refresh();
  return { success: "Changes saved. Your QR code and review link are up to date." };
}

export async function deleteBusiness(businessId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID_RE.test(businessId)) return { error: "Business not found." };
  const user = await requireUser();
  const businesses = await getBusinesses();
  const existing = businesses.find((b) => b.id === businessId);
  if (!existing) return { error: "Business not found." };

  if (str(formData, "confirm").trim() !== existing.name) {
    return { fieldErrors: { confirm: ["Type the business name exactly to confirm."] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("businesses").delete().eq("id", businessId).eq("user_id", user.id);
  if (error) {
    console.error("[businesses] delete failed", error);
    return { error: "We couldn't delete this business. Please try again." };
  }
  await removeLogo(existing.logo_path);
  redirect("/dashboard/businesses?deleted=1");
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({ fullName: str(formData, "fullName"), timezone: str(formData, "timezone") });
  if (!parsed.success) return { fieldErrors: { fullName: [parsed.error.issues[0]?.message ?? "Invalid name."] } };
  if (!isValidTimeZone(parsed.data.timezone)) return { fieldErrors: { timezone: ["Choose a valid time zone."] } };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName || null, timezone: parsed.data.timezone })
    .eq("id", user.id);
  if (error) {
    console.error("[profile] update failed", error);
    return { error: "We couldn't save your profile. Please try again." };
  }
  refresh();
  return { success: "Profile saved." };
}

/**
 * Permanently delete the account: cancels any Stripe subscription, removes
 * uploaded logos, then deletes the auth user (which cascades to all data).
 */
export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const account = await getAccount();
  if (str(formData, "confirm").trim().toUpperCase() !== "DELETE") {
    return { fieldErrors: { confirm: ['Type DELETE to confirm.'] } };
  }

  const admin = createAdminClient();
  const userId = account.user.id;

  try {
    const { data: subs } = await admin.from("subscriptions").select("id, status").eq("user_id", userId);
    const live = (subs ?? []).filter((s) => !["canceled", "incomplete_expired"].includes(s.status as string));
    if (live.length) {
      const stripe = getStripe();
      for (const sub of live) await stripe.subscriptions.cancel(sub.id as string);
    }
  } catch (error) {
    console.error("[account] could not cancel subscription", error);
    return {
      error: "We couldn't cancel your subscription, so your account wasn't deleted. Please try again or cancel it from Billing first.",
    };
  }

  const { data: files } = await admin.storage.from(LOGO_BUCKET).list(userId, { limit: 1000 });
  if (files?.length) {
    await admin.storage.from(LOGO_BUCKET).remove(files.map((f) => `${userId}/${f.name}`));
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    console.error("[account] delete failed", error);
    return { error: "We couldn't delete your account. Please try again." };
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/?account=deleted");
}
