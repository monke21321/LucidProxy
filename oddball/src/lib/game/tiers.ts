import type { CategoryId, OutcomeResult, TierId } from './types';

export interface TierMeta {
  id: TierId;
  name: string;
  points: number;
  /** Shape glyph so tiers never rely on colour alone. */
  glyph: string;
  /** Emoji used in shared results. */
  emoji: string;
  blurb: string;
}

export const TIERS: Record<TierId, TierMeta> = {
  obvious: {
    id: 'obvious',
    name: 'Obvious',
    points: 25,
    glyph: '●',
    emoji: '⚪',
    blurb: 'The answer most people reach for first.',
  },
  offbeat: {
    id: 'offbeat',
    name: 'Offbeat',
    points: 50,
    glyph: '◆',
    emoji: '🟢',
    blurb: 'A step off the beaten path.',
  },
  obscure: {
    id: 'obscure',
    name: 'Obscure',
    points: 75,
    glyph: '▲',
    emoji: '🟣',
    blurb: 'Only a handful of people think of this one.',
  },
  oddball: {
    id: 'oddball',
    name: 'Oddball',
    points: 100,
    glyph: '★',
    emoji: '🟠',
    blurb: 'Almost nobody says this. Take a bow.',
  },
};

export const TIER_ORDER: TierId[] = ['obvious', 'offbeat', 'obscure', 'oddball'];

export const MISS_META = {
  miss: { name: 'Miss', glyph: '✕', emoji: '⚫', blurb: 'Out of strikes — nothing on the board.' },
  timeout: { name: 'Out of time', glyph: '○', emoji: '⚫', blurb: 'The clock ran out.' },
} as const;

export const MAX_POINTS_PER_QUESTION = TIERS.oddball.points;

export function outcomeGlyph(result: OutcomeResult, tier: TierId | null): string {
  if (result === 'valid' && tier) return TIERS[tier].glyph;
  return result === 'timeout' ? MISS_META.timeout.glyph : MISS_META.miss.glyph;
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  short: string;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  geography: { id: 'geography', name: 'Geography', short: 'Geo' },
  science: { id: 'science', name: 'Science', short: 'Science' },
  nature: { id: 'nature', name: 'Nature', short: 'Nature' },
  food: { id: 'food', name: 'Food & Drink', short: 'Food' },
  sport: { id: 'sport', name: 'Sport & Games', short: 'Sport' },
  words: { id: 'words', name: 'Words & Language', short: 'Words' },
  history: { id: 'history', name: 'History & Myth', short: 'History' },
  arts: { id: 'arts', name: 'Arts & Culture', short: 'Arts' },
  tech: { id: 'tech', name: 'Tech', short: 'Tech' },
  everyday: { id: 'everyday', name: 'Odds & Ends', short: 'Odds & Ends' },
};

/** Titles awarded on the results screen, by share of the maximum score. */
export function rankTitle(score: number, max: number): { title: string; line: string } {
  const pct = max > 0 ? score / max : 0;
  if (pct >= 0.8) return { title: 'Certified oddball', line: 'Nobody thinks like you. That is the point.' };
  if (pct >= 0.6) return { title: 'Contrarian', line: 'You zig while the crowd zags.' };
  if (pct >= 0.4) return { title: 'Free thinker', line: 'A healthy streak of the unexpected.' };
  if (pct >= 0.2) return { title: 'Crowd pleaser', line: 'Solid — now dig a little deeper.' };
  return { title: 'Warming up', line: 'The obvious answers are a start. Go stranger.' };
}
