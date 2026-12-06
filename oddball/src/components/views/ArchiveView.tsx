'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { clsx } from 'clsx';
import { ArrowRight, CalendarDays, CircleDashed, Hourglass } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDayDate } from '@/lib/game/daily';
import { gameKey } from '@/lib/game/session';
import { useStore } from '@/lib/store';
import { useHydrated, useToday } from '@/lib/hooks';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Controls';
import { OutcomeChip } from '@/components/TierBadge';
import { PageHeader, PageLoading, PageShell } from '@/components/layout/Page';

const PAGE = 24;
type Filter = 'all' | 'unplayed' | 'played';

export function ArchiveView() {
  const hydrated = useHydrated();
  const today = useToday();
  const history = useStore((s) => s.history);
  const active = useStore((s) => s.active);
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(PAGE);

  const byDay = useMemo(() => {
    const map = new Map<number, (typeof history)[number]>();
    for (const r of history) {
      if ((r.mode === 'daily' || r.mode === 'archive') && r.day !== null && !map.has(r.day)) map.set(r.day, r);
    }
    return map;
  }, [history]);

  if (!hydrated || today === null) return <PageLoading label="Loading the archive…" />;

  const days = Array.from({ length: Math.max(0, today - 1) }, (_, i) => today - 1 - i);
  const filtered = days.filter((d) =>
    filter === 'all' ? true : filter === 'played' ? byDay.has(d) : !byDay.has(d),
  );
  const shown = filtered.slice(0, limit);
  const playedCount = days.filter((d) => byDay.has(d)).length;

  return (
    <PageShell>
      <PageHeader
        eyebrow="Archive"
        title="Every past daily set"
        lede={`${playedCount} of ${days.length} played. Archive games count towards your stats and collection, but not your streak.`}
        actions={
          <LinkButton href="/daily" icon={<CalendarDays className="size-4" />}>
            Today&apos;s set #{today}
          </LinkButton>
        }
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Filter>
          label="Filter sets"
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setLimit(PAGE);
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unplayed', label: 'Unplayed' },
            { value: 'played', label: 'Played' },
          ]}
        />
        <p className="text-sm text-muted">
          Showing {shown.length} of {filtered.length}
        </p>
      </div>

      {filtered.length === 0 ? (
        <Card className="mt-6 p-8 text-center" shadow="sm">
          <p className="font-display text-xl font-bold">
            {days.length === 0 ? 'No past sets yet.' : filter === 'played' ? 'Nothing played yet.' : 'All caught up!'}
          </p>
          <p className="mt-1 text-muted">
            {filter === 'played' ? 'Finished sets will show up here.' : 'Every past set has been played.'}
          </p>
        </Card>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((day, i) => {
            const rec = byDay.get(day);
            const inProgress = !rec && !!active[gameKey('archive', day)];
            return (
              <motion.li
                key={day}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 12) * 0.025 }}
              >
                <Link
                  href={`/archive/${day}`}
                  className={clsx(
                    'group flex h-full flex-col gap-3 rounded-2xl border-2 border-line p-4 press',
                    rec ? 'bg-card shadow-hard-sm' : 'bg-paper-2 shadow-hard-sm',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-2xl font-extrabold">#{day}</p>
                      <p className="text-sm text-muted">{formatDayDate(day)}</p>
                    </div>
                    {rec ? (
                      <span className="rounded-full bg-ink px-2.5 py-1 font-mono text-xs font-bold text-paper">
                        {rec.score}/{rec.max}
                      </span>
                    ) : inProgress ? (
                      <span className="inline-flex items-center gap-1 rounded-full border-2 border-line bg-coral px-2.5 py-0.5 text-xs font-bold text-[#17150f]">
                        <Hourglass className="size-3" /> In progress
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                        <CircleDashed className="size-3.5" /> Unplayed
                      </span>
                    )}
                  </div>
                  <div className="mt-auto flex items-center justify-between">
                    {rec ? (
                      <span className="flex gap-1">
                        {rec.outcomes.map((o, j) => (
                          <OutcomeChip key={j} result={o.result} tier={o.tier} size="sm" />
                        ))}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold">{inProgress ? 'Resume' : 'Play this set'}</span>
                    )}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </ul>
      )}

      {filtered.length > shown.length && (
        <div className="mt-8 flex justify-center">
          <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)}>
            Show older sets
          </Button>
        </div>
      )}
    </PageShell>
  );
}
