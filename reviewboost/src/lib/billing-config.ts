/** Free-trial length in days for new subscribers (0 = no trial). Server-side only. */
export function getTrialDays() {
  const days = Number.parseInt(process.env.STRIPE_TRIAL_DAYS ?? "14", 10);
  return Number.isFinite(days) && days > 0 ? Math.min(days, 730) : 0;
}
