import { clsx } from 'clsx';
import { Keyboard, ListChecks, Sparkles } from 'lucide-react';
import { TIER_ORDER, TIERS } from '@/lib/game/tiers';
import { tierBg, tierSoftBg } from '@/components/TierBadge';

/** Four tier cards: glyph, name, points and what the tier means. */
export function TierStrip({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <ul className={clsx('grid gap-3', compact ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4', className)}>
      {TIER_ORDER.map((id) => {
        const t = TIERS[id];
        return (
          <li key={id} className={clsx('rounded-xl border-2 border-line p-3.5', tierSoftBg[id])}>
            <div className="flex items-center justify-between">
              <span
                className={clsx(
                  'inline-flex size-8 items-center justify-center rounded-lg border-2 border-line text-sm font-bold text-[#17150f]',
                  tierBg[id],
                )}
                aria-hidden
              >
                {t.glyph}
              </span>
              <span className="font-mono text-sm font-bold">+{t.points}</span>
            </div>
            <p className="mt-2 font-display text-lg leading-tight font-extrabold">{t.name}</p>
            {!compact && <p className="mt-0.5 text-sm text-ink-soft">{t.blurb}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export const QUICK_RULES = [
  {
    icon: Keyboard,
    title: 'Type anything that fits',
    body: 'Every prompt has a whole board of correct answers. Spelling slips are forgiven; wrong answers cost a guess.',
  },
  {
    icon: Sparkles,
    title: 'Rarer answers score more',
    body: 'Obvious picks earn 25. Dig deeper for Offbeat, Obscure — or an Oddball worth 100.',
  },
  {
    icon: ListChecks,
    title: 'See the whole board',
    body: 'After each prompt the full answer board is revealed, so you learn what you could have said.',
  },
] as const;

export function QuickRules({ className }: { className?: string }) {
  return (
    <ol className={clsx('space-y-4', className)}>
      {QUICK_RULES.map((r, i) => {
        const Icon = r.icon;
        return (
          <li key={r.title} className="flex gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-coral text-[#17150f]">
              <Icon className="size-4.5" aria-hidden />
              <span className="sr-only">Step {i + 1}</span>
            </span>
            <div>
              <p className="font-display font-bold">{r.title}</p>
              <p className="text-sm text-ink-soft">{r.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
