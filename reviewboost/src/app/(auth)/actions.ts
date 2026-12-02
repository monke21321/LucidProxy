"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl, isSupabaseConfigured } from "@/lib/env";
import { emailSchema, isValidTimeZone, passwordSchema } from "@/lib/validation";
import { isPlanId } from "@/lib/plans";
import { safeNextPath } from "@/lib/utils";
import type { FormState } from "@/lib/types";

const NOT_CONFIGURED: FormState = {
  error: "Sign-in isn't available yet: the site owner needs to add their Supabase keys.",
};

function str(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const email = emailSchema.safeParse(str(formData, "email").trim().toLowerCase());
  const password = str(formData, "password");
  if (!email.success) return { fieldErrors: { email: ["Enter a valid email address."] } };
  if (!password) return { fieldErrors: { password: ["Enter your password."] } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: email.data, password });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Please confirm your email address first. Check your inbox for the link we sent." };
    }
    if (error.status === 429) return { error: "Too many attempts. Please wait a minute and try again." };
    if (error.code === "invalid_credentials" || error.status === 400) {
      return { error: "Incorrect email or password." };
    }
    console.error("[auth] sign-in failed", error);
    return { error: "We couldn't sign you in right now. Please try again." };
  }

  redirect(safeNextPath(str(formData, "next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const fullName = str(formData, "fullName").trim().slice(0, 120);
  const email = emailSchema.safeParse(str(formData, "email").trim().toLowerCase());
  const password = passwordSchema.safeParse(str(formData, "password"));
  const plan = str(formData, "plan");
  const tz = str(formData, "timezone");

  const fieldErrors: Record<string, string[]> = {};
  if (!fullName) fieldErrors.fullName = ["Enter your name."];
  if (!email.success) fieldErrors.email = ["Enter a valid email address."];
  if (!password.success) fieldErrors.password = [password.error.issues[0]?.message ?? "Choose a stronger password."];
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const next = isPlanId(plan) ? `/dashboard/billing?plan=${plan}` : "/dashboard";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.data!,
    password: password.data!,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
      data: { full_name: fullName, timezone: isValidTimeZone(tz) ? tz : "UTC" },
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      return { error: "An account with this email already exists. Try logging in instead." };
    }
    if (error.code === "weak_password") {
      return { fieldErrors: { password: [error.message] } };
    }
    if (error.status === 429) return { error: "Too many sign-up attempts. Please wait a minute and try again." };
    console.error("[auth] sign-up failed", error);
    return { error: "We couldn't create your account right now. Please try again." };
  }

  // Email confirmation disabled in Supabase: the user is signed in already.
  if (data.session) redirect(next);

  return {
    success: `We sent a confirmation link to ${email.data}. Open it to activate your account. (Check your spam folder if you don't see it.)`,
  };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const email = emailSchema.safeParse(str(formData, "email").trim().toLowerCase());
  if (!email.success) return { fieldErrors: { email: ["Enter a valid email address."] } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${getSiteUrl()}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });

  if (error?.status === 429) {
    return { error: "Too many reset requests. Please wait a few minutes and try again." };
  }
  if (error) console.error("[auth] password reset request failed", error);

  // Same response whether or not the account exists, to avoid revealing emails.
  return {
    success: `If an account exists for ${email.data}, we've emailed a link to reset your password. The link expires in one hour.`,
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const password = passwordSchema.safeParse(str(formData, "password"));
  const confirm = str(formData, "confirm");
  if (!password.success) {
    return { fieldErrors: { password: [password.error.issues[0]?.message ?? "Choose a stronger password."] } };
  }
  if (password.data !== confirm) return { fieldErrors: { confirm: ["Passwords don't match."] } };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return { error: "Your reset link has expired. Please request a new one." };
  }

  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) {
    if (error.code === "same_password") {
      return { fieldErrors: { password: ["Choose a password different from your current one."] } };
    }
    if (error.code === "weak_password") return { fieldErrors: { password: [error.message] } };
    console.error("[auth] password update failed", error);
    return { error: "We couldn't update your password. Please try again." };
  }

  const redirectTo = str(formData, "redirectTo");
  redirect(redirectTo === "settings" ? "/dashboard/settings?updated=password" : "/dashboard?updated=password");
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
