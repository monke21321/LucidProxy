import "server-only";
import { createHash } from "node:crypto";

// Link-preview fetchers, crawlers and scripts. These hit review links when a
// link is pasted into a chat or email, so counting them would inflate stats.
// "bot" covers Slackbot, Discordbot, TelegramBot, LinkedInBot, Pinterestbot,
// Twitterbot, Googlebot, etc. — while still counting real people who open the
// link inside those apps' built-in browsers.
const BOT_RE =
  /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp\/|embedly|skypeuripreview|vkshare|google-inspectiontool|googleother|bingpreview|headlesschrome|lighthouse|pagespeed|curl\/|wget\/|python-requests|python-urllib|go-http-client|okhttp|axios\/|node-fetch|undici|java\/|libwww|scrapy|uptime|validator/i;

export function isBot(userAgent: string | null) {
  if (!userAgent) return true;
  return BOT_RE.test(userAgent);
}

export type Device = "mobile" | "tablet" | "desktop" | "unknown";

export function detectDevice(userAgent: string | null): Device {
  if (!userAgent) return "unknown";
  if (/ipad|tablet|playbook|silk|kindle|(android(?!.*mobile))/i.test(userAgent)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile|windows phone/i.test(userAgent)) return "mobile";
  return "desktop";
}

/**
 * A salted, daily-rotating hash of IP + user agent. It is only used to ignore
 * rapid repeat hits (e.g. someone refreshing the page) — raw IPs are never
 * stored, and the hash cannot be linked across days.
 */
export function visitorHash(ip: string | null, userAgent: string | null) {
  if (!ip) return null;
  const salt = process.env.ANALYTICS_SALT || "reviewboost-default-salt";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${salt}|${day}|${ip}|${userAgent ?? ""}`)
    .digest("hex")
    .slice(0, 40);
}

export function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return headers.get("x-real-ip");
}
