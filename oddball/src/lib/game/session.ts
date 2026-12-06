import { getQuestion } from '@/data/questions';
import { attemptKey, matchAnswer } from './match';
import { pointsFor } from './scoring';
import type { CategoryId, GameMode, QuestionOutcome } from './types';

export interface GameConfig {
  mode: GameMode;
  day: number | null;
  category: CategoryId | 'mixed';
  questionIds: string[];
  /** Seconds per prompt; 0 means no clock. */
  timer: number;
  /** Rejected guesses allowed per prompt before it counts as a miss. */
  strikes: number;
  hard: boolean;
}

export interface ActiveGame extends GameConfig {
  key: string;
  index: number;
  outcomes: QuestionOutcome[];
  startedAt: number;
  questionStartedAt: number;
  deadline: number | null;
  /** Remaining ms while paused (free play only). */
  pausedRemaining: number | null;
  tried: string[];
  strikesUsed: number;
  phase: 'answering' | 'revealed';
  lastInput: string | null;
}

export type SubmitFeedback =
  | { kind: 'empty' }
  | { kind: 'repeat' }
  | { kind: 'ambiguous'; options: string[] }
  | { kind: 'trap'; message: string; strikesLeft: number; out: boolean }
  | { kind: 'invalid'; strikesLeft: number; out: boolean }
  | { kind: 'valid'; outcome: QuestionOutcome; corrected: boolean };

export const UNLIMITED_STRIKES = 99;

export function gameKey(mode: GameMode, day: number | null): string {
  return mode === 'free' ? 'free' : `${mode}-${day}`;
}

export function createGame(config: GameConfig, now: number): ActiveGame {
  return {
    ...config,
    key: gameKey(config.mode, config.day),
    index: 0,
    outcomes: [],
    startedAt: now,
    questionStartedAt: now,
    deadline: config.timer > 0 ? now + config.timer * 1000 : null,
    pausedRemaining: null,
    tried: [],
    strikesUsed: 0,
    phase: 'answering',
    lastInput: null,
  };
}

function finishQuestion(game: ActiveGame, outcome: QuestionOutcome): ActiveGame {
  return {
    ...game,
    outcomes: [...game.outcomes, outcome],
    phase: 'revealed',
    deadline: null,
    pausedRemaining: null,
  };
}

export function submitToGame(
  game: ActiveGame,
  input: string,
  now: number,
): { game: ActiveGame; feedback: SubmitFeedback } {
  if (game.phase !== 'answering' || game.pausedRemaining !== null) {
    return { game, feedback: { kind: 'empty' } };
  }
  const question = getQuestion(game.questionIds[game.index] ?? '');
  if (!question) return { game, feedback: { kind: 'empty' } };

  const result = matchAnswer(question, input);
  if (result.kind === 'empty') return { game, feedback: { kind: 'empty' } };
  if (result.kind === 'ambiguous') return { game, feedback: result };

  const key = attemptKey(question, input);
  if (result.kind !== 'valid' && game.tried.includes(key)) {
    return { game, feedback: { kind: 'repeat' } };
  }

  const ms = now - game.questionStartedAt;
  if (result.kind === 'valid') {
    const outcome: QuestionOutcome = {
      questionId: question.id,
      result: 'valid',
      answer: result.answer.canonical,
      input: input.trim(),
      tier: result.answer.tier,
      points: pointsFor(result.answer.tier),
      strikes: game.strikesUsed,
      ms,
    };
    return {
      game: finishQuestion({ ...game, lastInput: input.trim() }, outcome),
      feedback: { kind: 'valid', outcome, corrected: result.corrected },
    };
  }

  const strikesUsed = game.strikesUsed + 1;
  const strikesLeft = Math.max(0, game.strikes - strikesUsed);
  const out = strikesLeft === 0;
  let next: ActiveGame = { ...game, strikesUsed, tried: [...game.tried, key], lastInput: input.trim() };
  if (out) {
    next = finishQuestion(next, {
      questionId: question.id,
      result: 'miss',
      answer: null,
      input: input.trim(),
      tier: null,
      points: 0,
      strikes: strikesUsed,
      ms,
    });
  }
  const feedback: SubmitFeedback =
    result.kind === 'trap'
      ? { kind: 'trap', message: result.message, strikesLeft, out }
      : { kind: 'invalid', strikesLeft, out };
  return { game: next, feedback };
}

export function timeoutGame(game: ActiveGame, now: number): ActiveGame {
  if (game.phase !== 'answering') return game;
  return finishQuestion(game, {
    questionId: game.questionIds[game.index] ?? '',
    result: 'timeout',
    answer: null,
    input: game.lastInput,
    tier: null,
    points: 0,
    strikes: game.strikesUsed,
    ms: game.timer * 1000 || now - game.questionStartedAt,
  });
}

export function advanceGame(game: ActiveGame, now: number): ActiveGame {
  if (game.phase !== 'revealed') return game;
  return {
    ...game,
    index: game.index + 1,
    phase: 'answering',
    questionStartedAt: now,
    deadline: game.timer > 0 ? now + game.timer * 1000 : null,
    pausedRemaining: null,
    tried: [],
    strikesUsed: 0,
    lastInput: null,
  };
}

export function isFinished(game: ActiveGame): boolean {
  return game.phase === 'revealed' && game.index >= game.questionIds.length - 1;
}

export function pauseGame(game: ActiveGame, now: number): ActiveGame {
  if (game.mode !== 'free' || game.phase !== 'answering' || !game.deadline || game.pausedRemaining !== null) {
    return game;
  }
  return { ...game, pausedRemaining: Math.max(0, game.deadline - now), deadline: null };
}

export function resumeGame(game: ActiveGame, now: number): ActiveGame {
  if (game.pausedRemaining === null) return game;
  return {
    ...game,
    deadline: now + game.pausedRemaining,
    questionStartedAt: now - (game.timer * 1000 - game.pausedRemaining),
    pausedRemaining: null,
  };
}
