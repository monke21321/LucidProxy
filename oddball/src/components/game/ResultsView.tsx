'use client';

import { motion } from 'framer-motion';
import { clsx } from 'clsx';
import { Check, ChevronDown, Share2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { getQuestion } from '@/data/questions';
import { MISS_META, TIERS, rankTitle } from '@/lib/game/tiers';
import { shareText, tierCounts } from '@/lib/game/scoring';
import type { GameRecord } from '@/lib/store';
import { useStore } from '@/lib/store';
import { Button } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { OutcomeChip, tierText } from '@/components/TierBadge';
import { useToast } from '@/components/ui/Toast';
import { AnswerBoard } from './AnswerBoard';
import { CountUp } from './bits';

export function ShareButton({ text, className }: { text: string; className?: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onShare() {
    setBusy(true);
    try {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      if (coarse && typeof navigator.share === 'function') {
        try {
          await navigator.share({ text });
          return;
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError') return;
          // Fall through to the clipboard.
        }
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (!ok) throw new Error('copy failed');
      }
      setDone(true);
      toast.show('Results copied to your clipboard.', 'success');
      window.setTimeout(() => setDone(false), 2000);
    } catch {
      toast.show("Couldn't copy automatically — select the preview text and copy it.", 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      onClick={onShare}
      loading={busy}
      className={className}
      icon={done ? <Check className="size-4" /> : <Share2 className="size-4" />}
    >
      {done ? 'Copied' : 'Share results'}
    </Button>
  );
}

export function ResultsView({
  record,
  title,
  shareLabel,
  children,
}: {
  record: GameRecord;
  title: string;
  shareLabel: string;
  children?: ReactNode;
}) {
  const collection = useStore((s) => s.collection);
  const [open, setOpen] = useState<number | null>(null);
  const rank = rankTitle(record.score, record.max);
  const counts = tierCounts(record.outcomes);
  const text = shareText({
    label: shareLabel,
    outcomes: record.outcomes,
    hard: record.hard,
    url: typeof window !== 'undefined' ? window.location.origin : undefined,
  });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 sm:px-6 sm:pt-10">
      <Card className="relative overflow-hidden p-6 sm:p-9">
        <Eyebrow>{title}</Eyebrow>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
          <div>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="font-display text-4xl leading-none font-extrabold sm:text-5xl"
            >
              {rank.title}
            </motion.h1>
            <p className="mt-2 text-ink-soft">{rank.line}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-6xl leading-none font-extrabold sm:text-7xl">
              <CountUp value={record.score} />
            </p>
            <p className="mt-1 font-mono text-sm text-muted">
              of {record.max} points{record.hard ? ' · hard mode' : ''}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2" aria-label="Your prompts">
          {record.outcomes.map((o, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, y: 14, rotate: -6 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ delay: 0.15 + i * 0.08, type: 'spring', stiffness: 400, damping: 20 }}
            >
              <OutcomeChip result={o.result} tier={o.tier} size="lg" />
            </motion.span>
          ))}
        </div>

        <dl className="mt-6 grid grid-cols-5 gap-2 text-center">
          {(['oddball', 'obscure', 'offbeat', 'obvious'] as const).map((t) => (
            <div key={t} className="rounded-xl bg-paper-2 px-1 py-2">
              <dt className="truncate text-[11px] font-semibold text-muted">
                <span className={tierText[t]} aria-hidden>
                  {TIERS[t].glyph}
                </span>{' '}
                {TIERS[t].name}
              </dt>
              <dd className="font-display text-xl font-extrabold">{counts[t]}</dd>
            </div>
          ))}
          <div className="rounded-xl bg-paper-2 px-1 py-2">
            <dt className="truncate text-[11px] font-semibold text-muted">✕ Missed</dt>
            <dd className="font-display text-xl font-extrabold">{counts.miss}</dd>
          </div>
        </dl>

        <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center">
          <ShareButton text={text} />
          <pre className="flex-1 overflow-x-auto rounded-xl border-2 border-dashed border-ink/25 px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre text-ink-soft select-all">
            {text}
          </pre>
        </div>
        {children && <div className="mt-6 border-t-2 border-hairline pt-6">{children}</div>}
      </Card>

      <h2 className="mt-10 mb-3 font-display text-2xl font-extrabold">Your answers</h2>
      <ol className="space-y-3">
        {record.outcomes.map((o, i) => {
          const q = getQuestion(o.questionId);
          if (!q) return null;
          const isOpen = open === i;
          return (
            <li key={i}>
              <Card shadow="sm" className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 p-4 text-left hover:bg-ink/[0.03]"
                >
                  <OutcomeChip result={o.result} tier={o.tier} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{q.prompt}</span>
                    <span className="block truncate text-sm text-muted">
                      {o.result === 'valid'
                        ? `${o.answer} · ${o.tier ? TIERS[o.tier].name : ''}`
                        : o.result === 'timeout'
                          ? MISS_META.timeout.name
                          : `${MISS_META.miss.name}${o.input ? ` — last guess “${o.input}”` : ''}`}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-bold">+{o.points}</span>
                  <ChevronDown className={clsx('size-5 shrink-0 transition-transform', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <div className="border-t-2 border-hairline p-4">
                    <AnswerBoard
                      question={q}
                      highlight={o.answer ? [o.answer] : []}
                      found={collection[q.id] ?? []}
                    />
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
