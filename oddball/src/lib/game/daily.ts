import { QUESTIONS } from '@/data/questions';

/** Set #1 went live on this local calendar date. */
export const LAUNCH = { year: 2026, month: 10, day: 1 } as const;
export const DAILY_LENGTH = 6;
const DAY_MS = 86_400_000;

/** Days since 1970-01-01 for a local calendar date (DST-safe). */
function civilDayIndex(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

const LAUNCH_INDEX = civilDayIndex(LAUNCH.year, LAUNCH.month, LAUNCH.day);

/** Daily set number for the player's local date. Set #1 = launch day. */
export function dayNumberFor(date: Date): number {
  return civilDayIndex(date.getFullYear(), date.getMonth() + 1, date.getDate()) - LAUNCH_INDEX + 1;
}

/** Local calendar date that a set number belongs to. */
export function dateForDay(dayNumber: number): Date {
  const utc = new Date((LAUNCH_INDEX + dayNumber - 1) * DAY_MS);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

export function formatDayDate(dayNumber: number, opts: Intl.DateTimeFormatOptions = {}): string {
  return dateForDay(dayNumber).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...opts,
  });
}

/** Milliseconds until the player's next local midnight. */
export function msUntilNextDay(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
}

export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

// --- Seeded randomness -----------------------------------------------------

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// --- Daily selection -------------------------------------------------------

const ALL_IDS = QUESTIONS.map((q) => q.id).sort();
const cycleCache = new Map<number, string[]>();

function cycle(n: number): string[] {
  let c = cycleCache.get(n);
  if (!c) {
    c = shuffle(ALL_IDS, mulberry32(hashString(`oddball-cycle-${n}`)));
    cycleCache.set(n, c);
  }
  return c;
}

/**
 * Prompts for a daily set. Every prompt is used once per cycle through the
 * bank before any repeats, and a set never contains the same prompt twice.
 */
export function dailyQuestionIds(dayNumber: number, length = DAILY_LENGTH): string[] {
  const size = ALL_IDS.length;
  let pos = Math.max(0, dayNumber - 1) * length;
  const picked: string[] = [];
  let guard = 0;
  while (picked.length < length && guard < size * 3) {
    const id = cycle(Math.floor(pos / size))[pos % size]!;
    if (!picked.includes(id)) picked.push(id);
    pos++;
    guard++;
  }
  return picked;
}

/** Random prompts for free play (not seeded, avoids recent repeats when possible). */
export function randomQuestionIds(pool: string[], count: number, avoid: string[] = []): string[] {
  const fresh = pool.filter((id) => !avoid.includes(id));
  const base = fresh.length >= count ? fresh : pool;
  return shuffle(base, Math.random).slice(0, Math.min(count, base.length));
}
