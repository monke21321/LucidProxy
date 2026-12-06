'use client';

import { motion } from 'framer-motion';
import { clsx } from 'clsx';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { TIERS, TIER_ORDER } from '@/lib/game/tiers';
import type { Question, TierId } from '@/lib/game/types';
import { tierSoftBg, tierText } from '@/components/TierBadge';

const PREVIEW = 14;

/**
 * Every accepted answer for a prompt, grouped by tier. Highlights the
 * player's pick(s) and marks answers already in their collection.
 */
export function AnswerBoard({
  question,
  highlight = [],
  found = [],
  className,
}: {
  question: Question;
  highlight?: string[];
  found?: string[];
  className?: string;
}) {
  const [expanded, setExpanded] = useState<Partial<Record<TierId, boolean>>>({});
  const foundSet = new Set(found);
  return (
    <div className={clsx('space-y-4', className)}>
      {TIER_ORDER.map((tier, ti) => {
        const answers = question.answers.filter((a) => a.tier === tier);
        const picked = answers.filter((a) => highlight.includes(a.canonical));
        const rest = answers.filter((a) => !highlight.includes(a.canonical));
        const ordered = [...picked, ...rest];
        const open = expanded[tier] ?? false;
        const shown = open ? ordered : ordered.slice(0, PREVIEW);
        return (
          <motion.section
            key={tier}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * ti }}
            aria-label={`${TIERS[tier].name} answers`}
          >
            <h4 className="mb-2 flex items-center gap-2 font-display text-sm font-bold">
              <span className={tierText[tier]} aria-hidden>
                {TIERS[tier].glyph}
              </span>
              {TIERS[tier].name}
              <span className="font-mono text-xs font-medium text-muted">
                {answers.length} · {TIERS[tier].points} pts
              </span>
            </h4>
            <ul className="flex flex-wrap gap-1.5">
              {shown.map((a) => {
                const mine = highlight.includes(a.canonical);
                const got = foundSet.has(a.canonical);
                return (
                  <li
                    key={a.canonical}
                    className={clsx(
                      'inline-flex items-center gap-1 rounded-lg border-2 px-2 py-0.5 text-sm',
                      mine
                        ? clsx('border-line font-bold shadow-hard-sm', tierSoftBg[tier])
                        : got
                          ? 'border-ink/30 bg-card'
                          : 'border-transparent bg-ink/[0.05] text-ink-soft',
                    )}
                  >
                    {(mine || got) && <Check className={clsx('size-3.5', mine ? tierText[tier] : 'text-muted')} aria-label="found" />}
                    {a.canonical}
                  </li>
                );
              })}
              {ordered.length > PREVIEW && (
                <li>
                  <button
                    type="button"
                    onClick={() => setExpanded((e) => ({ ...e, [tier]: !open }))}
                    className="rounded-lg px-2 py-0.5 text-sm font-semibold text-coral-ink underline-offset-2 hover:underline"
                    aria-expanded={open}
                  >
                    {open ? 'Show fewer' : `+${ordered.length - PREVIEW} more`}
                  </button>
                </li>
              )}
            </ul>
          </motion.section>
        );
      })}
      {question.note && <p className="rounded-xl bg-ink/[0.05] px-3 py-2 text-sm text-ink-soft">💡 {question.note}</p>}
    </div>
  );
}

/** Tiny tier breakdown: how many answers live in each tier. */
export function TierCounts({ question }: { question: Question }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {TIER_ORDER.map((tier) => (
        <span key={tier} className="inline-flex items-center gap-1 font-mono text-xs text-muted">
          <span className={tierText[tier]} aria-hidden>
            {TIERS[tier].glyph}
          </span>
          {question.answers.filter((a) => a.tier === tier).length}
          <span className="sr-only">{TIERS[tier].name}</span>
        </span>
      ))}
    </span>
  );
}
