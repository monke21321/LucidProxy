import type { Answer, MatchResult, Question } from './types';

export const MAX_INPUT_LENGTH = 60;

const TOKEN_MAP: Record<string, string> = {
  st: 'saint',
  mt: 'mount',
  ft: 'fort',
};

/**
 * Lower-cases, strips accents and punctuation, expands a few abbreviations and
 * drops a leading article. Returns space-separated tokens.
 */
export function normalizeTokens(input: string): string[] {
  let s = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`´ʻ]/g, '')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();
  if (!s) return [];
  const tokens = s.split(' ').map((t) => TOKEN_MAP[t] ?? t);
  while (tokens.length > 1 && (tokens[0] === 'the' || tokens[0] === 'a' || tokens[0] === 'an')) {
    tokens.shift();
  }
  s = tokens.join(' ');
  return s ? s.split(' ') : [];
}

export function toKey(tokens: string[]): string {
  return tokens.join('');
}

export function normalizeKey(input: string): string {
  return toKey(normalizeTokens(input));
}

/** Plural/singular variants used as a softer second pass. */
export function keyVariants(key: string): string[] {
  const out: string[] = [];
  if (key.length > 4 && key.endsWith('ies')) out.push(key.slice(0, -3) + 'y');
  if (key.length > 4 && key.endsWith('es')) out.push(key.slice(0, -2));
  if (key.length > 3 && key.endsWith('s') && !key.endsWith('ss')) out.push(key.slice(0, -1));
  return out;
}

function stripTrailing(tokens: string[], words: string[]): string[] {
  if (!words.length) return tokens;
  const out = [...tokens];
  while (out.length > 1) {
    const last = out[out.length - 1]!;
    if (words.includes(last) || words.some((w) => last === w + 's')) out.pop();
    else break;
  }
  return out;
}

function beforeOf(tokens: string[]): string[] {
  const idx = tokens.indexOf('of');
  return idx > 0 ? tokens.slice(0, idx) : tokens;
}

/** Optimal string alignment distance (Levenshtein + adjacent transpositions). */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prevPrev: number[] = new Array(b.length + 1).fill(0);
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prevPrev[j - 2]! + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prevPrev[j] = prev[j]!;
    prev = cur;
  }
  return prev[b.length]!;
}

/** How many typos we forgive for an input of this length. */
export function typoAllowance(len: number): number {
  if (len <= 4) return 0;
  if (len <= 7) return 1;
  return 2;
}

interface QuestionIndex {
  exact: Map<string, Answer[]>;
  soft: Map<string, Answer[]>;
  trapExact: Map<string, string>;
  trapSoft: Map<string, string>;
  fuzzyPool: { key: string; answer?: Answer; trap?: string }[];
}

const indexCache = new WeakMap<Question, QuestionIndex>();

function push(map: Map<string, Answer[]>, key: string, answer: Answer) {
  if (!key) return;
  const list = map.get(key);
  if (!list) map.set(key, [answer]);
  else if (!list.includes(answer)) list.push(answer);
}

function aliasKeys(q: Question, alias: string): { exact: string; soft: string[] } {
  const tokens = normalizeTokens(alias);
  const exact = toKey(tokens);
  const soft = new Set<string>(keyVariants(exact));
  const stripped = toKey(stripTrailing(tokens, q.stripWords));
  if (stripped !== exact) {
    soft.add(stripped);
    keyVariants(stripped).forEach((v) => soft.add(v));
  }
  soft.delete(exact);
  return { exact, soft: [...soft] };
}

export function buildIndex(q: Question): QuestionIndex {
  const cached = indexCache.get(q);
  if (cached) return cached;
  const idx: QuestionIndex = {
    exact: new Map(),
    soft: new Map(),
    trapExact: new Map(),
    trapSoft: new Map(),
    fuzzyPool: [],
  };
  for (const answer of q.answers) {
    for (const alias of [answer.canonical, ...answer.aliases]) {
      const { exact, soft } = aliasKeys(q, alias);
      push(idx.exact, exact, answer);
      soft.forEach((k) => push(idx.soft, k, answer));
      idx.fuzzyPool.push({ key: exact, answer });
    }
  }
  for (const trap of q.traps) {
    for (const k of trap.keys) {
      const { exact, soft } = aliasKeys(q, k);
      if (!idx.exact.has(exact)) {
        idx.trapExact.set(exact, trap.message);
        idx.fuzzyPool.push({ key: exact, trap: trap.message });
      }
      soft.forEach((s) => {
        if (!idx.exact.has(s) && !idx.soft.has(s)) idx.trapSoft.set(s, trap.message);
      });
    }
  }
  indexCache.set(q, idx);
  return idx;
}

function resolve(list: Answer[] | undefined, corrected: boolean): MatchResult | null {
  if (!list || list.length === 0) return null;
  if (list.length === 1) return { kind: 'valid', answer: list[0]!, corrected };
  return { kind: 'ambiguous', options: list.map((a) => a.canonical) };
}

/** Candidate keys for the player's input, most literal first. */
function inputCandidates(q: Question, input: string): { primary: string; soft: string[] } {
  let tokens = normalizeTokens(input);
  if (q.beforeOf) tokens = beforeOf(tokens);
  const primary = toKey(tokens);
  const soft = new Set<string>(keyVariants(primary));
  const stripped = toKey(stripTrailing(tokens, q.stripWords));
  if (stripped !== primary) {
    soft.add(stripped);
    keyVariants(stripped).forEach((v) => soft.add(v));
  }
  soft.delete(primary);
  return { primary, soft: [...soft] };
}

export function matchAnswer(q: Question, input: string): MatchResult {
  const trimmed = input.trim().slice(0, MAX_INPUT_LENGTH);
  const { primary, soft } = inputCandidates(q, trimmed);
  if (!primary) return { kind: 'empty' };
  const idx = buildIndex(q);

  // 1. Exact spelling of an answer or alias.
  const exact = resolve(idx.exact.get(primary), false);
  if (exact) return exact;

  // 2. Exact near-miss we can explain.
  const trap = idx.trapExact.get(primary);
  if (trap) return { kind: 'trap', message: trap };

  // 3. Plural/singular or stripped variants.
  for (const key of [primary, ...soft]) {
    const hit = resolve(idx.exact.get(key), true) ?? resolve(idx.soft.get(key), true);
    if (hit) return hit;
  }
  for (const key of soft) {
    const t = idx.trapExact.get(key) ?? idx.trapSoft.get(key);
    if (t) return { kind: 'trap', message: t };
  }
  const softTrap = idx.trapSoft.get(primary);
  if (softTrap) return { kind: 'trap', message: softTrap };

  // 4. Typos.
  const allowance = typoAllowance(primary.length);
  if (allowance > 0) {
    let best = allowance + 1;
    let winners: { answer?: Answer; trap?: string }[] = [];
    for (const entry of idx.fuzzyPool) {
      if (Math.abs(entry.key.length - primary.length) > allowance) continue;
      if (typoAllowance(entry.key.length) === 0) continue;
      const d = editDistance(primary, entry.key, allowance);
      if (d < best) {
        best = d;
        winners = [entry];
      } else if (d === best) {
        winners.push(entry);
      }
    }
    if (best <= allowance && winners.length) {
      const answers = [...new Set(winners.filter((w) => w.answer).map((w) => w.answer!))];
      const traps = [...new Set(winners.filter((w) => w.trap).map((w) => w.trap!))];
      if (answers.length === 1 && traps.length === 0) {
        return { kind: 'valid', answer: answers[0]!, corrected: true };
      }
      if (answers.length === 0 && traps.length === 1) return { kind: 'trap', message: traps[0]! };
      if (answers.length > 1) return { kind: 'ambiguous', options: answers.map((a) => a.canonical) };
    }
  }

  return { kind: 'invalid' };
}

/** Key used to detect repeated guesses within one prompt. */
export function attemptKey(q: Question, input: string): string {
  return inputCandidates(q, input).primary;
}
