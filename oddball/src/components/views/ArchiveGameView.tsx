'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarClock, Play } from 'lucide-react';
import { useEffect } from 'react';
import { DAILY_LENGTH, dailyQuestionIds, formatDayDate } from '@/lib/game/daily';
import { gameKey } from '@/lib/game/session';
import { useStore } from '@/lib/store';
import { archiveRecord } from '@/lib/store/selectors';
import { useHydrated, useToday } from '@/lib/hooks';
import { feedback } from '@/lib/feedback';
import { GameRunner } from '@/components/game/GameRunner';
import { ResultsView } from '@/components/game/ResultsView';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { PageLoading } from '@/components/layout/Page';
import { DAILY_RULES } from './DailyView';

export function ArchiveGameView({ day }: { day: number }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const today = useToday();
  const history = useStore((s) => s.history);
  const active = useStore((s) => s.active[gameKey('archive', day)]);
  const startGame = useStore((s) => s.startGame);

  useEffect(() => {
    if (today !== null && day === today) router.replace('/daily');
  }, [day, today, router]);

  if (!hydrated || today === null || day === today) return <PageLoading />;

  if (day > today) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-16 text-center sm:px-6">
        <CalendarClock className="mx-auto size-10 text-coral" aria-hidden />
        <h1 className="mt-4 font-display text-4xl font-extrabold">Not out yet</h1>
        <p className="mt-2 text-ink-soft">
          Set #{day} unlocks on {formatDayDate(day, { weekday: 'long' })}. No peeking!
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <LinkButton href="/daily">Today&apos;s set</LinkButton>
          <LinkButton href="/archive" variant="secondary">
            Archive
          </LinkButton>
        </div>
      </div>
    );
  }

  const record = archiveRecord(history, day);
  if (record) {
    return (
      <ResultsView
        record={record}
        title={`Set #${day} · ${formatDayDate(day)}${record.mode === 'daily' ? ' · played on the day' : ' · archive'}`}
        shareLabel={`Oddball #${day}${record.mode === 'archive' ? ' (archive)' : ''}`}
      >
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/archive" variant="secondary" icon={<ArrowLeft className="size-4" />}>
            Back to archive
          </LinkButton>
          {day > 1 && (
            <LinkButton href={`/archive/${day - 1}`} variant="ink">
              Play set #{day - 1}
            </LinkButton>
          )}
        </div>
      </ResultsView>
    );
  }

  if (active) {
    return (
      <GameRunner
        gameKey={active.key}
        title={`Archive set #${day} · ${formatDayDate(day)}`}
        onComplete={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-10 pb-10 sm:px-6 sm:pt-14">
      <Card className="p-6 sm:p-10">
        <Eyebrow>Archive · {formatDayDate(day, { weekday: 'long' })}</Eyebrow>
        <h1 className="mt-2 font-display text-5xl font-extrabold">Set #{day}</h1>
        <p className="mt-3 text-lg text-ink-soft">
          {DAILY_LENGTH} prompts, {DAILY_RULES.normal.timer} seconds each, {DAILY_RULES.normal.strikes} guesses per
          prompt. Counts towards stats and your collection — not your streak.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button
            size="lg"
            icon={<Play className="size-5" />}
            onClick={() => {
              feedback('tap');
              startGame({
                mode: 'archive',
                day,
                category: 'mixed',
                questionIds: dailyQuestionIds(day),
                timer: DAILY_RULES.normal.timer,
                strikes: DAILY_RULES.normal.strikes,
                hard: false,
              });
            }}
          >
            Start set #{day}
          </Button>
          <LinkButton href="/archive" variant="secondary" size="lg">
            Back
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
