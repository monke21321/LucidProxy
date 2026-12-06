import { clsx } from 'clsx';
import { MISS_META, TIERS } from '@/lib/game/tiers';
import type { OutcomeResult, TierId } from '@/lib/game/types';

export const tierText: Record<TierId, string> = {
  obvious: 'text-obvious',
  offbeat: 'text-offbeat',
  obscure: 'text-obscure',
  oddball: 'text-oddball',
};

export const tierBg: Record<TierId, string> = {
  obvious: 'bg-obvious',
  offbeat: 'bg-offbeat',
  obscure: 'bg-obscure',
  oddball: 'bg-oddball',
};

export const tierSoftBg: Record<TierId, string> = {
  obvious: 'bg-obvious-bg',
  offbeat: 'bg-offbeat-bg',
  obscure: 'bg-obscure-bg',
  oddball: 'bg-oddball-bg',
};

export function TierBadge({
  tier,
  size = 'md',
  showPoints = true,
  className,
}: {
  tier: TierId;
  size?: 'sm' | 'md' | 'lg';
  showPoints?: boolean;
  className?: string;
}) {
  const meta = TIERS[tier];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border-2 border-line font-display font-bold',
        tierSoftBg[tier],
        size === 'sm' && 'px-2 py-0.5 text-xs',
        size === 'md' && 'px-3 py-1 text-sm',
        size === 'lg' && 'px-4 py-1.5 text-lg',
        className,
      )}
    >
      <span className={tierText[tier]} aria-hidden>
        {meta.glyph}
      </span>
      {meta.name}
      {showPoints && <span className="font-mono text-[0.8em] opacity-70">+{meta.points}</span>}
    </span>
  );
}

/** Small square used in progress rows and result grids. */
export function OutcomeChip({
  result,
  tier,
  size = 'md',
  title,
}: {
  result: OutcomeResult | null;
  tier: TierId | null;
  size?: 'sm' | 'md' | 'lg';
  title?: string;
}) {
  const dims = size === 'sm' ? 'size-6 text-[11px]' : size === 'lg' ? 'size-12 text-xl' : 'size-9 text-sm';
  if (!result) {
    return (
      <span
        className={clsx(dims, 'inline-flex items-center justify-center rounded-lg border-2 border-dashed border-ink/25')}
        title={title}
      />
    );
  }
  if (result === 'valid' && tier) {
    return (
      <span
        className={clsx(
          dims,
          'inline-flex items-center justify-center rounded-lg border-2 border-line font-bold text-[#17150f]',
          tierBg[tier],
        )}
        title={title ?? TIERS[tier].name}
      >
        {TIERS[tier].glyph}
      </span>
    );
  }
  const meta = result === 'timeout' ? MISS_META.timeout : MISS_META.miss;
  return (
    <span
      className={clsx(dims, 'inline-flex items-center justify-center rounded-lg border-2 border-line bg-ink font-bold text-paper')}
      title={title ?? meta.name}
    >
      {meta.glyph}
    </span>
  );
}
