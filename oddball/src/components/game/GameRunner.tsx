'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import { ArrowRight, CornerDownLeft, Eye, EyeOff, Pause, Play, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { getQuestion } from '@/data/questions';
import { CATEGORIES, MISS_META, TIERS } from '@/lib/game/tiers';
import { MAX_INPUT_LENGTH, normalizeKey } from '@/lib/game/match';
import { totalScore } from '@/lib/game/scoring';
import { useStore, type GameRecord } from '@/lib/store';
import { useNow } from '@/lib/hooks';
import { feedback as cue, playCue } from '@/lib/feedback';
import { Button } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { TierBadge } from '@/components/TierBadge';
import { AnswerBoard, TierCounts } from './AnswerBoard';
import { Burst, CountUp, ProgressPips, StrikePips, TimerRing } from './bits';

type Message = { tone: 'error' | 'info' | 'trap'; text: string } | null;

export function GameRunner({
  gameKey,
  title,
  onComplete,
  onQuit,
}: {
  gameKey: string;
  title: string;
  onComplete: (record: GameRecord) => void;
  /** Only free play can be abandoned. */
  onQuit?: () => void;
}) {
  const game = useStore((s) => s.active[gameKey]);
  const submit = useStore((s) => s.submitAnswer);
  const expire = useStore((s) => s.expireQuestion);
  const next = useStore((s) => s.nextQuestion);
  const pause = useStore((s) => s.pause);
  const resume = useStore((s) => s.resume);
  const showBoardPref = useStore((s) => s.settings.showBoard);
  const collection = useStore((s) => s.collection);

  const [input, setInput] = useState('');
  const [message, setMessage] = useState<Message>(null);
  const [shake, setShake] = useState(0);
  const [boardOpen, setBoardOpen] = useState(showBoardPref);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const lastTick = useRef<string | null>(null);
  const now = useNow(200);

  const index = game?.index ?? 0;
  const phase = game?.phase;
  const question = game ? getQuestion(game.questionIds[game.index] ?? '') : undefined;
  const outcome = game?.phase === 'revealed' ? game.outcomes[game.index] : undefined;
  const paused = game?.pausedRemaining != null;

  // Reset per-prompt UI when the prompt changes (adjusting state during render).
  const [promptIndex, setPromptIndex] = useState(index);
  if (promptIndex !== index) {
    setPromptIndex(index);
    setInput('');
    setMessage(null);
    setBoardOpen(showBoardPref);
  }

  // Each new prompt starts at the top so the progress row isn't hidden under the sticky header.
  useEffect(() => {
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
  }, [index]);

  useEffect(() => {
    if (phase === 'answering' && !paused) inputRef.current?.focus({ preventScroll: true });
    if (phase === 'revealed') window.setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 350);
  }, [phase, index, paused]);

  // Clock: expire the prompt when the deadline passes; tick in the final seconds.
  const deadline = game?.deadline ?? null;
  useEffect(() => {
    if (!now || !deadline || phase !== 'answering') return;
    const left = deadline - now;
    if (left <= 0) {
      expire(gameKey);
      cue('timeout');
      return;
    }
    const secs = Math.ceil(left / 1000);
    const tickKey = `${index}:${secs}`;
    if (secs <= 5 && lastTick.current !== tickKey) {
      lastTick.current = tickKey;
      playCue('tick');
    }
  }, [now, deadline, phase, expire, gameKey, index]);

  const onSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      if (!game || game.phase !== 'answering' || paused) return;
      const fb = submit(gameKey, input);
      if (!fb) return;
      switch (fb.kind) {
        case 'empty':
          inputRef.current?.focus();
          return;
        case 'repeat':
          setMessage({ tone: 'info', text: 'You already tried that one.' });
          return;
        case 'ambiguous':
          setMessage({
            tone: 'info',
            text: `Which one — ${fb.options.slice(0, 3).join(' or ')}? Add a little more detail.`,
          });
          return;
        case 'trap':
        case 'invalid': {
          const base = fb.kind === 'trap' ? fb.message : 'Not on the board.';
          const tail = fb.out ? ' Out of guesses.' : fb.strikesLeft >= 50 ? '' : ` ${fb.strikesLeft} ${fb.strikesLeft === 1 ? 'guess' : 'guesses'} left.`;
          setMessage({ tone: fb.kind === 'trap' ? 'trap' : 'error', text: base + tail });
          setShake((n) => n + 1);
          setInput('');
          cue('invalid');
          return;
        }
        case 'valid':
          setMessage(null);
          setInput('');
          cue(fb.outcome.tier ?? 'obvious');
          return;
      }
    },
    [game, gameKey, input, paused, submit],
  );

  const onNext = useCallback(() => {
    const record = next(gameKey);
    if (record) {
      cue('complete');
      onComplete(record);
    } else {
      cue('tap');
    }
  }, [gameKey, next, onComplete]);

  if (!game || !question) return null;

  const total = game.questionIds.length;
  const score = totalScore(game.outcomes);
  const remaining = paused ? game.pausedRemaining! : deadline && now ? Math.max(0, deadline - now) : game.timer * 1000;
  const last = index >= total - 1;
  const answerKey = outcome?.answer ? normalizeKey(outcome.answer) : '';
  const counted = outcome?.input && outcome.answer && normalizeKey(outcome.input) !== answerKey;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-10 sm:px-6 sm:pt-8">
      {/* Status bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <Eyebrow>{title}</Eyebrow>
          <div className="mt-1.5">
            <ProgressPips total={total} outcomes={game.outcomes} current={index} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <Eyebrow>Score</Eyebrow>
            <p className="font-display text-2xl leading-tight font-extrabold">
              <CountUp value={score} duration={0.6} />
            </p>
          </div>
          {game.timer > 0 && phase === 'answering' && (
            <TimerRing remaining={remaining} total={game.timer * 1000} paused={paused} />
          )}
          {game.mode === 'free' && game.timer > 0 && phase === 'answering' && (
            <Button
              variant="secondary"
              size="sm"
              className="!px-2.5"
              onClick={() => (paused ? resume(gameKey) : pause(gameKey))}
              aria-label={paused ? 'Resume' : 'Pause'}
            >
              {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
            </Button>
          )}
          {onQuit && (
            <Button variant="ghost" size="sm" className="!px-2" onClick={() => setConfirmQuit(true)} aria-label="Quit game">
              <X className="size-5" />
            </Button>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        >
          <Card className="relative overflow-hidden p-5 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border-2 border-line bg-paper-2 px-2.5 py-0.5 text-xs font-bold">
                {CATEGORIES[question.category].name}
              </span>
              <span className="font-mono text-xs text-muted">
                Prompt {index + 1} of {total}
              </span>
            </div>

            <h1
              className={clsx(
                'mt-4 font-display text-3xl leading-[1.08] font-extrabold text-balance sm:text-[2.6rem]',
                paused && 'blur-md select-none',
              )}
              aria-hidden={paused || undefined}
            >
              {question.prompt}
            </h1>
            {question.hint && !paused && <p className="mt-2 text-ink-soft">{question.hint}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span>
                <strong className="text-ink">{question.answers.length}</strong> answers on the board
              </span>
              <TierCounts question={question} />
            </div>

            {phase === 'answering' && (
              <div className="mt-6">
                {paused ? (
                  <div className="rounded-xl border-2 border-dashed border-ink/30 p-6 text-center">
                    <p className="font-display text-xl font-bold">Paused</p>
                    <p className="mt-1 text-sm text-muted">The prompt is hidden while the clock is stopped.</p>
                    <Button className="mt-4" icon={<Play className="size-4" />} onClick={() => resume(gameKey)}>
                      Resume
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={onSubmit} noValidate>
                    <label htmlFor="answer" className="sr-only">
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
                        id="answer"
                        name="answer"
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
                        placeholder="Type an answer…"
                        aria-invalid={message?.tone === 'error' || message?.tone === 'trap' || undefined}
                        aria-describedby="answer-feedback"
                        className={clsx(
                          'h-14 min-w-0 flex-1 rounded-xl border-2 bg-paper px-4 font-display text-xl font-semibold placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-muted focus:outline-none focus-visible:outline-none',
                          message?.tone === 'error' || message?.tone === 'trap'
                            ? 'border-danger'
                            : 'border-line focus:shadow-[0_0_0_4px_var(--coral)]',
                        )}
                      />
                      <Button type="submit" size="lg" className="!px-5" disabled={!input.trim()} aria-label="Submit answer">
                        <span className="hidden sm:inline">Lock in</span>
                        <CornerDownLeft className="size-5 sm:hidden" />
                      </Button>
                    </motion.div>
                    <div className="mt-3 flex min-h-6 flex-wrap items-start justify-between gap-2">
                      <p
                        id="answer-feedback"
                        aria-live="assertive"
                        className={clsx(
                          'text-sm font-semibold',
                          message?.tone === 'error' && 'text-danger',
                          message?.tone === 'trap' && 'text-coral-ink',
                          message?.tone === 'info' && 'text-ink-soft',
                        )}
                      >
                        {message?.text}
                      </p>
                      <StrikePips total={game.strikes} used={game.strikesUsed} />
                    </div>
                  </form>
                )}
              </div>
            )}

            {phase === 'revealed' && outcome && (
              <div className="mt-6">
                <div className="relative flex flex-col items-start gap-3 rounded-xl border-2 border-line bg-paper-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                  {outcome.result === 'valid' && outcome.tier && <Burst tier={outcome.tier} seed={index + 1} />}
                  <div className="relative">
                    {outcome.result === 'valid' && outcome.tier ? (
                      <>
                        <motion.div
                          initial={{ scale: 0.4, rotate: -8, opacity: 0 }}
                          animate={{ scale: 1, rotate: 0, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                        >
                          <TierBadge tier={outcome.tier} size="lg" />
                        </motion.div>
                        <p className="mt-2 font-display text-xl font-bold">
                          {outcome.answer}
                          {counted && (
                            <span className="ml-2 font-sans text-sm font-normal text-muted">
                              (you typed “{outcome.input}”)
                            </span>
                          )}
                        </p>
                        <p className="text-sm text-ink-soft">{TIERS[outcome.tier].blurb}</p>
                      </>
                    ) : (
                      <>
                        <motion.p
                          initial={{ scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="inline-flex items-center gap-2 rounded-full border-2 border-line bg-ink px-4 py-1.5 font-display text-lg font-bold text-paper"
                        >
                          {outcome.result === 'timeout' ? MISS_META.timeout.glyph : MISS_META.miss.glyph}{' '}
                          {outcome.result === 'timeout' ? MISS_META.timeout.name : MISS_META.miss.name}
                        </motion.p>
                        <p className="mt-2 text-sm text-ink-soft">
                          {outcome.result === 'timeout' ? MISS_META.timeout.blurb : MISS_META.miss.blurb} Here is what
                          you could have said.
                        </p>
                      </>
                    )}
                  </div>
                  <p className="relative font-display text-4xl font-extrabold text-ink">+{outcome.points}</p>
                </div>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => setBoardOpen((v) => !v)}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-ink-soft hover:text-ink"
                    aria-expanded={boardOpen}
                    aria-controls="answer-board"
                  >
                    {boardOpen ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    {boardOpen ? 'Hide the board' : 'Show the full board'}
                  </button>
                  <AnimatePresence initial={false}>
                    {boardOpen && (
                      <motion.div
                        id="answer-board"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <AnswerBoard
                          className="pt-4"
                          question={question}
                          highlight={outcome.answer ? [outcome.answer] : []}
                          found={collection[question.id] ?? []}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="mt-6 flex justify-end">
                  <Button ref={nextRef} size="lg" onClick={onNext} icon={undefined}>
                    {last ? 'See results' : 'Next prompt'} <ArrowRight className="size-5" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </motion.div>
      </AnimatePresence>

      <Modal
        open={confirmQuit}
        onClose={() => setConfirmQuit(false)}
        title="Quit this game?"
        description="Your answers so far won't be saved to your stats."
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
              onQuit?.();
            }}
          >
            Quit game
          </Button>
        </div>
      </Modal>
    </div>
  );
}
