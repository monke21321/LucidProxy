'use client';

import { motion } from 'framer-motion';
import { Archive, Clock, Flame, Play, Shuffle, Timer, Zap } from 'lucide-react';
import { useEffect } from 'react';
import { DAILY_LENGTH, dailyQuestionIds, formatCountdown, formatDayDate, msUntilNextDay } from '@/lib/game/daily';
import { gameKey } from '@/lib/game/session';
import { useStore } from '@/lib/store';
import { dailyRecord, dailyStreaks } from '@/lib/store/selectors';
import { useHydrated, useNow, useToday } from '@/lib/hooks';
import { feedback } from '@/lib/feedback';
import { GameRunner } from '@/components/game/GameRunner';
import { ResultsView } from '@/components/game/ResultsView';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Controls';
import { PageLoading } from '@/components/layout/Page';

export const DAILY_RULES = {
  normal: { timer: 30, strikes: 3 },
  hard: { timer: 20, strikes: 1 },
};

export function Countdown({ className }: { className?: string }) {
  const now = useNow(1000);
  return (
    <span className={className} suppressHydrationWarning>
      {now === null ? '--:--:--' : formatCountdown(msUntilNextDay(new Date(now)))}
    </span>
  );
}

export function DailyView() {
  const hydrated = useHydrated();
  const today = useToday();
  const history = useStore((s) => s.history);
  const active = useStore((s) => (today ? s.active[gameKey('daily', today)] : undefined));
  const hard = useStore((s) => s.settings.hardMode);
  const updateSettings = useStore((s) => s.updateSettings);
  const startGame = useStore((s) => s.startGame);
  const prune = useStore((s) => s.pruneStaleDaily);

  useEffect(() => {
    if (hydrated && today) prune(today);
  }, [hydrated, today, prune]);

  if (!hydrated || today === null) return <PageLoading />;

  const label = `Oddball #${today}`;
  const record = dailyRecord(history, today);
  const streaks = dailyStreaks(history, today);

  if (record) {
    return (
      <ResultsView record={record} title={`Daily set #${today} · ${formatDayDate(today)}`} shareLabel={label}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div>
              <Eyebrow>Next set in</Eyebrow>
              <p className="font-mono text-2xl font-bold tabular">
                <Countdown />
              </p>
            </div>
            <div>
              <Eyebrow>Streak</Eyebrow>
              <p className="flex items-center gap-1 font-display text-2xl font-extrabold">
                <Flame className="size-5 text-coral" aria-hidden /> {streaks.current}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/archive" variant="secondary" icon={<Archive className="size-4" />}>
              Play the archive
            </LinkButton>
            <LinkButton href="/play" variant="ink" icon={<Shuffle className="size-4" />}>
              Free play
            </LinkButton>
          </div>
        </div>
      </ResultsView>
    );
  }

  if (active) {
    return (
      <GameRunner
        gameKey={active.key}
        title={`Daily set #${today}${active.hard ? ' · hard mode' : ''}`}
        onComplete={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      />
    );
  }

  const rules = hard ? DAILY_RULES.hard : DAILY_RULES.normal;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-8 pb-10 sm:px-6 sm:pt-14">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="p-6 sm:p-10">
          <Eyebrow>{formatDayDate(today, { weekday: 'long' })}</Eyebrow>
          <h1 className="mt-2 font-display text-5xl leading-none font-extrabold sm:text-6xl">
            Daily set <span className="text-coral-ink">#{today}</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">
            Six prompts, the same for everyone today. Name something that fits — the less obvious your answer, the
            more it scores.
          </p>

          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            <li className="rounded-xl border-2 border-line bg-paper-2 p-4">
              <Zap className="size-5 text-coral" aria-hidden />
              <p className="mt-2 font-display text-2xl font-extrabold">{DAILY_LENGTH} prompts</p>
              <p className="text-sm text-muted">Up to {DAILY_LENGTH * 100} points</p>
            </li>
            <li className="rounded-xl border-2 border-line bg-paper-2 p-4">
              <Timer className="size-5 text-coral" aria-hidden />
              <p className="mt-2 font-display text-2xl font-extrabold">{rules.timer} seconds</p>
              <p className="text-sm text-muted">per prompt — the clock keeps running if you leave</p>
            </li>
            <li className="rounded-xl border-2 border-line bg-paper-2 p-4">
              <Clock className="size-5 text-coral" aria-hidden />
              <p className="mt-2 font-display text-2xl font-extrabold">
                {rules.strikes} {rules.strikes === 1 ? 'guess' : 'guesses'}
              </p>
              <p className="text-sm text-muted">wrong answers cost a guess</p>
            </li>
          </ul>

          <div className="mt-6 rounded-xl border-2 border-dashed border-ink/25 p-4">
            <Switch
              checked={hard}
              onChange={(v) => updateSettings({ hardMode: v })}
              label="Hard mode"
              description="20 seconds and a single guess per prompt. Shown on your shared results."
            />
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button
              size="lg"
              icon={<Play className="size-5" />}
              onClick={() => {
                feedback('tap');
                startGame({
                  mode: 'daily',
                  day: today,
                  category: 'mixed',
                  questionIds: dailyQuestionIds(today),
                  timer: rules.timer,
                  strikes: rules.strikes,
                  hard,
                });
              }}
            >
              Start set #{today}
            </Button>
            {streaks.current > 0 && (
              <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft">
                <Flame className="size-4 text-coral" aria-hidden /> {streaks.current}-day streak — keep it going
              </p>
            )}
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
