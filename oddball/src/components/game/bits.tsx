'use client';

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { clsx } from 'clsx';
import { useEffect, useMemo } from 'react';
import { OutcomeChip } from '@/components/TierBadge';
import type { QuestionOutcome, TierId } from '@/lib/game/types';
import { mulberry32 } from '@/lib/game/daily';

/** Circular countdown. `remaining` and `total` are in ms. */
export function TimerRing({
  remaining,
  total,
  paused,
  size = 56,
}: {
  remaining: number;
  total: number;
  paused?: boolean;
  size?: number;
}) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const secs = Math.ceil(remaining / 1000);
  const urgent = secs <= 5 && !paused;
  return (
    <div
      className={clsx('relative shrink-0', urgent && 'animate-[bob_0.5s_ease-in-out_infinite]')}
      style={{ width: size, height: size }}
      role="timer"
      aria-label={paused ? 'Timer paused' : `${secs} seconds left`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="var(--card)" stroke="var(--line)" strokeWidth={2} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r - 3.5}
          fill="none"
          stroke={urgent ? 'var(--danger)' : 'var(--coral)'}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={2 * Math.PI * (r - 3.5)}
          strokeDashoffset={(1 - frac) * 2 * Math.PI * (r - 3.5)}
          style={{ transition: 'stroke-dashoffset 250ms linear, stroke 200ms' }}
        />
        <circle cx={size / 2} cy={size / 2} r={c / (2 * Math.PI)} fill="none" stroke="none" />
      </svg>
      <span
        className={clsx(
          'absolute inset-0 flex items-center justify-center font-mono text-base font-bold tabular',
          urgent && 'text-danger',
        )}
      >
        {paused ? '❚❚' : secs}
      </span>
    </div>
  );
}

export function ProgressPips({
  total,
  outcomes,
  current,
}: {
  total: number;
  outcomes: QuestionOutcome[];
  current: number;
}) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Progress">
      {Array.from({ length: total }, (_, i) => {
        const o = outcomes[i];
        const isCurrent = i === current && !o;
        return (
          <li key={i} className="relative" aria-label={`Prompt ${i + 1}${o ? `: ${o.result}` : isCurrent ? ': current' : ''}`}>
            {o ? (
              <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} className="block">
                <OutcomeChip result={o.result} tier={o.tier} size="sm" />
              </motion.span>
            ) : (
              <span
                className={clsx(
                  'block size-6 rounded-lg border-2',
                  isCurrent ? 'border-line bg-card shadow-hard-sm' : 'border-dashed border-ink/25',
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function StrikePips({ total, used }: { total: number; used: number }) {
  if (total >= 99) return <span className="text-xs font-semibold text-muted">Unlimited guesses</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted" aria-label={`${total - used} of ${total} guesses left`}>
      {Array.from({ length: total }, (_, i) => (
        <motion.span
          key={i}
          animate={{ scale: i < used ? 0.8 : 1 }}
          className={clsx(
            'inline-block size-3 rounded-full border-2 border-line',
            i < used ? 'bg-ink/15' : 'bg-coral',
          )}
        />
      ))}
      <span className="ml-1">{total - used} left</span>
    </span>
  );
}

export function CountUp({ value, className, duration = 0.9 }: { value: number; className?: string; duration?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const rounded = useTransform(mv, (v) => Math.round(v).toString());
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [value, mv, duration, reduce]);
  return <motion.span className={clsx('tabular', className)}>{rounded}</motion.span>;
}

const BURST_COLORS: Record<TierId, string[]> = {
  obvious: ['var(--tier-obvious)'],
  offbeat: ['var(--tier-offbeat)', 'var(--tier-obvious)'],
  obscure: ['var(--tier-obscure)', 'var(--tier-offbeat)'],
  oddball: ['var(--tier-oddball)', 'var(--tier-obscure)', 'var(--tier-offbeat)', '#ffd166'],
};

function burstParts(tier: TierId, count: number, seed: number) {
  const rnd = mulberry32(seed * 9301 + 49297);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + rnd() * 0.5;
    const dist = 60 + rnd() * (tier === 'oddball' ? 140 : 80);
    return {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 20,
      size: 6 + rnd() * (tier === 'oddball' ? 12 : 7),
      color: BURST_COLORS[tier][i % BURST_COLORS[tier].length]!,
      delay: rnd() * 0.08,
    };
  });
}

/** A spray of little balls. Bigger and livelier for rarer tiers. */
export function Burst({ tier, seed = 1 }: { tier: TierId; seed?: number }) {
  const reduce = useReducedMotion();
  const count = { obvious: 6, offbeat: 10, obscure: 14, oddball: 26 }[tier];
  const parts = useMemo(() => burstParts(tier, count, seed), [count, seed, tier]);
  if (reduce) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      {parts.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full border-[1.5px] border-line"
          style={{ width: p.size, height: p.size, background: p.color }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.3 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 40], opacity: [1, 1, 0], scale: 1 }}
          transition={{ duration: 1.1, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </div>
  );
}
