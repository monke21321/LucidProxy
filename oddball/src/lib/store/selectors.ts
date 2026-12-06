import { QUESTIONS } from '@/data/questions';
import { TIER_ORDER } from '@/lib/game/tiers';
import type { TierId } from '@/lib/game/types';
import type { GameRecord } from './index';

export interface Streaks {
  current: number;
  best: number;
  playedToday: boolean;
}

/** Daily streaks count consecutive set numbers. A streak stays alive until a whole day is missed. */
export function dailyStreaks(history: GameRecord[], today: number): Streaks {
  const days = [...new Set(history.filter((r) => r.mode === 'daily' && r.day !== null).map((r) => r.day!))].sort(
    (a, b) => a - b,
  );
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    run = prev !== null && d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const set = new Set(days);
  const playedToday = set.has(today);
  let current = 0;
  let cursor = playedToday ? today : today - 1;
  while (set.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, best, playedToday };
}

export function dailyRecord(history: GameRecord[], day: number): GameRecord | undefined {
  return history.find((r) => r.mode === 'daily' && r.day === day);
}

export function archiveRecord(history: GameRecord[], day: number): GameRecord | undefined {
  return history.find((r) => (r.mode === 'archive' || r.mode === 'daily') && r.day === day);
}

export interface Totals {
  games: number;
  dailies: number;
  prompts: number;
  average: number;
  best: GameRecord | null;
  tiers: Record<TierId | 'miss', number>;
}

export function totals(history: GameRecord[]): Totals {
  const tiers = { obvious: 0, offbeat: 0, obscure: 0, oddball: 0, miss: 0 };
  let prompts = 0;
  let best: GameRecord | null = null;
  let pctSum = 0;
  for (const r of history) {
    for (const o of r.outcomes) {
      prompts++;
      if (o.result === 'valid' && o.tier) tiers[o.tier]++;
      else tiers.miss++;
    }
    if (r.max > 0) pctSum += r.score / r.max;
    if (!best || r.score / Math.max(1, r.max) > best.score / Math.max(1, best.max)) best = r;
  }
  return {
    games: history.length,
    dailies: history.filter((r) => r.mode === 'daily').length,
    prompts,
    average: history.length ? pctSum / history.length : 0,
    best,
    tiers,
  };
}

export interface CollectionProgress {
  found: number;
  total: number;
  byTier: Record<TierId, { found: number; total: number }>;
}

export function collectionProgress(collection: Record<string, string[]>): CollectionProgress {
  const byTier = Object.fromEntries(TIER_ORDER.map((t) => [t, { found: 0, total: 0 }])) as Record<
    TierId,
    { found: number; total: number }
  >;
  let found = 0;
  let total = 0;
  for (const q of QUESTIONS) {
    const got = new Set(collection[q.id] ?? []);
    for (const a of q.answers) {
      total++;
      byTier[a.tier].total++;
      if (got.has(a.canonical)) {
        found++;
        byTier[a.tier].found++;
      }
    }
  }
  return { found, total, byTier };
}
