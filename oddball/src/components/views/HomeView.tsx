'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import {
  Archive,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CornerDownLeft,
  Flame,
  LayoutGrid,
  Play,
  RotateCcw,
  Shuffle,
  Users,
} from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { getQuestion, QUESTIONS, TOTAL_ANSWERS } from '@/data/questions';
import { DAILY_LENGTH, formatDayDate } from '@/lib/game/daily';
import { MAX_INPUT_LENGTH, matchAnswer } from '@/lib/game/match';
import { gameKey } from '@/lib/game/session';
import { TIER_ORDER, TIERS } from '@/lib/game/tiers';
import type { Answer, TierId } from '@/lib/game/types';
import { useStore } from '@/lib/store';
import { collectionProgress, dailyRecord, dailyStreaks } from '@/lib/store/selectors';
import { useHydrated, useToday } from '@/lib/hooks';
import { feedback } from '@/lib/feedback';
import { Countdown } from '@/components/views/DailyView';
import { QuickRules, TierStrip } from '@/components/RulesBits';
import { OutcomeChip, TierBadge, tierBg } from '@/components/TierBadge';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card, Eyebrow, Skeleton } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { LogoMark } from '@/components/Logo';

const DEMO_ID = 'geo-africa';

/* ------------------------------------------------------------------ */
/* Warm-up: one live prompt that never touches your stats              */
/* ------------------------------------------------------------------ */

type WarmupState =
  | { kind: 'idle' }
  | { kind: 'valid'; answer: Answer; corrected: boolean; repeat: boolean }
  | { kind: 'note'; message: string; tone: 'error' | 'info' };

function WarmUp() {
  const question = getQuestion(DEMO_ID)!;
  const [value, setValue] = useState('');
  const [state, setState] = useState<WarmupState>({ kind: 'idle' });
  const [found, setFound] = useState<Answer[]>([]);
  const [shake, setShake] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const examples = useMemo(
    () =>
      TIER_ORDER.map((tier) => ({ tier, answer: question.answers.find((a) => a.tier === tier)!.canonical })),
    [question],
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = matchAnswer(question, value);
    if (result.kind === 'empty') {
      setState({ kind: 'note', tone: 'info', message: 'Type a country first.' });
      input.current?.focus();
      return;
    }
    if (result.kind === 'valid') {
      const repeat = found.some((a) => a.canonical === result.answer.canonical);
      if (!repeat) setFound((f) => [result.answer, ...f].slice(0, 8));
      setState({ kind: 'valid', answer: result.answer, corrected: result.corrected, repeat });
      feedback(result.answer.tier);
      setValue('');
      return;
    }
    feedback('invalid');
    setShake((n) => n + 1);
    if (result.kind === 'ambiguous') {
      setState({ kind: 'note', tone: 'info', message: `Be more specific — did you mean ${result.options.slice(0, 3).join(' or ')}?` });
    } else if (result.kind === 'trap') {
      setState({ kind: 'note', tone: 'error', message: result.message });
    } else {
      setState({ kind: 'note', tone: 'error', message: `“${value.trim()}” isn’t on the board. In a real game that costs a guess.` });
    }
  }

  return (
    <Card shadow="lg" className="relative overflow-hidden p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow>Warm-up · doesn’t count</Eyebrow>
        {found.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setFound([]);
              setState({ kind: 'idle' });
              input.current?.focus();
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-ink/5 hover:text-ink"
          >
            <RotateCcw className="size-3.5" aria-hidden /> Reset
          </button>
        )}
      </div>
      <h2 className="mt-2 font-display text-2xl leading-tight font-extrabold sm:text-3xl">{question.prompt}</h2>

      <form onSubmit={submit} className="mt-4" noValidate>
        <label htmlFor="warmup-input" className="sr-only">
          Your answer
        </label>
        <motion.div
          key={shake}
          animate={shake ? { x: [0, -7, 7, -5, 5, 0] } : undefined}
          transition={{ duration: 0.35 }}
          className="flex gap-2"
        >
          <input
            ref={input}
            id="warmup-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={MAX_INPUT_LENGTH}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Try one…"
            aria-describedby="warmup-feedback"
            className="h-12 min-w-0 flex-1 rounded-xl border-2 border-line bg-paper px-4 text-lg font-semibold placeholder:font-normal placeholder:text-muted focus:shadow-[0_0_0_4px_var(--coral)] focus:outline-none"
          />
          <Button type="submit" size="md" className="h-12" aria-label="Check answer" icon={<CornerDownLeft className="size-4" />}>
            <span className="hidden sm:inline">Check</span>
          </Button>
        </motion.div>
      </form>

      <div id="warmup-feedback" aria-live="polite" className="mt-3 min-h-[3.25rem]">
        <AnimatePresence mode="wait">
          {state.kind === 'idle' && (
            <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <p className="text-sm text-muted">For example:</p>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {examples.map((ex) => (
                  <li key={ex.tier} className="inline-flex items-center gap-1">
                    <span className="font-semibold">{ex.answer}</span>
                    <span aria-hidden style={{ color: `var(--tier-${ex.tier})` }}>
                      {TIERS[ex.tier].glyph}
                    </span>
                    <span className="text-muted">{TIERS[ex.tier].name}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
          {state.kind === 'valid' && (
            <motion.div
              key={`v-${state.answer.canonical}-${found.length}`}
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="font-display text-xl font-extrabold">{state.answer.canonical}</span>
              <TierBadge tier={state.answer.tier} />
              <span className="text-sm text-muted">
                {state.repeat ? 'Already found — try another.' : state.corrected ? 'Close enough — spelling forgiven.' : TIERS[state.answer.tier].blurb}
              </span>
            </motion.div>
          )}
          {state.kind === 'note' && (
            <motion.p
              key={`n-${state.message}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={clsx('text-sm font-semibold', state.tone === 'error' ? 'text-danger' : 'text-ink-soft')}
            >
              {state.message}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {found.length > 0 && (
        <div className="mt-3 border-t-2 border-dashed border-ink/20 pt-3">
          <p className="text-xs font-semibold text-muted">
            Found {found.length} of {question.answers.length}
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {found.map((a) => (
              <li key={a.canonical} className="inline-flex items-center gap-1 rounded-full border-2 border-line bg-paper-2 px-2 py-0.5 text-xs font-semibold">
                <span aria-hidden style={{ color: `var(--tier-${a.tier})` }}>
                  {TIERS[a.tier].glyph}
                </span>
                {a.canonical}
                <span className="sr-only">({TIERS[a.tier].name})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Today card                                                          */
/* ------------------------------------------------------------------ */

function TodayCard() {
  const hydrated = useHydrated();
  const today = useToday();
  const history = useStore((s) => s.history);
  const active = useStore((s) => (today ? s.active[gameKey('daily', today)] : undefined));

  if (!hydrated || today === null) {
    return (
      <Card className="p-6" aria-busy>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-3 h-9 w-2/3" />
        <Skeleton className="mt-6 h-12 w-40" />
      </Card>
    );
  }

  const record = dailyRecord(history, today);
  const streaks = dailyStreaks(history, today);
  const inProgress = active ? active.outcomes.length : null;

  return (
    <Card tone="ink" shadow="lg" className="relative overflow-hidden p-6 sm:p-7">
      <LogoMark className="pointer-events-none absolute -right-4 -bottom-6 h-36 text-paper opacity-[0.07]" />
      <div className="relative">
        <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-paper/60 uppercase">
          {formatDayDate(today, { weekday: 'long' })}
        </p>
        <h2 className="mt-1 font-display text-4xl font-extrabold">
          Daily set <span className="text-coral">#{today}</span>
        </h2>

        {record ? (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-1.5" aria-label={`Today’s result: ${record.score} of ${record.max}`}>
              {record.outcomes.map((o, i) => (
                <OutcomeChip key={i} result={o.result} tier={o.tier} />
              ))}
            </div>
            <p className="mt-3 flex items-center gap-2 text-paper/80">
              <CheckCircle2 className="size-4 text-coral" aria-hidden />
              Done — {record.score}/{record.max}. Next set in{' '}
              <Countdown className="font-mono font-bold text-paper tabular" />
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <LinkButton href="/daily" variant="primary" icon={<ArrowRight className="size-4" />}>
                See results
              </LinkButton>
              <LinkButton href="/archive" variant="secondary" icon={<Archive className="size-4" />}>
                Archive
              </LinkButton>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 max-w-sm text-paper/80">
              {DAILY_LENGTH} prompts, the same for everyone today.
              {inProgress !== null && ` You’re ${inProgress}/${DAILY_LENGTH} through — the clock is still running.`}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <LinkButton href="/daily" size="lg" icon={<Play className="size-5" />}>
                {inProgress !== null ? 'Resume' : 'Play today'}
              </LinkButton>
              <p className="text-sm text-paper/60">
                Resets in <Countdown className="font-mono font-semibold text-paper tabular" />
              </p>
            </div>
          </>
        )}

        <p className="mt-5 flex items-center gap-1.5 border-t border-paper/15 pt-4 text-sm text-paper/70">
          <Flame className="size-4 text-coral" aria-hidden />
          {streaks.current > 0 ? (
            <>
              <span className="font-bold text-paper">{streaks.current}-day streak</span>
              {streaks.best > streaks.current && <span>· best {streaks.best}</span>}
            </>
          ) : (
            <span>Play today to start a streak.</span>
          )}
        </p>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Modes                                                               */
/* ------------------------------------------------------------------ */

const MODES = [
  {
    href: '/daily',
    icon: CalendarDays,
    title: 'Daily set',
    body: `${DAILY_LENGTH} shared prompts every day, a streak to protect and an emoji grid to brag with.`,
    accent: 'bg-coral',
  },
  {
    href: '/play',
    icon: Shuffle,
    title: 'Free play',
    body: 'Pick a category, length, timer and number of guesses. Pause any time.',
    accent: 'bg-offbeat',
  },
  {
    href: '/party',
    icon: Users,
    title: 'Party',
    body: 'Pass one device around. Same prompt, secret answers — and matching answers split the points.',
    accent: 'bg-obscure',
  },
  {
    href: '/archive',
    icon: Archive,
    title: 'Archive',
    body: 'Missed a day? Every past daily set is playable, with your score saved alongside.',
    accent: 'bg-obvious',
  },
] as const;

function Progress() {
  const hydrated = useHydrated();
  const collection = useStore((s) => s.collection);
  const progress = useMemo(() => collectionProgress(collection), [collection]);
  if (!hydrated) return <Skeleton className="h-28 w-full rounded-2xl" />;
  const share = progress.total ? progress.found / progress.total : 0;
  return (
    <Link
      href="/collection"
      className="group block rounded-2xl border-2 border-line bg-card p-5 shadow-hard-sm transition-transform hover:-translate-y-0.5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-display text-lg font-extrabold">
          <LayoutGrid className="size-5" aria-hidden /> Your collection
        </p>
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
      </div>
      <p className="mt-1 text-sm text-muted">
        Every correct answer you give is kept. {progress.found.toLocaleString()} of {progress.total.toLocaleString()} found.
      </p>
      <div
        className="mt-3 flex h-3 overflow-hidden rounded-full border-2 border-line bg-paper-2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.found}
        aria-label="Answers collected"
      >
        {TIER_ORDER.map((t: TierId) => {
          const w = progress.total ? (progress.byTier[t].found / progress.total) * 100 : 0;
          return w > 0 ? <span key={t} className={clsx('h-full', tierBg[t])} style={{ width: `${w}%` }} /> : null;
        })}
      </div>
      <p className="mt-1.5 text-right font-mono text-xs text-muted">{(share * 100).toFixed(1)}%</p>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Onboarding                                                          */
/* ------------------------------------------------------------------ */

function Onboarding() {
  const hydrated = useHydrated();
  const onboarded = useStore((s) => s.onboarded);
  const setOnboarded = useStore((s) => s.setOnboarded);
  const open = hydrated && !onboarded;
  return (
    <Modal open={open} onClose={() => setOnboarded(true)} title="Welcome to Oddball" description="The trivia game where the obvious answer scores least.">
      <QuickRules />
      <TierStrip compact className="mt-5" />
      <div className="mt-6 flex flex-wrap gap-3">
        <LinkButton href="/daily" data-autofocus onClick={() => setOnboarded(true)} icon={<Play className="size-4" />}>
          Play today’s set
        </LinkButton>
        <Button variant="secondary" onClick={() => setOnboarded(true)}>
          Look around first
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

export function HomeView() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 pb-10 sm:px-6 sm:pt-14">
      <Onboarding />

      <section className="grid items-start gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-line bg-card px-3 py-1 font-mono text-xs font-semibold tracking-wider uppercase shadow-hard-sm">
            <span className="size-2 rounded-full bg-coral" aria-hidden />
            {QUESTIONS.length} prompts · {TOTAL_ANSWERS.toLocaleString()} answers
          </p>
          <h1 className="mt-5 font-display text-[3.2rem] leading-[0.95] font-extrabold text-balance sm:text-7xl">
            Say the thing <span className="relative inline-block text-coral-ink">nobody</span> else would.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-soft sm:text-xl">
            Oddball is open-ended trivia. Name anything that fits the prompt — the rarer your answer, the more it’s
            worth.
          </p>
          <div className="mt-7">
            <TodayCard />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="space-y-5 lg:pt-4"
        >
          <WarmUp />
          <Progress />
        </motion.div>
      </section>

      <section className="mt-16" aria-labelledby="tiers-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Eyebrow>Scoring</Eyebrow>
            <h2 id="tiers-heading" className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">
              Four tiers of correct
            </h2>
          </div>
          <Link href="/how-to-play" className="inline-flex items-center gap-1 font-semibold text-coral-ink hover:underline">
            Full rules <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <TierStrip className="mt-5" />
      </section>

      <section className="mt-16" aria-labelledby="modes-heading">
        <Eyebrow>Ways to play</Eyebrow>
        <h2 id="modes-heading" className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">
          Solo, daily or with friends
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODES.map((m, i) => {
            const Icon = m.icon;
            return (
              <motion.li
                key={m.href}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.06 }}
              >
                <Link
                  href={m.href}
                  className="group flex h-full flex-col rounded-2xl border-2 border-line bg-card p-5 shadow-hard press"
                >
                  <span className={clsx('inline-flex size-11 items-center justify-center rounded-xl border-2 border-line text-[#17150f]', m.accent)}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="mt-4 font-display text-xl font-extrabold">{m.title}</span>
                  <span className="mt-1 flex-1 text-sm text-ink-soft">{m.body}</span>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold">
                    Open <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                  </span>
                </Link>
              </motion.li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
