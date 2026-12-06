export const TIER_IDS = ['obvious', 'offbeat', 'obscure', 'oddball'] as const;
export type TierId = (typeof TIER_IDS)[number];

export const CATEGORY_IDS = [
  'geography',
  'science',
  'nature',
  'food',
  'sport',
  'words',
  'history',
  'arts',
  'tech',
  'everyday',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

/** One accepted answer and the spellings we accept for it. */
export interface Answer {
  canonical: string;
  aliases: string[];
  tier: TierId;
}

/** A near-miss we want to explain instead of a flat "not on the board". */
export interface Trap {
  keys: string[];
  message: string;
}

export interface Question {
  id: string;
  category: CategoryId;
  prompt: string;
  /** Short helper line shown under the prompt. */
  hint?: string;
  /** Shown on the board after the prompt is answered. */
  note?: string;
  answers: Answer[];
  traps: Trap[];
  /** Trailing words players may add that we ignore (e.g. "shark" in "tiger shark"). */
  stripWords: string[];
  /** Keep only the part before " of " (e.g. "a murder of crows" → "murder"). */
  beforeOf: boolean;
}

/** Authoring shape: tiers are `;`-separated answers, aliases joined with `|`. */
export interface QuestionDef {
  id: string;
  prompt: string;
  hint?: string;
  note?: string;
  obvious: string;
  offbeat: string;
  obscure: string;
  oddball: string;
  /** key (`|`-separated alternatives) → explanation */
  traps?: Record<string, string>;
  stripWords?: string[];
  beforeOf?: boolean;
}

export type MatchResult =
  | { kind: 'empty' }
  | { kind: 'valid'; answer: Answer; corrected: boolean }
  | { kind: 'ambiguous'; options: string[] }
  | { kind: 'trap'; message: string }
  | { kind: 'invalid' };

export type OutcomeResult = 'valid' | 'miss' | 'timeout';

export interface QuestionOutcome {
  questionId: string;
  result: OutcomeResult;
  /** Canonical answer when valid. */
  answer: string | null;
  /** What the player typed for their final attempt. */
  input: string | null;
  tier: TierId | null;
  points: number;
  /** Rejected attempts that cost a strike. */
  strikes: number;
  /** Milliseconds from prompt shown to lock-in. */
  ms: number;
}

export type GameMode = 'daily' | 'archive' | 'free';
