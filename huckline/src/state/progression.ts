// Pure progression rules: levels, XP from runs, daily challenges and the season pass.
import { mulberry32 } from '../game/world/noise';

// ------------------------------------------------------------------ levels
export const MAX_LEVEL = 50;

/** Total XP needed to reach `level` (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return Math.round(600 * n + 90 * n * n);
}

export function levelFromXp(xp: number): { level: number; into: number; need: number; frac: number } {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  const base = xpForLevel(level);
  const next = level >= MAX_LEVEL ? base + 1 : xpForLevel(level + 1);
  const into = xp - base;
  const need = next - base;
  return { level, into, need, frac: Math.min(1, into / need) };
}

/** What a single run measured, enough to evaluate XP, challenges and PBs. */
export interface RunFacts {
  score: number;
  finished: boolean;
  time: number;
  topSpeed: number; // m/s
  tricks: number;
  bestTrick: number;
  bestTrickName: string;
  maxSpin: number;
  maxInversions: number;
  corks: number;
  flips: number;
  longestAir: number;
  railDistance: number;
  butterTime: number;
  grabTime: number;
  perfectLandings: number;
  crashes: number;
  uniqueTricks: number;
  bestCombo: number;
  mode: 'solo' | 'multi';
  duelWon?: boolean;
}

export function xpForRun(f: RunFacts): { total: number; parts: [string, number][] } {
  const parts: [string, number][] = [];
  const add = (k: string, v: number) => {
    v = Math.round(v);
    if (v > 0) parts.push([k, v]);
  };
  add('Score', Math.min(2500, f.score / 18));
  add('Tricks landed', f.tricks * 12);
  add('Perfect landings', f.perfectLandings * 15);
  add('Variety', f.uniqueTricks * 10);
  if (f.finished) add('Run completed', 120);
  if (f.mode === 'multi') add('Riding with others', 60);
  if (f.duelWon) add('Duel victory', 250);
  const total = parts.reduce((a, [, v]) => a + v, 0);
  return { total, parts };
}

// ------------------------------------------------------------------ daily challenges
export interface ChallengeDef {
  id: string;
  text: (t: number) => string;
  /** how a run contributes: 'best' keeps the max of a single run, 'sum' accumulates across runs */
  mode: 'best' | 'sum';
  targets: number[];
  measure: (f: RunFacts) => number;
  xp: number;
  unit?: string;
}

export const CHALLENGE_POOL: ChallengeDef[] = [
  { id: 'score', text: (t) => `Score ${t.toLocaleString()} points in a single run`, mode: 'best', targets: [8000, 15000, 25000], measure: (f) => f.score, xp: 300 },
  { id: 'spin', text: (t) => `Land a ${t} or bigger`, mode: 'best', targets: [540, 720, 900, 1080], measure: (f) => f.maxSpin, xp: 250 },
  { id: 'invert', text: (t) => (t > 1 ? `Land a double inversion` : `Land an inverted trick (flip or cork)`), mode: 'best', targets: [1, 1, 2], measure: (f) => f.maxInversions, xp: 300 },
  { id: 'corks', text: (t) => `Land ${t} cork${t > 1 ? 's' : ''}`, mode: 'sum', targets: [1, 2, 3], measure: (f) => f.corks, xp: 250 },
  { id: 'grab', text: (t) => `Hold grabs for ${t} seconds total`, mode: 'sum', targets: [5, 8, 12], measure: (f) => f.grabTime, xp: 200, unit: 's' },
  { id: 'rail', text: (t) => `Grind ${t} m of rails and boxes`, mode: 'sum', targets: [40, 70, 110], measure: (f) => f.railDistance, xp: 220, unit: 'm' },
  { id: 'butter', text: (t) => `Butter for ${t} seconds`, mode: 'sum', targets: [4, 7, 10], measure: (f) => f.butterTime, xp: 200, unit: 's' },
  { id: 'combo', text: (t) => `Bank a combo worth ${t.toLocaleString()}`, mode: 'best', targets: [3000, 6000, 10000], measure: (f) => f.bestCombo, xp: 300 },
  { id: 'perfect', text: (t) => `Land ${t} perfect landings in one run`, mode: 'best', targets: [3, 5, 7], measure: (f) => f.perfectLandings, xp: 250 },
  { id: 'air', text: (t) => `Stay airborne for ${t.toFixed(1)} s on one jump`, mode: 'best', targets: [2, 2.5, 3], measure: (f) => f.longestAir, xp: 200, unit: 's' },
  { id: 'speed', text: (t) => `Hit ${t} km/h`, mode: 'best', targets: [70, 80, 90], measure: (f) => f.topSpeed * 3.6, xp: 150, unit: 'km/h' },
  { id: 'variety', text: (t) => `Land ${t} different tricks in one run`, mode: 'best', targets: [6, 9, 12], measure: (f) => f.uniqueTricks, xp: 250 },
  { id: 'clean', text: () => `Finish a run without crashing`, mode: 'best', targets: [1], measure: (f) => (f.finished && f.crashes === 0 ? 1 : 0), xp: 180 },
  { id: 'runs', text: (t) => `Complete ${t} runs`, mode: 'sum', targets: [2, 3, 4], measure: (f) => (f.finished ? 1 : 0), xp: 200 },
];

export interface DailyChallenge {
  key: string; // `${id}:${target}`
  id: string;
  text: string;
  target: number;
  mode: 'best' | 'sum';
  xp: number;
  unit?: string;
}

export function dateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Three challenges per calendar day, the same for every player on that date. */
export function dailyChallenges(day: string): DailyChallenge[] {
  const rnd = mulberry32(hashStr('huckline-daily-' + day));
  const pool = CHALLENGE_POOL.slice();
  const out: DailyChallenge[] = [];
  for (let i = 0; i < 3; i++) {
    const def = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    const tier = Math.min(def.targets.length - 1, Math.floor(rnd() * def.targets.length * (0.55 + i * 0.25)));
    const target = def.targets[tier];
    out.push({ key: `${def.id}:${target}`, id: def.id, text: def.text(target), target, mode: def.mode, xp: Math.round(def.xp * (1 + tier * 0.35)), unit: def.unit });
  }
  return out;
}

export function challengeContribution(c: DailyChallenge, f: RunFacts): number {
  const def = CHALLENGE_POOL.find((d) => d.id === c.id);
  return def ? def.measure(f) : 0;
}

/** Update stored progress for today's challenges with one run. Returns newly completed challenges. */
export function applyRunToDaily(
  challenges: DailyChallenge[],
  progress: Record<string, number>,
  completed: string[],
  f: RunFacts,
): DailyChallenge[] {
  const done: DailyChallenge[] = [];
  for (const c of challenges) {
    if (completed.includes(c.key)) continue;
    const v = challengeContribution(c, f);
    const prev = progress[c.key] ?? 0;
    progress[c.key] = c.mode === 'sum' ? prev + v : Math.max(prev, v);
    if (progress[c.key] >= c.target) {
      completed.push(c.key);
      done.push(c);
    }
  }
  return done;
}

// ------------------------------------------------------------------ season pass
export const SEASON = {
  id: 's1',
  name: 'Season 1 — First Tracks',
  // seasons roll every 10 weeks from this date
  epoch: Date.UTC(2026, 0, 5),
  lengthDays: 70,
  tierXp: 1200,
  tiers: 30,
};

export interface SeasonReward {
  tier: number;
  kind: 'item' | 'xp';
  itemId?: string;
  xp?: number;
  label: string;
}

export const SEASON_REWARDS: SeasonReward[] = (() => {
  const items: Record<number, [string, string]> = {
    3: ['gg_rainbow', 'Oil Slick goggles'],
    6: ['pt_camo', 'Snow Camo pants'],
    10: ['top_flame', 'Hot Rod ski graphic'],
    14: ['hm_chrome', 'Chrome helmet'],
    20: ['jk_aurora', 'Aurora jacket'],
    30: ['ski_pro', 'Firstline Pro skis'],
  };
  const out: SeasonReward[] = [];
  for (let t = 1; t <= SEASON.tiers; t++) {
    const it = items[t];
    if (it) out.push({ tier: t, kind: 'item', itemId: it[0], label: it[1] });
    else out.push({ tier: t, kind: 'xp', xp: 150 + t * 15, label: `${150 + t * 15} XP` });
  }
  return out;
})();

export function seasonInfo(now = Date.now()): { number: number; daysLeft: number; key: string } {
  const len = SEASON.lengthDays * 86400000;
  const n = Math.max(0, Math.floor((now - SEASON.epoch) / len));
  const end = SEASON.epoch + (n + 1) * len;
  return { number: n + 1, daysLeft: Math.max(0, Math.ceil((end - now) / 86400000)), key: `season-${n + 1}` };
}

export function seasonTier(seasonXp: number): { tier: number; frac: number } {
  const tier = Math.min(SEASON.tiers, Math.floor(seasonXp / SEASON.tierXp));
  const frac = tier >= SEASON.tiers ? 1 : (seasonXp % SEASON.tierXp) / SEASON.tierXp;
  return { tier, frac };
}
