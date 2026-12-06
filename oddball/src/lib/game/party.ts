import { getQuestion } from '@/data/questions';
import { attemptKey, matchAnswer } from './match';
import { pointsFor } from './scoring';
import type { CategoryId, MatchResult, OutcomeResult, TierId } from './types';

export const PARTY_COLORS = ['#FF5B35', '#1FA595', '#6E56F0', '#E8A317', '#E2457A', '#3B82F6'] as const;
export const PARTY_MIN_PLAYERS = 2;
export const PARTY_MAX_PLAYERS = 6;
export const PARTY_NAME_MAX = 16;
export const PARTY_STRIKES = 2;

export interface PartyPlayer {
  id: string;
  name: string;
  color: string;
}

export interface PartyAnswer {
  playerId: string;
  result: OutcomeResult;
  answer: string | null;
  input: string | null;
  tier: TierId | null;
  base: number;
  points: number;
  clash: boolean;
}

export type PartyPhase = 'round-intro' | 'handoff' | 'answering' | 'locked' | 'reveal' | 'final';

export interface PartyGame {
  id: string;
  players: PartyPlayer[];
  rounds: number;
  timer: number;
  category: CategoryId | 'mixed';
  questionIds: string[];
  round: number;
  turn: number;
  phase: PartyPhase;
  /** answers[round] holds one entry per player who has played that round. */
  answers: PartyAnswer[][];
  deadline: number | null;
  tried: string[];
  strikesUsed: number;
  questionStartedAt: number;
  startedAt: number;
}

export type PartyFeedback =
  | { kind: 'empty' }
  | { kind: 'repeat' }
  | { kind: 'ambiguous'; options: string[] }
  | { kind: 'trap'; message: string; strikesLeft: number; out: boolean }
  | { kind: 'invalid'; strikesLeft: number; out: boolean }
  | { kind: 'locked' };

/** Validates a roster; returns an error message per index (null when fine). */
export function validateRoster(names: string[]): { errors: (string | null)[]; ok: boolean; summary: string | null } {
  const errors = names.map((raw, i) => {
    const name = raw.trim();
    if (!name) return 'Enter a name.';
    if (name.length > PARTY_NAME_MAX) return `Keep it to ${PARTY_NAME_MAX} characters.`;
    const dupe = names.findIndex((other, j) => j < i && other.trim().toLowerCase() === name.toLowerCase());
    if (dupe !== -1) return 'Each player needs a different name.';
    return null;
  });
  let summary: string | null = null;
  if (names.length < PARTY_MIN_PLAYERS) summary = `Add at least ${PARTY_MIN_PLAYERS} players.`;
  else if (names.length > PARTY_MAX_PLAYERS) summary = `Up to ${PARTY_MAX_PLAYERS} players.`;
  return { errors, ok: !summary && errors.every((e) => e === null), summary };
}

export function createParty(
  opts: {
    id: string;
    names: string[];
    rounds: number;
    timer: number;
    category: CategoryId | 'mixed';
    questionIds: string[];
  },
  now: number,
): PartyGame {
  return {
    id: opts.id,
    players: opts.names.map((name, i) => ({
      id: `p${i}`,
      name: name.trim(),
      color: PARTY_COLORS[i % PARTY_COLORS.length]!,
    })),
    rounds: opts.questionIds.length,
    timer: opts.timer,
    category: opts.category,
    questionIds: opts.questionIds,
    round: 0,
    turn: 0,
    phase: 'round-intro',
    answers: opts.questionIds.map(() => []),
    deadline: null,
    tried: [],
    strikesUsed: 0,
    questionStartedAt: now,
    startedAt: now,
  };
}

export function beginHandoff(game: PartyGame): PartyGame {
  if (game.phase !== 'round-intro' && game.phase !== 'locked') return game;
  return { ...game, phase: 'handoff' };
}

export function beginTurn(game: PartyGame, now: number): PartyGame {
  if (game.phase !== 'handoff' && game.phase !== 'locked') return game;
  return {
    ...game,
    phase: 'answering',
    deadline: game.timer > 0 ? now + game.timer * 1000 : null,
    tried: [],
    strikesUsed: 0,
    questionStartedAt: now,
  };
}

function lockAnswer(game: PartyGame, answer: Omit<PartyAnswer, 'playerId' | 'clash' | 'points'>): PartyGame {
  const player = game.players[game.turn]!;
  const roundAnswers = [...(game.answers[game.round] ?? [])];
  roundAnswers.push({ ...answer, playerId: player.id, points: answer.base, clash: false });
  const answers = game.answers.map((r, i) => (i === game.round ? roundAnswers : r));
  const lastPlayer = game.turn >= game.players.length - 1;
  if (lastPlayer) {
    return { ...game, answers: scoreRound(answers, game.round), phase: 'reveal', deadline: null };
  }
  return { ...game, answers, phase: 'locked', turn: game.turn + 1, deadline: null };
}

/** Answers given by two or more players are a clash: each gets half points. */
export function scoreRound(answers: PartyAnswer[][], round: number): PartyAnswer[][] {
  const list = answers[round] ?? [];
  const counts = new Map<string, number>();
  for (const a of list) if (a.answer) counts.set(a.answer, (counts.get(a.answer) ?? 0) + 1);
  const scored = list.map((a) => {
    const clash = !!a.answer && (counts.get(a.answer) ?? 0) > 1;
    return { ...a, clash, points: clash ? Math.floor(a.base / 2) : a.base };
  });
  return answers.map((r, i) => (i === round ? scored : r));
}

export function submitParty(game: PartyGame, input: string): { game: PartyGame; feedback: PartyFeedback } {
  if (game.phase !== 'answering') return { game, feedback: { kind: 'empty' } };
  const question = getQuestion(game.questionIds[game.round] ?? '');
  if (!question) return { game, feedback: { kind: 'empty' } };
  const result: MatchResult = matchAnswer(question, input);
  if (result.kind === 'empty') return { game, feedback: { kind: 'empty' } };
  if (result.kind === 'ambiguous') return { game, feedback: result };
  if (result.kind === 'valid') {
    return {
      game: lockAnswer(game, {
        result: 'valid',
        answer: result.answer.canonical,
        input: input.trim(),
        tier: result.answer.tier,
        base: pointsFor(result.answer.tier),
      }),
      feedback: { kind: 'locked' },
    };
  }
  const key = attemptKey(question, input);
  if (game.tried.includes(key)) return { game, feedback: { kind: 'repeat' } };
  const strikesUsed = game.strikesUsed + 1;
  const strikesLeft = Math.max(0, PARTY_STRIKES - strikesUsed);
  const out = strikesLeft === 0;
  let next: PartyGame = { ...game, strikesUsed, tried: [...game.tried, key] };
  if (out) {
    next = lockAnswer(next, { result: 'miss', answer: null, input: input.trim(), tier: null, base: 0 });
  }
  return {
    game: next,
    feedback:
      result.kind === 'trap'
        ? { kind: 'trap', message: result.message, strikesLeft, out }
        : { kind: 'invalid', strikesLeft, out },
  };
}

export function timeoutParty(game: PartyGame): PartyGame {
  if (game.phase !== 'answering') return game;
  return lockAnswer(game, { result: 'timeout', answer: null, input: null, tier: null, base: 0 });
}

export function nextRound(game: PartyGame, now: number): PartyGame {
  if (game.phase !== 'reveal') return game;
  if (game.round >= game.questionIds.length - 1) return { ...game, phase: 'final' };
  return { ...game, round: game.round + 1, turn: 0, phase: 'round-intro', questionStartedAt: now };
}

export function partyScores(game: PartyGame): { player: PartyPlayer; score: number; oddballs: number; clashes: number }[] {
  return game.players
    .map((player) => {
      let score = 0;
      let oddballs = 0;
      let clashes = 0;
      for (const round of game.answers) {
        const a = round.find((x) => x.playerId === player.id);
        if (!a) continue;
        score += a.points;
        if (a.tier === 'oddball') oddballs++;
        if (a.clash) clashes++;
      }
      return { player, score, oddballs, clashes };
    })
    .sort((a, b) => b.score - a.score || b.oddballs - a.oddballs);
}
