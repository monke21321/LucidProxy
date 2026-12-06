'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  advanceGame,
  createGame,
  isFinished,
  pauseGame,
  resumeGame,
  submitToGame,
  timeoutGame,
  type ActiveGame,
  type GameConfig,
  type SubmitFeedback,
} from '@/lib/game/session';
import {
  beginHandoff,
  beginTurn,
  createParty,
  nextRound,
  partyScores,
  submitParty,
  timeoutParty,
  type PartyFeedback,
  type PartyGame,
} from '@/lib/game/party';
import { maxScore, totalScore } from '@/lib/game/scoring';
import type { CategoryId, GameMode, QuestionOutcome } from '@/lib/game/types';
import { safeStorage } from './storage';
import { exportSchema, STORE_VERSION, type ExportFile } from './schema';

export type ThemePref = 'system' | 'light' | 'dark';
export type MotionPref = 'system' | 'reduce' | 'full';

export interface Settings {
  theme: ThemePref;
  motion: MotionPref;
  sound: boolean;
  volume: number;
  haptics: boolean;
  showBoard: boolean;
  hardMode: boolean;
  freeTimer: 0 | 20 | 30 | 45;
  freeStrikes: 1 | 3 | 99;
  freeLength: 5 | 10 | 15;
  freeCategory: CategoryId | 'mixed';
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  motion: 'system',
  sound: true,
  volume: 0.6,
  haptics: true,
  showBoard: true,
  hardMode: false,
  freeTimer: 30,
  freeStrikes: 3,
  freeLength: 5,
  freeCategory: 'mixed',
};

export interface GameRecord {
  id: string;
  mode: GameMode;
  day: number | null;
  category: CategoryId | 'mixed';
  hard: boolean;
  startedAt: number;
  finishedAt: number;
  outcomes: QuestionOutcome[];
  score: number;
  max: number;
}

export interface PartyRecord {
  id: string;
  finishedAt: number;
  rounds: number;
  standings: { name: string; color: string; score: number }[];
}

interface PersistedState {
  settings: Settings;
  history: GameRecord[];
  active: Record<string, ActiveGame>;
  collection: Record<string, string[]>;
  party: PartyGame | null;
  partyHistory: PartyRecord[];
  roster: string[];
  onboarded: boolean;
}

interface Actions {
  updateSettings: (patch: Partial<Settings>) => void;
  setOnboarded: (value: boolean) => void;

  startGame: (config: GameConfig) => ActiveGame;
  submitAnswer: (key: string, input: string) => SubmitFeedback | null;
  expireQuestion: (key: string) => void;
  nextQuestion: (key: string) => GameRecord | null;
  pause: (key: string) => void;
  resume: (key: string) => void;
  abandonGame: (key: string) => void;
  /** Drops unfinished daily games from earlier days (they can no longer count as dailies). */
  pruneStaleDaily: (today: number) => void;

  startParty: (opts: { names: string[]; rounds: number; timer: number; category: CategoryId | 'mixed'; questionIds: string[] }) => void;
  partyHandoff: () => void;
  partyBeginTurn: () => void;
  partySubmit: (input: string) => PartyFeedback | null;
  partyTimeout: () => void;
  partyNext: () => void;
  partyQuit: () => void;
  /** Saves the finished party to history (idempotent); the final screen stays up. */
  partySave: () => void;

  exportData: () => ExportFile;
  importData: (raw: unknown) => { ok: true; games: number } | { ok: false; error: string };
  resetAll: () => void;
}

export type StoreState = PersistedState & Actions;

const HISTORY_LIMIT = 400;

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function addToCollection(collection: Record<string, string[]>, items: { questionId: string; answer: string | null }[]) {
  let next = collection;
  for (const { questionId, answer } of items) {
    if (!answer) continue;
    const list = next[questionId] ?? [];
    if (list.includes(answer)) continue;
    if (next === collection) next = { ...collection };
    next[questionId] = [...list, answer];
  }
  return next;
}

const initialState: PersistedState = {
  settings: DEFAULT_SETTINGS,
  history: [],
  active: {},
  collection: {},
  party: null,
  partyHistory: [],
  roster: ['', ''],
  onboarded: false,
};

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      ...initialState,

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setOnboarded: (value) => set({ onboarded: value }),

      startGame: (config) => {
        const game = createGame(config, Date.now());
        set((s) => ({ active: { ...s.active, [game.key]: game } }));
        return game;
      },

      submitAnswer: (key, input) => {
        const game = get().active[key];
        if (!game) return null;
        const { game: next, feedback } = submitToGame(game, input, Date.now());
        if (next !== game) {
          set((s) => ({
            active: { ...s.active, [key]: next },
            collection:
              feedback.kind === 'valid'
                ? addToCollection(s.collection, [feedback.outcome])
                : s.collection,
          }));
        }
        return feedback;
      },

      expireQuestion: (key) => {
        const game = get().active[key];
        if (!game || game.phase !== 'answering' || !game.deadline) return;
        set((s) => ({ active: { ...s.active, [key]: timeoutGame(game, Date.now()) } }));
      },

      nextQuestion: (key) => {
        const game = get().active[key];
        if (!game) return null;
        if (!isFinished(game)) {
          set((s) => ({ active: { ...s.active, [key]: advanceGame(game, Date.now()) } }));
          return null;
        }
        const record: GameRecord = {
          id: uid(),
          mode: game.mode,
          day: game.day,
          category: game.category,
          hard: game.hard,
          startedAt: game.startedAt,
          finishedAt: Date.now(),
          outcomes: game.outcomes,
          score: totalScore(game.outcomes),
          max: maxScore(game.questionIds.length),
        };
        set((s) => {
          const active = { ...s.active };
          delete active[key];
          return { active, history: [record, ...s.history].slice(0, HISTORY_LIMIT) };
        });
        return record;
      },

      pause: (key) => {
        const game = get().active[key];
        if (!game) return;
        set((s) => ({ active: { ...s.active, [key]: pauseGame(game, Date.now()) } }));
      },

      resume: (key) => {
        const game = get().active[key];
        if (!game) return;
        set((s) => ({ active: { ...s.active, [key]: resumeGame(game, Date.now()) } }));
      },

      abandonGame: (key) =>
        set((s) => {
          const active = { ...s.active };
          delete active[key];
          return { active };
        }),

      pruneStaleDaily: (today) => {
        const stale = Object.values(get().active).filter((g) => g.mode === 'daily' && g.day !== null && g.day < today);
        if (!stale.length) return;
        set((s) => {
          const active = { ...s.active };
          stale.forEach((g) => delete active[g.key]);
          return { active };
        });
      },

      startParty: ({ names, rounds, timer, category, questionIds }) => {
        const party = createParty({ id: uid(), names, rounds, timer, category, questionIds }, Date.now());
        set({ party, roster: names.map((n) => n.trim()) });
      },

      partyHandoff: () => {
        const party = get().party;
        if (party) set({ party: beginHandoff(party) });
      },

      partyBeginTurn: () => {
        const party = get().party;
        if (party) set({ party: beginTurn(party, Date.now()) });
      },

      partySubmit: (input) => {
        const party = get().party;
        if (!party) return null;
        const { game, feedback } = submitParty(party, input);
        if (game !== party) {
          const round = game.answers[party.round] ?? [];
          set((s) => ({
            party: game,
            collection: addToCollection(
              s.collection,
              round.map((a) => ({ questionId: party.questionIds[party.round] ?? '', answer: a.answer })),
            ),
          }));
        }
        return feedback;
      },

      partyTimeout: () => {
        const party = get().party;
        if (party && party.phase === 'answering' && party.deadline) set({ party: timeoutParty(party) });
      },

      partyNext: () => {
        const party = get().party;
        if (party) set({ party: nextRound(party, Date.now()) });
      },

      partySave: () => {
        const party = get().party;
        if (!party || party.phase !== 'final') return;
        if (get().partyHistory.some((r) => r.id === party.id)) return;
        const record: PartyRecord = {
          id: party.id,
          finishedAt: Date.now(),
          rounds: party.questionIds.length,
          standings: partyScores(party).map((s) => ({
            name: s.player.name,
            color: s.player.color,
            score: s.score,
          })),
        };
        set((s) => ({
          partyHistory: s.partyHistory.some((r) => r.id === record.id)
            ? s.partyHistory
            : [record, ...s.partyHistory].slice(0, 100),
        }));
      },

      partyQuit: () => set({ party: null }),

      exportData: () => {
        const s = get();
        return {
          app: 'oddball',
          version: STORE_VERSION,
          exportedAt: Date.now(),
          data: {
            settings: s.settings,
            history: s.history,
            collection: s.collection,
            partyHistory: s.partyHistory,
            roster: s.roster,
            onboarded: s.onboarded,
          },
        };
      },

      importData: (raw) => {
        const parsed = exportSchema.safeParse(raw);
        if (!parsed.success) {
          return { ok: false, error: "That file isn't an Oddball save, or it is damaged." };
        }
        if (parsed.data.version > STORE_VERSION) {
          return { ok: false, error: 'That save comes from a newer version of Oddball.' };
        }
        const d = parsed.data.data;
        set({
          settings: { ...DEFAULT_SETTINGS, ...d.settings },
          history: d.history.slice(0, HISTORY_LIMIT),
          collection: d.collection,
          partyHistory: d.partyHistory,
          roster: d.roster.length >= 2 ? d.roster : ['', ''],
          onboarded: d.onboarded,
          active: {},
          party: null,
        });
        return { ok: true, games: d.history.length };
      },

      resetAll: () => set({ ...initialState, settings: { ...DEFAULT_SETTINGS }, onboarded: true }),
    }),
    {
      name: 'oddball-store',
      version: STORE_VERSION,
      storage: createJSONStorage(() => safeStorage),
      skipHydration: true,
      partialize: (s): PersistedState => ({
        settings: s.settings,
        history: s.history,
        active: s.active,
        collection: s.collection,
        party: s.party,
        partyHistory: s.partyHistory,
        roster: s.roster,
        onboarded: s.onboarded,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedState>;
        return {
          ...current,
          ...p,
          settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
        };
      },
    },
  ),
);

// --- Hydration flag ---------------------------------------------------------

export const useHydration = create<{ hydrated: boolean }>(() => ({ hydrated: false }));

let hydrationStarted = false;
export function startHydration() {
  if (hydrationStarted) return;
  hydrationStarted = true;
  const done = () => useHydration.setState({ hydrated: true });
  useStore.persist.onFinishHydration(done);
  const result = useStore.persist.rehydrate();
  if (result && typeof (result as Promise<void>).then === 'function') {
    (result as Promise<void>).then(done, done);
  } else {
    done();
  }
}

/** Keep tabs in sync: when another tab writes the save, reload it here. */
export function listenForOtherTabs(): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === 'oddball-store') void useStore.persist.rehydrate();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
