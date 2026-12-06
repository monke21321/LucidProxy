'use client';

import { motion } from 'framer-motion';
import { clsx } from 'clsx';
import { Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { QUESTIONS, questionsInCategory } from '@/data/questions';
import { CATEGORIES } from '@/lib/game/tiers';
import { CATEGORY_IDS, type CategoryId } from '@/lib/game/types';
import { randomQuestionIds } from '@/lib/game/daily';
import { useStore, type GameRecord, type Settings } from '@/lib/store';
import { useHydrated } from '@/lib/hooks';
import { feedback } from '@/lib/feedback';
import { GameRunner } from '@/components/game/GameRunner';
import { ResultsView } from '@/components/game/ResultsView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Controls';
import { PageHeader, PageLoading, PageShell } from '@/components/layout/Page';

export function CategoryPicker({
  value,
  onChange,
  label = 'Category',
}: {
  value: CategoryId | 'mixed';
  onChange: (v: CategoryId | 'mixed') => void;
  label?: string;
}) {
  const options: (CategoryId | 'mixed')[] = ['mixed', ...CATEGORY_IDS];
  return (
    <fieldset>
      <legend className="mb-3 font-display text-lg font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map((id) => {
          const active = value === id;
          const count = id === 'mixed' ? QUESTIONS.length : questionsInCategory(id).length;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(id)}
              className={clsx(
                'rounded-xl border-2 border-line px-3.5 py-2 text-sm font-semibold transition-colors',
                active ? 'bg-ink text-paper shadow-none' : 'bg-card shadow-hard-sm hover:bg-paper-2',
              )}
            >
              {id === 'mixed' ? 'Everything' : CATEGORIES[id].name}
              <span className={clsx('ml-1.5 font-mono text-xs', active ? 'text-paper/70' : 'text-muted')}>{count}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function FreePlayView() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const active = useStore((s) => s.active.free);
  const history = useStore((s) => s.history);
  const startGame = useStore((s) => s.startGame);
  const abandon = useStore((s) => s.abandonGame);
  const [finished, setFinished] = useState<GameRecord | null>(null);

  if (!hydrated) return <PageLoading />;

  const pool = questionsInCategory(settings.freeCategory).map((q) => q.id);
  const length = Math.min(settings.freeLength, pool.length);

  function start(s: Settings = settings) {
    const recent = history
      .filter((r) => r.mode === 'free')
      .slice(0, 3)
      .flatMap((r) => r.outcomes.map((o) => o.questionId));
    const ids = randomQuestionIds(
      questionsInCategory(s.freeCategory).map((q) => q.id),
      s.freeLength,
      recent,
    );
    feedback('tap');
    setFinished(null);
    startGame({
      mode: 'free',
      day: null,
      category: s.freeCategory,
      questionIds: ids,
      timer: s.freeTimer,
      strikes: s.freeStrikes,
      hard: false,
    });
  }

  if (active) {
    return (
      <GameRunner
        gameKey="free"
        title={`Free play · ${active.category === 'mixed' ? 'Everything' : CATEGORIES[active.category].name}`}
        onComplete={(rec) => {
          setFinished(rec);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onQuit={() => abandon('free')}
      />
    );
  }

  if (finished) {
    return (
      <ResultsView
        record={finished}
        title={`Free play · ${finished.category === 'mixed' ? 'Everything' : CATEGORIES[finished.category].name}`}
        shareLabel={`Oddball free play (${finished.outcomes.length} prompts)`}
      >
        <div className="flex flex-wrap gap-3">
          <Button icon={<RotateCcw className="size-4" />} onClick={() => start()}>
            Play again
          </Button>
          <Button variant="secondary" icon={<SlidersHorizontal className="size-4" />} onClick={() => setFinished(null)}>
            Change settings
          </Button>
        </div>
      </ResultsView>
    );
  }

  return (
    <PageShell className="max-w-4xl">
      <PageHeader
        eyebrow="Free play"
        title="Play as much as you like"
        lede="Pick a category and set your own rules. Free play feeds your stats and collection, not your daily streak."
      />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="mt-8 space-y-8 p-6 sm:p-8">
          <CategoryPicker value={settings.freeCategory} onChange={(v) => update({ freeCategory: v })} />

          <div className="grid gap-6 sm:grid-cols-3">
            <div>
              <p id="len-label" className="mb-2 font-display text-lg font-bold">
                Prompts
              </p>
              <Segmented
                label="Number of prompts"
                value={settings.freeLength}
                onChange={(v) => update({ freeLength: v })}
                options={[5, 10, 15].map((n) => ({ value: n as 5 | 10 | 15, label: String(n) }))}
              />
            </div>
            <div>
              <p className="mb-2 font-display text-lg font-bold">Clock</p>
              <Segmented
                label="Seconds per prompt"
                value={settings.freeTimer}
                onChange={(v) => update({ freeTimer: v })}
                options={[
                  { value: 0 as const, label: 'Off' },
                  { value: 20 as const, label: '20s' },
                  { value: 30 as const, label: '30s' },
                  { value: 45 as const, label: '45s' },
                ]}
              />
            </div>
            <div>
              <p className="mb-2 font-display text-lg font-bold">Guesses</p>
              <Segmented
                label="Guesses per prompt"
                value={settings.freeStrikes}
                onChange={(v) => update({ freeStrikes: v })}
                options={[
                  { value: 1 as const, label: '1' },
                  { value: 3 as const, label: '3' },
                  { value: 99 as const, label: '∞' },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-hairline pt-6">
            <p className="text-sm text-muted">
              {length < settings.freeLength
                ? `Only ${pool.length} prompts in this category, so you'll get all of them.`
                : `${length} random prompts${settings.freeTimer ? `, ${settings.freeTimer}s each` : ', no clock'}.`}
            </p>
            <Button size="lg" icon={<Play className="size-5" />} onClick={() => start()}>
              Start
            </Button>
          </div>
        </Card>
      </motion.div>
    </PageShell>
  );
}
