'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import { CalendarDays, ChevronDown, Flame, Gauge, Medal, Play, Trophy, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getQuestion } from '@/data/questions';
import { DAILY_LENGTH, formatDayDate } from '@/lib/game/daily';
import { CATEGORIES, MISS_META, TIER_ORDER, TIERS, rankTitle } from '@/lib/game/tiers';
import { useStore, type GameRecord } from '@/lib/store';
import { dailyStreaks, totals } from '@/lib/store/selectors';
import { useHydrated, useToday } from '@/lib/hooks';
import { ChartFrame, ColumnChart, DataTable, HBarChart, StatTile, type BarDatum } from '@/components/charts/Charts';
import { OutcomeChip, TierBadge } from '@/components/TierBadge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader, PageLoading, PageShell } from '@/components/layout/Page';

const DAILY_MAX = DAILY_LENGTH * 100;
const WINDOW = 14;

const MODE_LABEL: Record<GameRecord['mode'], string> = {
  daily: 'Daily',
  archive: 'Archive',
  free: 'Free play',
};

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function recordTitle(r: GameRecord) {
  if (r.mode === 'free') return `Free play · ${r.category === 'mixed' ? 'Mixed' : CATEGORIES[r.category].name}`;
  return `${MODE_LABEL[r.mode]} #${r.day}`;
}

export function StatsView() {
  const hydrated = useHydrated();
  const today = useToday();
  const history = useStore((s) => s.history);
  const partyHistory = useStore((s) => s.partyHistory);
  const router = useRouter();

  const t = useMemo(() => totals(history), [history]);

  if (!hydrated || today === null) return <PageLoading label="Loading your stats…" />;

  const streaks = dailyStreaks(history, today);

  if (history.length === 0 && partyHistory.length === 0) {
    return (
      <PageShell>
        <PageHeader eyebrow="Stats" title="Nothing to count yet" />
        <Card className="mt-8 max-w-xl p-6 sm:p-8">
          <p className="text-lg text-ink-soft">
            Your streaks, scores and tier breakdown show up here once you finish a game. Everything is stored on this
            device.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton href="/daily" icon={<Play className="size-4" />}>
              Play today&apos;s set
            </LinkButton>
            <LinkButton href="/play" variant="secondary">
              Free play
            </LinkButton>
          </div>
        </Card>
      </PageShell>
    );
  }

  // Tier breakdown ---------------------------------------------------
  const tierData: BarDatum[] = [
    ...TIER_ORDER.map((id) => ({
      id,
      text: TIERS[id].name,
      label: (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden style={{ color: `var(--tier-${id})` }}>
            {TIERS[id].glyph}
          </span>
          {TIERS[id].name}
        </span>
      ),
      value: t.tiers[id],
      color: `var(--tier-${id})`,
      detail: `+${TIERS[id].points} each`,
    })),
    {
      id: 'miss',
      text: 'Miss or timeout',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="text-muted">
            {MISS_META.miss.glyph}
          </span>
          Missed
        </span>
      ),
      value: t.tiers.miss,
      color: 'var(--muted)',
    },
  ];

  // Last 14 daily sets -----------------------------------------------
  const byDay = new Map<number, GameRecord>();
  for (const r of history) {
    if ((r.mode === 'daily' || r.mode === 'archive') && r.day !== null && !byDay.has(r.day)) byDay.set(r.day, r);
  }
  const firstDay = Math.max(1, today - WINDOW + 1);
  const days = Array.from({ length: today - firstDay + 1 }, (_, i) => firstDay + i);
  const columns = days.map((day) => {
    const r = byDay.get(day);
    const date = formatDayDate(day, { month: 'short', day: 'numeric' });
    return {
      id: String(day),
      label: `#${day}`,
      value: r ? r.score : null,
      tip: r
        ? `#${day} · ${date} — ${r.score}/${r.max}${r.hard ? ' (hard)' : ''}${r.mode === 'archive' ? ' · played later' : ''}`
        : `#${day} · ${date} — not played`,
      highlight: day === today,
    };
  });
  const playedInWindow = columns.filter((c) => c.value !== null);
  const windowAvg = playedInWindow.length
    ? Math.round(playedInWindow.reduce((s, c) => s + (c.value ?? 0), 0) / playedInWindow.length)
    : null;

  const recent = history.slice(0, 12);
  const wins = partyHistory.length;

  return (
    <PageShell>
      <PageHeader
        eyebrow="Stats"
        title="Your numbers"
        lede="Saved on this device. Daily streaks count consecutive sets — miss a whole day and the streak resets."
      />

      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatTile
          label="Streak"
          icon={<Flame className="size-3.5 text-coral" aria-hidden />}
          value={streaks.current}
          sub={streaks.playedToday ? 'Today’s set done' : streaks.current ? 'Play today to keep it' : 'Start one today'}
        />
        <StatTile
          label="Best streak"
          icon={<Medal className="size-3.5 text-coral" aria-hidden />}
          value={streaks.best}
          sub={`${t.dailies} daily ${t.dailies === 1 ? 'set' : 'sets'} played`}
        />
        <StatTile
          label="Games"
          icon={<CalendarDays className="size-3.5 text-coral" aria-hidden />}
          value={t.games}
          sub={`${t.prompts} prompts answered`}
        />
        <StatTile
          label="Average"
          icon={<Gauge className="size-3.5 text-coral" aria-hidden />}
          value={t.games ? pct(t.average) : '—'}
          sub="of the maximum score"
        />
        <StatTile
          className="col-span-2 lg:col-span-1"
          label="Best game"
          icon={<Trophy className="size-3.5 text-coral" aria-hidden />}
          value={t.best ? `${t.best.score}` : '—'}
          sub={t.best ? `${recordTitle(t.best)} · ${rankTitle(t.best.score, t.best.max).title}` : 'No games yet'}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <ChartFrame
          title="Answer tiers"
          subtitle={`Every prompt you’ve answered, by how rare your answer was (${t.prompts} total).`}
          chart={t.prompts ? <HBarChart data={tierData} /> : <p className="text-muted">No prompts answered yet.</p>}
          table={
            <DataTable
              caption="Answers by tier"
              columns={[{ label: 'Tier' }, { label: 'Points', align: 'right' }, { label: 'Answers', align: 'right' }, { label: 'Share', align: 'right' }]}
              rows={tierData.map((d) => [
                d.text,
                d.id === 'miss' ? '0' : `+${TIERS[d.id as keyof typeof TIERS].points}`,
                d.value,
                t.prompts ? pct(d.value / t.prompts) : '—',
              ])}
            />
          }
        />

        <ChartFrame
          title="Last 14 daily sets"
          subtitle={
            windowAvg === null
              ? 'Daily and archive scores, out of 600. None played in this window yet.'
              : `Score out of ${DAILY_MAX}. Average ${windowAvg} across ${playedInWindow.length} played. Select a column to open that set.`
          }
          chart={
            <ColumnChart
              data={columns}
              max={DAILY_MAX}
              color="var(--coral)"
              gridLines={[0.5, 1]}
              onSelect={(d) => router.push(Number(d.id) === today ? '/daily' : `/archive/${d.id}`)}
            />
          }
          table={
            <DataTable
              caption="Last 14 daily sets"
              columns={[{ label: 'Set' }, { label: 'Date' }, { label: 'Score', align: 'right' }]}
              rows={[...days].reverse().map((day) => {
                const r = byDay.get(day);
                return [
                  <Link key="l" href={day === today ? '/daily' : `/archive/${day}`} className="font-semibold underline-offset-2 hover:underline">
                    #{day}
                  </Link>,
                  formatDayDate(day, { month: 'short', day: 'numeric' }),
                  r ? `${r.score}/${r.max}${r.hard ? ' · hard' : ''}` : 'Not played',
                ];
              })}
            />
          }
        />
      </div>

      <section className="mt-10" aria-labelledby="recent-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="recent-heading" className="font-display text-2xl font-extrabold">
            Recent games
          </h2>
          {wins > 0 && (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <Users className="size-4" aria-hidden /> {wins} {wins === 1 ? 'party' : 'parties'} played on this device
            </p>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="mt-4 text-muted">No solo games yet — party results are listed on the Party page.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {recent.map((r) => (
              <RecentGame key={r.id} record={r} />
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  );
}

function RecentGame({ record }: { record: GameRecord }) {
  const [open, setOpen] = useState(false);
  const when = new Date(record.finishedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return (
    <li className="rounded-2xl border-2 border-line bg-card shadow-hard-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl p-4 text-left hover:bg-ink/[0.03]"
      >
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-bold">
            {recordTitle(record)}
            {record.hard && (
              <span className="ml-2 rounded-full border-2 border-line px-2 py-0.5 align-middle font-mono text-[10px] font-bold uppercase">
                Hard
              </span>
            )}
          </p>
          <p className="text-sm text-muted">
            {when} · {rankTitle(record.score, record.max).title}
          </p>
        </div>
        <div className="flex flex-wrap gap-1" aria-hidden>
          {record.outcomes.map((o, i) => (
            <OutcomeChip key={i} result={o.result} tier={o.tier} size="sm" />
          ))}
        </div>
        <p className="w-24 text-right font-mono text-lg font-bold tabular">
          {record.score}
          <span className="text-sm text-muted">/{record.max}</span>
        </p>
        <ChevronDown className={clsx('size-5 shrink-0 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <ol className="space-y-2 border-t-2 border-line p-4">
              {record.outcomes.map((o, i) => {
                const q = getQuestion(o.questionId);
                return (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-mono text-xs text-muted">{i + 1}.</span> {q?.prompt ?? 'Retired prompt'}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-semibold">
                        {o.answer ?? (o.result === 'timeout' ? MISS_META.timeout.name : MISS_META.miss.name)}
                      </span>
                      {o.tier ? <TierBadge tier={o.tier} size="sm" /> : <OutcomeChip result={o.result} tier={null} size="sm" />}
                    </span>
                  </li>
                );
              })}
            </ol>
            {record.day !== null && (
              <div className="px-4 pb-4">
                <Link href={`/archive/${record.day}`} className="text-sm font-semibold text-coral-ink hover:underline">
                  Open set #{record.day} →
                </Link>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
