'use client';

import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import { ChevronDown, Eye, EyeOff, Play, Search, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { QUESTIONS } from '@/data/questions';
import { normalizeKey } from '@/lib/game/match';
import { CATEGORIES, TIER_ORDER, TIERS } from '@/lib/game/tiers';
import { CATEGORY_IDS, type CategoryId, type Question } from '@/lib/game/types';
import { useStore } from '@/lib/store';
import { collectionProgress } from '@/lib/store/selectors';
import { useHydrated } from '@/lib/hooks';
import { feedback } from '@/lib/feedback';
import { AnswerBoard, TierCounts } from '@/components/game/AnswerBoard';
import { tierBg, tierSoftBg, tierText } from '@/components/TierBadge';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Controls';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, PageLoading, PageShell } from '@/components/layout/Page';

type Sort = 'category' | 'most' | 'least' | 'az';

const SORTS: { value: Sort; label: string }[] = [
  { value: 'category', label: 'Category' },
  { value: 'most', label: 'Most found' },
  { value: 'least', label: 'Least found' },
  { value: 'az', label: 'A–Z' },
];

function Meter({ value, total, className, tone }: { value: number; total: number; className?: string; tone?: string }) {
  const pct = total ? (value / total) * 100 : 0;
  return (
    <span className={clsx('relative block h-2.5 overflow-hidden rounded-full border-2 border-line bg-paper-2', className)} aria-hidden>
      <motion.span
        className={clsx('absolute inset-y-0 left-0 rounded-r-[4px]', tone ?? 'bg-ink')}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 22 }}
      />
    </span>
  );
}

export function CollectionView() {
  const hydrated = useHydrated();
  const collection = useStore((s) => s.collection);
  const activeFree = useStore((s) => s.active.free);
  const settings = useStore((s) => s.settings);
  const startGame = useStore((s) => s.startGame);
  const router = useRouter();

  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('category');
  const [reveal, setReveal] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [practise, setPractise] = useState<Question | null>(null);
  const deferredQuery = useDeferredValue(query);

  const progress = useMemo(() => collectionProgress(collection), [collection]);

  const list = useMemo(() => {
    const needle = normalizeKey(deferredQuery);
    const rows = QUESTIONS.filter((q) => category === 'all' || q.category === category)
      .map((q) => {
        const found = collection[q.id] ?? [];
        return { q, found, share: found.length / q.answers.length };
      })
      .filter(({ q, found }) => {
        if (!needle) return true;
        if (normalizeKey(q.prompt).includes(needle)) return true;
        if (normalizeKey(CATEGORIES[q.category].name).includes(needle)) return true;
        // Search your own finds — or every answer once spoilers are on.
        const pool = reveal ? q.answers.map((a) => a.canonical) : found;
        return pool.some((a) => normalizeKey(a).includes(needle));
      });
    if (sort === 'most') rows.sort((a, b) => b.share - a.share || b.found.length - a.found.length);
    else if (sort === 'least') rows.sort((a, b) => a.share - b.share || a.q.answers.length - b.q.answers.length);
    else if (sort === 'az') rows.sort((a, b) => a.q.prompt.localeCompare(b.q.prompt));
    return rows;
  }, [category, collection, deferredQuery, reveal, sort]);

  if (!hydrated) return <PageLoading label="Loading your collection…" />;

  function startPractise(q: Question) {
    feedback('tap');
    startGame({
      mode: 'free',
      day: null,
      category: q.category,
      questionIds: [q.id],
      timer: settings.freeTimer,
      strikes: settings.freeStrikes,
      hard: false,
    });
    router.push('/play');
  }

  const categoryCounts = Object.fromEntries(
    CATEGORY_IDS.map((c) => [c, QUESTIONS.filter((q) => q.category === c).length]),
  ) as Record<CategoryId, number>;

  return (
    <PageShell>
      <PageHeader
        eyebrow="Collection"
        title="Every answer you’ve found"
        lede="Correct answers from any mode are kept here. Fill in the boards one prompt at a time."
      />

      {/* Overall progress */}
      <section className="mt-8 grid gap-4 lg:grid-cols-[1.1fr_2fr]" aria-label="Collection progress">
        <div className="rounded-2xl border-2 border-line bg-ink p-5 text-paper shadow-hard sm:p-6">
          <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-paper/60 uppercase">Found</p>
          <p className="mt-2 font-display text-5xl leading-none font-extrabold tabular">
            {progress.found.toLocaleString()}
            <span className="text-2xl text-paper/50"> / {progress.total.toLocaleString()}</span>
          </p>
          <p className="mt-2 text-sm text-paper/70">
            {((progress.found / Math.max(1, progress.total)) * 100).toFixed(1)}% of all answers across {QUESTIONS.length}{' '}
            prompts
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIER_ORDER.map((t) => {
            const p = progress.byTier[t];
            return (
              <li key={t} className={clsx('rounded-2xl border-2 border-line p-4 shadow-hard-sm', tierSoftBg[t])}>
                <p className="flex items-center gap-1.5 font-display font-bold">
                  <span className={tierText[t]} aria-hidden>
                    {TIERS[t].glyph}
                  </span>
                  {TIERS[t].name}
                </p>
                <p className="mt-2 font-mono text-xl font-bold tabular">
                  {p.found}
                  <span className="text-sm font-medium text-muted">/{p.total}</span>
                </p>
                <Meter value={p.found} total={p.total} tone={tierBg[t]} className="mt-2" />
                <span className="sr-only">
                  {p.found} of {p.total} {TIERS[t].name} answers found
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Filters */}
      <section className="mt-8 space-y-4 rounded-2xl border-2 border-line bg-card p-4 sm:p-5" aria-label="Filter prompts">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <label htmlFor="collection-search" className="sr-only">
              Search prompts and answers
            </label>
            <input
              id="collection-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={60}
              placeholder={reveal ? 'Search prompts or any answer…' : 'Search prompts or your answers…'}
              className="h-11 w-full rounded-xl border-2 border-line bg-paper pr-10 pl-9 font-medium placeholder:text-muted focus:shadow-[0_0_0_4px_var(--coral)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-ink/5 hover:text-ink"
                aria-label="Clear search"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <span className="sr-only sm:not-sr-only">Sort</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="h-11 rounded-xl border-2 border-line bg-paper px-3 font-semibold focus:shadow-[0_0_0_4px_var(--coral)] focus:outline-none"
              aria-label="Sort prompts"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant={reveal ? 'ink' : 'secondary'}
            size="md"
            className="h-11"
            aria-pressed={reveal}
            icon={reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            onClick={() => (reveal ? setReveal(false) : setConfirmReveal(true))}
          >
            {reveal ? 'Hide unfound' : 'Show unfound'}
          </Button>
        </div>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <Segmented
            label="Category"
            size="sm"
            value={category}
            onChange={setCategory}
            options={[
              { value: 'all' as const, label: <>All <span className="font-mono opacity-60">{QUESTIONS.length}</span></> },
              ...CATEGORY_IDS.map((c) => ({
                value: c,
                label: (
                  <>
                    {CATEGORIES[c].short} <span className="font-mono opacity-60">{categoryCounts[c]}</span>
                  </>
                ),
              })),
            ]}
          />
        </div>
      </section>

      <p className="mt-6 text-sm text-muted" aria-live="polite">
        {list.length === QUESTIONS.length ? `All ${list.length} prompts` : `${list.length} of ${QUESTIONS.length} prompts`}
      </p>

      {list.length === 0 ? (
        <div className="mt-4 rounded-2xl border-2 border-dashed border-ink/25 p-10 text-center">
          <p className="font-display text-xl font-bold">No prompts match.</p>
          <p className="mt-1 text-muted">
            {reveal ? 'Try a different search or category.' : 'Search only covers answers you’ve found — turn on “Show unfound” to search everything.'}
          </p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {list.map(({ q, found }) => (
            <PromptCard key={q.id} question={q} found={found} reveal={reveal} onPractise={() => (activeFree ? setPractise(q) : startPractise(q))} />
          ))}
        </ul>
      )}

      <Modal
        open={confirmReveal}
        onClose={() => setConfirmReveal(false)}
        title="Show unfound answers?"
        description="Spoilers ahead: every answer on every board becomes visible, including ones you haven’t found yet."
        size="sm"
      >
        <div className="flex flex-wrap gap-3">
          <Button
            data-autofocus
            onClick={() => {
              setReveal(true);
              setConfirmReveal(false);
            }}
          >
            Show them
          </Button>
          <Button variant="secondary" onClick={() => setConfirmReveal(false)}>
            Keep hidden
          </Button>
        </div>
      </Modal>

      <Modal
        open={practise !== null}
        onClose={() => setPractise(null)}
        title="Replace your free play game?"
        description="You have a free play game in progress. Practising this prompt will end it without saving."
        size="sm"
      >
        <div className="flex flex-wrap gap-3">
          <Button
            variant="danger"
            data-autofocus
            onClick={() => {
              const q = practise;
              setPractise(null);
              if (q) startPractise(q);
            }}
          >
            Replace it
          </Button>
          <Button variant="secondary" onClick={() => router.push('/play')}>
            Resume that game
          </Button>
        </div>
      </Modal>
    </PageShell>
  );
}

function PromptCard({
  question,
  found,
  reveal,
  onPractise,
}: {
  question: Question;
  found: string[];
  reveal: boolean;
  onPractise: () => void;
}) {
  const [open, setOpen] = useState(false);
  const total = question.answers.length;
  const complete = found.length === total;
  const foundSet = new Set(found);
  const panelId = `prompt-${question.id}`;

  return (
    <li className="rounded-2xl border-2 border-line bg-card shadow-hard-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full rounded-2xl p-4 text-left hover:bg-ink/[0.03]"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              {CATEGORIES[question.category].name}
            </span>
            <span className="mt-0.5 block font-display text-lg leading-snug font-bold">{question.prompt}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {complete && (
              <span className="rounded-full border-2 border-line bg-coral px-2 py-0.5 font-mono text-[10px] font-bold text-[#17150f] uppercase">
                Complete
              </span>
            )}
            <ChevronDown className={clsx('size-5 transition-transform', open && 'rotate-180')} aria-hidden />
          </span>
        </span>
        <span className="mt-3 flex items-center gap-3">
          <Meter value={found.length} total={total} className="flex-1" tone="bg-coral" />
          <span className="font-mono text-sm font-bold tabular">
            {found.length}
            <span className="text-muted">/{total}</span>
          </span>
        </span>
        <span className="mt-2 block">
          <TierCounts question={question} />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t-2 border-line p-4">
              {reveal ? (
                <AnswerBoard question={question} found={found} />
              ) : (
                <div className="space-y-3">
                  {TIER_ORDER.map((t) => {
                    const inTier = question.answers.filter((a) => a.tier === t);
                    const got = inTier.filter((a) => foundSet.has(a.canonical));
                    const hidden = inTier.length - got.length;
                    return (
                      <div key={t}>
                        <p className="mb-1.5 flex items-center gap-1.5 font-display text-sm font-bold">
                          <span className={tierText[t]} aria-hidden>
                            {TIERS[t].glyph}
                          </span>
                          {TIERS[t].name}
                          <span className="font-mono text-xs font-medium text-muted">
                            {got.length}/{inTier.length}
                          </span>
                        </p>
                        <ul className="flex flex-wrap gap-1.5">
                          {got.map((a) => (
                            <li key={a.canonical} className={clsx('rounded-lg border-2 border-line px-2 py-0.5 text-sm font-semibold', tierSoftBg[t])}>
                              {a.canonical}
                            </li>
                          ))}
                          {hidden > 0 && (
                            <li className="rounded-lg border-2 border-dashed border-ink/25 px-2 py-0.5 text-sm text-muted">
                              {hidden} still hidden
                            </li>
                          )}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted">Practise runs this one prompt with your free play clock and guesses.</p>
                <Button size="sm" variant="ink" icon={<Play className="size-3.5" />} onClick={onPractise}>
                  Practise
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
