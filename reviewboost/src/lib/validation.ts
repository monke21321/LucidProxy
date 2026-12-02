import { z } from "zod";

// Hosts we accept as review destinations. Mirrors the CHECK constraint on
// businesses.google_review_url so the app and database agree.
const GOOGLE_HOST_RE = /^([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)$/i;
const PLACE_ID_RE = /^[A-Za-z0-9_-]{20,300}$/;
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export const DEFAULT_QR_FG = "#0B1530";
export const DEFAULT_QR_BG = "#FFFFFF";

export const BUSINESS_TYPES = [
  "Restaurant",
  "Cafe",
  "Bar",
  "Bakery",
  "Hair salon",
  "Barbershop",
  "Nail salon",
  "Spa",
  "Gym",
  "Dental clinic",
  "Medical practice",
  "Veterinary clinic",
  "Auto repair",
  "Retail store",
  "Hotel",
  "Real estate",
  "Home services",
  "Cleaning service",
  "Law firm",
  "Other",
];

/**
 * Accepts a Google review link (with or without https://) or a bare Google
 * Place ID, and returns a normalized https URL — or an error message.
 */
export function normalizeReviewUrl(input: string): { url: string } | { error: string } {
  const value = input.trim();
  if (!value) return { error: "Add your Google review link." };

  if (PLACE_ID_RE.test(value) && !value.includes(".")) {
    return { url: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(value)}` };
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return { error: "That doesn't look like a valid link." };
  }

  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { error: "That doesn't look like a valid link." };
  }
  if (!GOOGLE_HOST_RE.test(url.hostname)) {
    return {
      error: "Use your Google review link (for example https://g.page/r/…/review). Links to other sites aren't supported.",
    };
  }
  const normalized = url.toString();
  if (normalized.length > 2048) return { error: "That link is too long." };
  return { url: normalized };
}

function channel(hex: string, offset: number) {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string) {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

export function contrastRatio(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** QR codes scan reliably with dark modules on a light background and strong contrast. */
export function qrColorProblem(fg: string, bg: string): string | null {
  if (!HEX_RE.test(fg) || !HEX_RE.test(bg)) return "Colors must be hex values like #0B1530.";
  if (luminance(fg) >= luminance(bg)) return "Use a darker code color than the background so phones can scan it.";
  if (contrastRatio(fg, bg) < 4) return "These colors are too similar to scan reliably. Increase the contrast.";
  return null;
}

export const businessSchema = z.object({
  name: z.string().trim().min(1, "Enter your business name.").max(100, "Keep the name under 100 characters."),
  businessType: z.string().trim().min(1, "Choose a business type.").max(60, "Keep the type under 60 characters."),
  location: z
    .string()
    .trim()
    .max(100, "Keep the location under 100 characters.")
    .transform((v) => (v ? v : null)),
  googleReviewUrl: z.string(),
  logoPath: z
    .string()
    .trim()
    .max(300)
    .transform((v) => (v ? v : null)),
  qrFgColor: z.string().regex(HEX_RE, "Pick a valid color."),
  qrBgColor: z.string().regex(HEX_RE, "Pick a valid color."),
  qrIncludeLogo: z.boolean(),
});

export type BusinessInput = z.infer<typeof businessSchema>;

export const profileSchema = z.object({
  fullName: z.string().trim().max(120, "Keep your name under 120 characters."),
  timezone: z.string().trim().min(1).max(64),
});

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use at most 72 characters.");

export const emailSchema = z.email("Enter a valid email address.").max(254);

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
