'use client';

import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { clsx } from 'clsx';
import { ArrowRight, CornerDownLeft, Crown, EyeOff, Plus, RotateCcw, Swords, Trash2, Users, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { getQuestion, questionsInCategory } from '@/data/questions';
import { CATEGORIES, MISS_META, TIERS } from '@/lib/game/tiers';
import { MAX_INPUT_LENGTH } from '@/lib/game/match';
import { randomQuestionIds } from '@/lib/game/daily';
import {
  PARTY_COLORS,
  PARTY_MAX_PLAYERS,
  PARTY_MIN_PLAYERS,
  PARTY_NAME_MAX,
  PARTY_STRIKES,
  partyScores,
  validateRoster,
  type PartyGame,
} from '@/lib/game/party';
import type { CategoryId } from '@/lib/game/types';
import { useStore } from '@/lib/store';
import { useHydrated, useNow } from '@/lib/hooks';
import { feedback, playCue } from '@/lib/feedback';
import { Button } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Controls';
import { Modal } from '@/components/ui/Modal';
import { TierBadge } from '@/components/TierBadge';
import { AnswerBoard, TierCounts } from '@/components/game/AnswerBoard';
import { Burst, StrikePips, TimerRing } from '@/components/game/bits';
import { PageHeader, PageLoading, PageShell } from '@/components/layout/Page';
import { CategoryPicker } from './FreePlayView';

function Avatar({ name, color, size = 'md' }: { name: string; color: string; size?: 'sm' | 'md' | 'xl' }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-full border-2 border-line font-display font-extrabold text-[#17150f]',
        size === 'sm' && 'size-7 text-xs',
        size === 'md' && 'size-10 text-base',
        size === 'xl' && 'size-24 text-4xl',
      )}
      style={{ background: color }}
      aria-hidden
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

// --- Setup -----------------------------------------------------------------

function PartySetup() {
  const roster = useStore((s) => s.roster);
  const history = useStore((s) => s.partyHistory);
  const startParty = useStore((s) => s.startParty);
  const [names, setNames] = useState<string[]>(() => (roster.length >= PARTY_MIN_PLAYERS ? roster : ['', '']));
  const [rounds, setRounds] = useState<3 | 5 | 8>(5);
  const [timer, setTimer] = useState<0 | 20 | 30 | 45>(30);
  const [category, setCategory] = useState<CategoryId | 'mixed'>('mixed');
  const [touched, setTouched] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const validation = validateRoster(names);
  const poolSize = questionsInCategory(category).length;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!validation.ok) {
      const firstBad = validation.errors.findIndex((x) => x !== null);
      if (firstBad >= 0) inputs.current[firstBad]?.focus();
      return;
    }
    feedback('tap');
    startParty({
      names,
      rounds,
      timer,
      category,
      questionIds: randomQuestionIds(
        questionsInCategory(category).map((q) => q.id),
        rounds,
      ),
    });
    window.scrollTo({ top: 0 });
  }

  return (
    <PageShell className="max-w-4xl">
      <PageHeader
        eyebrow="Party mode"
        title="Pass-and-play for 2 to 6"
        lede="Everyone answers the same prompt in secret, one at a time on this device. Rare answers score big — but if two of you say the same thing, it's a clash and you both get half."
      />

      <form onSubmit={submit} noValidate className="mt-8">
        <Card className="space-y-8 p-6 sm:p-8">
          <fieldset>
            <legend className="mb-3 font-display text-lg font-bold">
              Players <span className="font-mono text-sm font-normal text-muted">({names.length}/{PARTY_MAX_PLAYERS})</span>
            </legend>
            <ul className="space-y-3">
              <AnimatePresence initial={false}>
                {names.map((name, i) => {
                  const err = touched ? validation.errors[i] : null;
                  return (
                    <motion.li
                      key={i}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={name || String(i + 1)} color={PARTY_COLORS[i % PARTY_COLORS.length]!} />
                        <div className="min-w-0 flex-1">
                          <label htmlFor={`player-${i}`} className="sr-only">
                            Player {i + 1} name
                          </label>
                          <input
                            id={`player-${i}`}
                            ref={(el) => {
                              inputs.current[i] = el;
                            }}
                            value={name}
                            maxLength={PARTY_NAME_MAX + 4}
                            placeholder={`Player ${i + 1}`}
                            autoComplete="off"
                            onChange={(e) => setNames((n) => n.map((x, j) => (j === i ? e.target.value : x)))}
                            aria-invalid={!!err || undefined}
                            aria-describedby={err ? `player-${i}-err` : undefined}
                            className={clsx(
                              'h-12 w-full rounded-xl border-2 bg-paper px-4 font-semibold focus:outline-none focus-visible:shadow-[0_0_0_4px_var(--coral)] focus-visible:outline-none',
                              err ? 'border-danger' : 'border-line',
                            )}
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="!px-2"
                          disabled={names.length <= PARTY_MIN_PLAYERS}
                          onClick={() => setNames((n) => n.filter((_, j) => j !== i))}
                          aria-label={`Remove player ${i + 1}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                      {err && (
                        <p id={`player-${i}-err`} className="mt-1 ml-13 text-sm font-semibold text-danger">
                          {err}
                        </p>
                      )}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              icon={<Plus className="size-4" />}
              disabled={names.length >= PARTY_MAX_PLAYERS}
              onClick={() => {
                setNames((n) => [...n, '']);
                window.setTimeout(() => inputs.current[names.length]?.focus(), 50);
              }}
            >
              Add player
            </Button>
            {touched && validation.summary && <p className="mt-2 text-sm font-semibold text-danger">{validation.summary}</p>}
          </fieldset>

          <CategoryPicker value={category} onChange={setCategory} />

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="mb-2 font-display text-lg font-bold">Rounds</p>
              <Segmented
                label="Rounds"
                value={rounds}
                onChange={setRounds}
                options={[3, 5, 8].map((n) => ({ value: n as 3 | 5 | 8, label: String(n), disabled: n > poolSize }))}
              />
            </div>
            <div>
              <p className="mb-2 font-display text-lg font-bold">Clock per turn</p>
              <Segmented
                label="Seconds per turn"
                value={timer}
                onChange={setTimer}
                options={[
                  { value: 0 as const, label: 'Off' },
                  { value: 20 as const, label: '20s' },
                  { value: 30 as const, label: '30s' },
                  { value: 45 as const, label: '45s' },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-hairline pt-6">
            <p className="text-sm text-muted">
              {PARTY_STRIKES} guesses per turn. Answers stay hidden until everyone has played.
            </p>
            <Button type="submit" size="lg" icon={<Users className="size-5" />}>
              Start the party
            </Button>
          </div>
        </Card>
      </form>

      {history.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-extrabold">Recent parties</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {history.slice(0, 6).map((p) => (
              <li key={p.id}>
                <Card shadow="sm" className="p-4">
                  <p className="text-sm text-muted">
                    {new Date(p.finishedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })} · {p.rounds} rounds
                  </p>
                  <ol className="mt-2 space-y-1">
                    {p.standings.map((s, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <Avatar name={s.name} color={s.color} size="sm" />
                        <span className="flex-1 truncate font-semibold">
                          {s.name}
                          {i === 0 && <Crown className="ml-1 inline size-4 text-coral" aria-label="winner" />}
                        </span>
                        <span className="font-mono text-sm">{s.score}</span>
                      </li>
                    ))}
                  </ol>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}

// --- Play ------------------------------------------------------------------

function Scoreboard({ party, compact }: { party: PartyGame; compact?: boolean }) {
  const scores = partyScores(party);
  return (
    <LayoutGroup>
      <ol className={clsx('space-y-2', compact && 'space-y-1.5')}>
        {scores.map((s, i) => (
          <motion.li
            key={s.player.id}
            layout
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
            className="flex items-center gap-3 rounded-xl border-2 border-line bg-card px-3 py-2"
          >
            <span className="w-5 font-mono text-sm text-muted">{i + 1}</span>
            <Avatar name={s.player.name} color={s.player.color} size="sm" />
            <span className="flex-1 truncate font-semibold">{s.player.name}</span>
            <span className="font-display text-lg font-extrabold tabular">{s.score}</span>
          </motion.li>
        ))}
      </ol>
    </LayoutGroup>
  );
}

function PartyTurn({ party }: { party: PartyGame }) {
  const submit = useStore((s) => s.partySubmit);
  const timeout = useStore((s) => s.partyTimeout);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastTick = useRef<number | null>(null);
  const now = useNow(200);
  const question = getQuestion(party.questionIds[party.round] ?? '')!;
  const player = party.players[party.turn]!;

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!now || !party.deadline) return;
    const left = party.deadline - now;
    if (left <= 0) {
      timeout();
      feedback('timeout');
      return;
    }
    const secs = Math.ceil(left / 1000);
    if (secs <= 5 && lastTick.current !== secs) {
      lastTick.current = secs;
      playCue('tick');
    }
  }, [now, party.deadline, timeout]);

  const onSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const fb = submit(input);
      if (!fb) return;
      switch (fb.kind) {
        case 'empty':
          return;
        case 'repeat':
          setMessage({ tone: 'info', text: 'You already tried that one.' });
          return;
        case 'ambiguous':
          setMessage({ tone: 'info', text: `Which one — ${fb.options.slice(0, 3).join(' or ')}?` });
          return;
        case 'trap':
        case 'invalid':
          setMessage({
            tone: 'error',
            text: `${fb.kind === 'trap' ? fb.message : 'Not on the board.'}${fb.out ? '' : ` ${fb.strikesLeft} left.`}`,
          });
          setShake((n) => n + 1);
          setInput('');
          feedback('invalid');
          return;
        case 'locked':
          feedback('tap');
          return;
      }
    },
    [input, submit],
  );

  const remaining = party.deadline && now ? Math.max(0, party.deadline - now) : party.timer * 1000;

  return (
    <Card className="p-5 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={player.name} color={player.color} />
          <div>
            <Eyebrow>Your turn</Eyebrow>
            <p className="font-display text-xl font-extrabold">{player.name}</p>
          </div>
        </div>
        {party.timer > 0 && <TimerRing remaining={remaining} total={party.timer * 1000} />}
      </div>
      <h1 className="mt-5 font-display text-3xl leading-[1.08] font-extrabold text-balance sm:text-4xl">
        {question.prompt}
      </h1>
      {question.hint && <p className="mt-2 text-ink-soft">{question.hint}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
        <span>
          <strong className="text-ink">{question.answers.length}</strong> answers on the board
        </span>
        <TierCounts question={question} />
      </div>
      <form onSubmit={onSubmit} className="mt-6" noValidate>
        <label htmlFor="party-answer" className="sr-only">
          Your answer
        </label>
        <motion.div
          key={shake}
          animate={shake ? { x: [0, -10, 10, -7, 7, -3, 0] } : undefined}
          transition={{ duration: 0.4 }}
          className="flex gap-2"
        >
          <input
            ref={inputRef}
            id="party-answer"
            value={input}
            onChange={(e) => {
              setInput(e.target.value.slice(0, MAX_INPUT_LENGTH));
              if (message) setMessage(null);
            }}
            maxLength={MAX_INPUT_LENGTH}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Type your secret answer…"
            aria-describedby="party-feedback"
            className={clsx(
              'h-14 min-w-0 flex-1 rounded-xl border-2 bg-paper px-4 font-display text-xl font-semibold placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-muted focus:outline-none focus-visible:outline-none',
              message?.tone === 'error' ? 'border-danger' : 'border-line focus:shadow-[0_0_0_4px_var(--coral)]',
            )}
          />
          <Button type="submit" size="lg" className="!px-5" disabled={!input.trim()} aria-label="Lock in answer">
            <span className="hidden sm:inline">Lock in</span>
            <CornerDownLeft className="size-5 sm:hidden" />
          </Button>
        </motion.div>
        <div className="mt-3 flex min-h-6 flex-wrap items-start justify-between gap-2">
          <p
            id="party-feedback"
            aria-live="assertive"
            className={clsx('text-sm font-semibold', message?.tone === 'error' ? 'text-danger' : 'text-ink-soft')}
          >
            {message?.text}
          </p>
          <StrikePips total={PARTY_STRIKES} used={party.strikesUsed} />
        </div>
      </form>
    </Card>
  );
}

function PartyReveal({ party }: { party: PartyGame }) {
  const nextRoundAction = useStore((s) => s.partyNext);
  const collection = useStore((s) => s.collection);
  const [board, setBoard] = useState(false);
  const question = getQuestion(party.questionIds[party.round] ?? '')!;
  const answers = party.answers[party.round] ?? [];
  const last = party.round >= party.questionIds.length - 1;
  const best = answers.reduce((m, a) => Math.max(m, a.points), 0);
  const hasOddball = answers.some((a) => a.tier === 'oddball' && !a.clash);

  useEffect(() => {
    feedback(hasOddball ? 'oddball' : 'complete');
  }, [hasOddball]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card className="relative overflow-hidden p-5 sm:p-8">
        {hasOddball && <Burst tier="oddball" seed={party.round + 3} />}
        <Eyebrow>
          Round {party.round + 1} of {party.questionIds.length} · the reveal
        </Eyebrow>
        <h1 className="mt-2 font-display text-2xl leading-tight font-extrabold sm:text-3xl">{question.prompt}</h1>
        <ul className="mt-6 space-y-3">
          {party.players.map((p, i) => {
            const a = answers.find((x) => x.playerId === p.id);
            if (!a) return null;
            return (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.22 }}
                className={clsx(
                  'flex flex-wrap items-center gap-3 rounded-xl border-2 border-line p-3',
                  a.points === best && best > 0 ? 'bg-paper-2 shadow-hard-sm' : 'bg-card',
                )}
              >
                <Avatar name={p.name} color={p.color} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-muted">{p.name}</p>
                  <p className="truncate font-display text-xl font-bold">
                    {a.answer ?? (a.result === 'timeout' ? MISS_META.timeout.name : MISS_META.miss.name)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {a.tier && <TierBadge tier={a.tier} size="sm" showPoints={false} />}
                  {a.clash && (
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-line bg-danger px-2 py-0.5 text-xs font-bold text-white">
                      <Swords className="size-3" /> Clash ½
                    </span>
                  )}
                  <span className="w-12 text-right font-display text-2xl font-extrabold">+{a.points}</span>
                </div>
              </motion.li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => setBoard((b) => !b)}
          className="mt-5 text-sm font-semibold text-ink-soft hover:text-ink"
          aria-expanded={board}
        >
          {board ? 'Hide the board' : 'Show the full board'}
        </button>
        {board && (
          <AnswerBoard
            className="mt-4"
            question={question}
            highlight={answers.map((a) => a.answer).filter((x): x is string => !!x)}
            found={collection[question.id] ?? []}
          />
        )}
        <div className="mt-6 flex justify-end">
          <Button size="lg" onClick={() => nextRoundAction()} autoFocus>
            {last ? 'Final standings' : 'Next round'} <ArrowRight className="size-5" />
          </Button>
        </div>
      </Card>
      <aside>
        <Eyebrow className="mb-2">Standings</Eyebrow>
        <Scoreboard party={party} />
      </aside>
    </div>
  );
}

function PartyFinal({ party }: { party: PartyGame }) {
  const save = useStore((s) => s.partySave);
  const quit = useStore((s) => s.partyQuit);
  const startParty = useStore((s) => s.startParty);
  const scores = partyScores(party);
  const top = scores[0]!;
  const tied = scores.filter((s) => s.score === top.score);

  useEffect(() => {
    save();
    feedback('complete');
  }, [save]);

  const podium = [scores[1], scores[0], scores[2]].filter(Boolean) as typeof scores;

  return (
    <Card className="relative overflow-hidden p-6 sm:p-10">
      <Burst tier="oddball" seed={42} />
      <div className="relative text-center">
        <Eyebrow>Final standings · {party.questionIds.length} rounds</Eyebrow>
        <h1 className="mt-3 font-display text-4xl font-extrabold sm:text-5xl">
          {tied.length > 1 ? `It's a tie: ${tied.map((t) => t.player.name).join(' & ')}!` : `${top.player.name} wins!`}
        </h1>
      </div>

      <div className="relative mt-10 flex items-end justify-center gap-3 sm:gap-6">
        {podium.map((s) => {
          const place = scores.indexOf(s);
          const height = place === 0 ? 'h-36' : place === 1 ? 'h-24' : 'h-16';
          return (
            <motion.div
              key={s.player.id}
              className="flex w-24 flex-col items-center sm:w-32"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + (2 - place) * 0.2, type: 'spring', stiffness: 300, damping: 20 }}
            >
              {place === 0 && <Crown className="mb-1 size-8 text-coral" aria-hidden />}
              <Avatar name={s.player.name} color={s.player.color} size={place === 0 ? 'xl' : 'md'} />
              <p className="mt-2 w-full truncate text-center font-display font-bold">{s.player.name}</p>
              <p className="font-mono text-sm">{s.score} pts</p>
              <div
                className={clsx(
                  'mt-2 flex w-full items-start justify-center rounded-t-xl border-2 border-b-0 border-line pt-2 font-display text-3xl font-extrabold',
                  height,
                  place === 0 ? 'bg-coral text-[#17150f]' : 'bg-paper-2',
                )}
              >
                {place + 1}
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="relative mt-8 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-line">
              <th className="py-2 pr-2 font-semibold">#</th>
              <th className="py-2 pr-2 font-semibold">Player</th>
              <th className="py-2 pr-2 text-right font-semibold">{TIERS.oddball.glyph} Oddballs</th>
              <th className="py-2 pr-2 text-right font-semibold">Clashes</th>
              <th className="py-2 text-right font-semibold">Points</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((s, i) => (
              <tr key={s.player.id} className="border-b border-hairline">
                <td className="py-2 pr-2 font-mono">{i + 1}</td>
                <td className="py-2 pr-2">
                  <span className="flex items-center gap-2 font-semibold">
                    <Avatar name={s.player.name} color={s.player.color} size="sm" /> {s.player.name}
                  </span>
                </td>
                <td className="py-2 pr-2 text-right font-mono">{s.oddballs}</td>
                <td className="py-2 pr-2 text-right font-mono">{s.clashes}</td>
                <td className="py-2 text-right font-display text-lg font-extrabold">{s.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="relative mt-8 flex flex-wrap justify-center gap-3">
        <Button
          size="lg"
          icon={<RotateCcw className="size-5" />}
          onClick={() =>
            startParty({
              names: party.players.map((p) => p.name),
              rounds: party.questionIds.length,
              timer: party.timer,
              category: party.category,
              questionIds: randomQuestionIds(
                questionsInCategory(party.category).map((q) => q.id),
                party.questionIds.length,
                party.questionIds,
              ),
            })
          }
        >
          Rematch
        </Button>
        <Button size="lg" variant="secondary" onClick={() => quit()}>
          New party
        </Button>
      </div>
    </Card>
  );
}

function PartyPlay({ party }: { party: PartyGame }) {
  const handoff = useStore((s) => s.partyHandoff);
  const beginTurn = useStore((s) => s.partyBeginTurn);
  const quit = useStore((s) => s.partyQuit);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const question = getQuestion(party.questionIds[party.round] ?? '');
  const player = party.players[party.turn];
  const prev = party.turn > 0 ? party.players[party.turn - 1] : undefined;

  // Every screen change (handoff, turn, reveal) starts at the top of the page.
  useEffect(() => {
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
  }, [party.phase, party.round, party.turn]);

  if (!question || !player) return null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-10 sm:px-6 sm:pt-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <Eyebrow>
            Party · {party.category === 'mixed' ? 'Everything' : CATEGORIES[party.category].name}
          </Eyebrow>
          <p className="font-display text-xl font-extrabold">
            {party.phase === 'final' ? 'Game over' : `Round ${party.round + 1} of ${party.questionIds.length}`}
          </p>
        </div>
        {party.phase !== 'final' && (
          <Button variant="ghost" size="sm" icon={<X className="size-4" />} onClick={() => setConfirmQuit(true)}>
            End party
          </Button>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${party.phase}-${party.round}-${party.turn}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.22 }}
        >
          {party.phase === 'round-intro' && (
            <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
              <Card className="p-6 sm:p-10">
                <Eyebrow>
                  Round {party.round + 1} · {CATEGORIES[question.category].name}
                </Eyebrow>
                <h1 className="mt-3 font-display text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl">
                  {question.prompt}
                </h1>
                {question.hint && <p className="mt-2 text-ink-soft">{question.hint}</p>}
                <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                  <span>
                    <strong className="text-ink">{question.answers.length}</strong> answers on the board
                  </span>
                  <TierCounts question={question} />
                </p>
                <p className="mt-6 rounded-xl bg-paper-2 p-3 text-sm text-ink-soft">
                  <Swords className="mr-1 inline size-4 align-[-3px]" aria-hidden />
                  Think now — but keep it to yourself. Matching answers clash and score half.
                </p>
                <Button className="mt-8" size="lg" onClick={handoff}>
                  Pass to {party.players[0]!.name} <ArrowRight className="size-5" />
                </Button>
              </Card>
              <aside>
                <Eyebrow className="mb-2">Standings</Eyebrow>
                <Scoreboard party={party} compact />
              </aside>
            </div>
          )}

          {(party.phase === 'handoff' || party.phase === 'locked') && (
            <Card className="mx-auto max-w-xl p-8 text-center sm:p-12">
              {party.phase === 'locked' && prev && (
                <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-paper-2 px-3 py-1 text-sm font-semibold">
                  <EyeOff className="size-4" aria-hidden /> {prev.name}&apos;s answer is locked in and hidden
                </p>
              )}
              <div className="flex justify-center">
                <Avatar name={player.name} color={player.color} size="xl" />
              </div>
              <Eyebrow className="mt-6">Pass the device to</Eyebrow>
              <p className="mt-1 font-display text-5xl font-extrabold">{player.name}</p>
              <p className="mt-3 text-ink-soft">Everyone else, no peeking.</p>
              <Button className="mt-8" size="lg" onClick={beginTurn} autoFocus>
                I&apos;m {player.name} — show me
              </Button>
            </Card>
          )}

          {party.phase === 'answering' && <PartyTurn party={party} />}
          {party.phase === 'reveal' && <PartyReveal party={party} />}
          {party.phase === 'final' && <PartyFinal party={party} />}
        </motion.div>
      </AnimatePresence>

      <Modal
        open={confirmQuit}
        onClose={() => setConfirmQuit(false)}
        title="End this party?"
        description="Scores from this game won't be saved."
        size="sm"
      >
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmQuit(false)} data-autofocus>
            Keep playing
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirmQuit(false);
              quit();
            }}
          >
            End party
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export function PartyView() {
  const hydrated = useHydrated();
  const party = useStore((s) => s.party);
  if (!hydrated) return <PageLoading label="Loading party mode…" />;
  return party ? <PartyPlay party={party} /> : <PartySetup />;
}
