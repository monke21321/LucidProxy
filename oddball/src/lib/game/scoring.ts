import { MISS_META, TIERS, TIER_ORDER } from './tiers';
import type { OutcomeResult, QuestionOutcome, TierId } from './types';

export function pointsFor(tier: TierId): number {
  return TIERS[tier].points;
}

export function totalScore(outcomes: QuestionOutcome[]): number {
  return outcomes.reduce((n, o) => n + o.points, 0);
}

export function maxScore(questionCount: number): number {
  return questionCount * TIERS.oddball.points;
}

export function emojiFor(result: OutcomeResult, tier: TierId | null): string {
  if (result === 'valid' && tier) return TIERS[tier].emoji;
  return result === 'timeout' ? MISS_META.timeout.emoji : MISS_META.miss.emoji;
}

export interface ShareInput {
  label: string;
  outcomes: QuestionOutcome[];
  hard?: boolean;
  url?: string;
}

export function shareText({ label, outcomes, hard, url }: ShareInput): string {
  const score = totalScore(outcomes);
  const max = maxScore(outcomes.length);
  const line = outcomes.map((o) => emojiFor(o.result, o.tier)).join('');
  const parts = [`${label}${hard ? ' (hard)' : ''} · ${score}/${max}`, line];
  if (url) parts.push(url);
  return parts.join('\n');
}

export function tierCounts(outcomes: QuestionOutcome[]): Record<TierId | 'miss', number> {
  const counts = { obvious: 0, offbeat: 0, obscure: 0, oddball: 0, miss: 0 };
  for (const o of outcomes) {
    if (o.result === 'valid' && o.tier) counts[o.tier]++;
    else counts.miss++;
  }
  return counts;
}

export { TIER_ORDER };
