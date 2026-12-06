import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, CalendarDays, Shuffle, Users } from 'lucide-react';
import { DAILY_LENGTH } from '@/lib/game/daily';
import { PARTY_STRIKES } from '@/lib/game/party';
import { MISS_META, TIER_ORDER, TIERS } from '@/lib/game/tiers';
import { PageHeader, PageShell } from '@/components/layout/Page';
import { QuickRules } from '@/components/RulesBits';
import { tierBg } from '@/components/TierBadge';
import { LinkButton } from '@/components/ui/Button';

export const metadata: Metadata = {
  title: 'How to play',
  description: 'Rules, scoring tiers, game modes and answer-matching tips for Oddball.',
};

const MODES = [
  {
    icon: CalendarDays,
    title: 'Daily set',
    href: '/daily',
    rules: [
      `${DAILY_LENGTH} prompts, the same for every player that day. A new set unlocks at local midnight.`,
      '30 seconds and 3 guesses per prompt. The clock keeps running if you leave the page.',
      'Hard mode: 20 seconds and a single guess. It’s marked on your shared result.',
      'Finish to extend your streak and get an emoji grid to share. One attempt per set.',
    ],
  },
  {
    icon: Shuffle,
    title: 'Free play',
    href: '/play',
    rules: [
      'Choose a category, 5, 10 or 15 prompts, a clock (or none) and 1, 3 or unlimited guesses.',
      'Pause whenever you like. Prompts from your last few games are skipped so sets stay fresh.',
    ],
  },
  {
    icon: Users,
    title: 'Party',
    href: '/party',
    rules: [
      '2–6 players share one device. Everyone answers the same prompt in turn, passing the device between answers.',
      `Each player gets ${PARTY_STRIKES} guesses per prompt. Answers stay hidden until everyone has locked in.`,
      'Clash rule: if two or more players give the same answer, each of them scores half.',
    ],
  },
  {
    icon: Archive,
    title: 'Archive',
    href: '/archive',
    rules: [
      'Every past daily set is playable with the same rules.',
      'Archive scores show in your stats but don’t count towards your streak.',
    ],
  },
] as const;

const MATCHING = [
  ['Spelling', 'Small typos are forgiven on longer answers — up to one slip for 5–7 letters, two for 8 or more.'],
  ['Alternatives', 'Common alternative names count: “Holland” is the Netherlands, “Swaziland” is Eswatini.'],
  ['Plurals & articles', '“The”, “a” and simple plurals are ignored, as are accents, capitals and punctuation.'],
  ['Too vague', 'If an answer could match several entries (a surname shared by two presidents), you’re asked to be specific — no guess lost.'],
  ['Repeats', 'Typing something you already tried on that prompt doesn’t cost a guess.'],
  ['Near misses', 'Some close-but-wrong answers get a hint explaining why they don’t count. They still cost a guess.'],
] as const;

export default function HowToPlayPage() {
  return (
    <PageShell className="max-w-4xl">
      <PageHeader
        eyebrow="How to play"
        title="Be right. Be rare."
        lede="Each prompt has a board of correct answers, ranked by how often people think of them. Name one that fits — the less obvious it is, the more you score."
      />

      <section className="mt-10 rounded-2xl border-2 border-line bg-card p-6 shadow-hard sm:p-8" aria-labelledby="basics">
        <h2 id="basics" className="font-display text-2xl font-extrabold">
          The basics
        </h2>
        <QuickRules className="mt-5" />
      </section>

      <section className="mt-10" aria-labelledby="scoring">
        <h2 id="scoring" className="font-display text-2xl font-extrabold">
          Scoring
        </h2>
        <p className="mt-1 text-ink-soft">
          You score for the first correct answer you give on each prompt. Wrong answers cost a guess; run out of
          guesses or time and the prompt scores nothing.
        </p>
        <div className="mt-5 overflow-x-auto rounded-2xl border-2 border-line bg-card shadow-hard-sm">
          <table className="w-full min-w-[480px] text-left">
            <caption className="sr-only">Points per tier</caption>
            <thead>
              <tr className="border-b-2 border-line bg-paper-2">
                <th scope="col" className="px-4 py-3 font-mono text-xs tracking-wider text-muted uppercase">
                  Tier
                </th>
                <th scope="col" className="px-4 py-3 font-mono text-xs tracking-wider text-muted uppercase">
                  Points
                </th>
                <th scope="col" className="px-4 py-3 font-mono text-xs tracking-wider text-muted uppercase">
                  Means
                </th>
                <th scope="col" className="px-4 py-3 font-mono text-xs tracking-wider text-muted uppercase">
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {TIER_ORDER.map((id) => (
                <tr key={id} className="border-b border-hairline">
                  <th scope="row" className="px-4 py-3">
                    <span className="flex items-center gap-2 font-display font-bold">
                      <span
                        className={`inline-flex size-7 items-center justify-center rounded-lg border-2 border-line text-xs text-[#17150f] ${tierBg[id]}`}
                        aria-hidden
                      >
                        {TIERS[id].glyph}
                      </span>
                      {TIERS[id].name}
                    </span>
                  </th>
                  <td className="px-4 py-3 font-mono font-bold">+{TIERS[id].points}</td>
                  <td className="px-4 py-3 text-sm text-ink-soft">{TIERS[id].blurb}</td>
                  <td className="px-4 py-3 text-lg" aria-label={`Shared as ${TIERS[id].emoji}`}>
                    {TIERS[id].emoji}
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-4 py-3">
                  <span className="flex items-center gap-2 font-display font-bold">
                    <span
                      className="inline-flex size-7 items-center justify-center rounded-lg border-2 border-line bg-ink text-xs text-paper"
                      aria-hidden
                    >
                      {MISS_META.miss.glyph}
                    </span>
                    Miss / out of time
                  </span>
                </th>
                <td className="px-4 py-3 font-mono font-bold">0</td>
                <td className="px-4 py-3 text-sm text-ink-soft">No correct answer before guesses or time ran out.</td>
                <td className="px-4 py-3 text-lg">{MISS_META.miss.emoji}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted">
          Tiers always pair a colour with a shape (● ◆ ▲ ★), so they read the same in any colour vision or in print.
        </p>
      </section>

      <section className="mt-10" aria-labelledby="modes">
        <h2 id="modes" className="font-display text-2xl font-extrabold">
          Modes
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {MODES.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.title} className="flex flex-col rounded-2xl border-2 border-line bg-card p-5 shadow-hard-sm">
                <h3 className="flex items-center gap-2 font-display text-lg font-extrabold">
                  <Icon className="size-5 text-coral" aria-hidden />
                  {m.title}
                </h3>
                <ul className="mt-3 flex-1 list-disc space-y-1.5 pl-5 text-sm text-ink-soft marker:text-coral">
                  {m.rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <Link href={m.href} className="mt-4 text-sm font-bold text-coral-ink hover:underline">
                  Play {m.title.toLowerCase()} →
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="matching">
        <h2 id="matching" className="font-display text-2xl font-extrabold">
          How answers are checked
        </h2>
        <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {MATCHING.map(([term, desc]) => (
            <div key={term} className="border-l-4 border-coral pl-4">
              <dt className="font-display font-bold">{term}</dt>
              <dd className="mt-0.5 text-sm text-ink-soft">{desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12 rounded-2xl border-2 border-line bg-ink p-6 text-paper shadow-hard sm:p-8">
        <h2 className="font-display text-2xl font-extrabold">Ready?</h2>
        <p className="mt-1 text-paper/75">Today’s set takes about three minutes.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <LinkButton href="/daily">Play today’s set</LinkButton>
          <LinkButton href="/play" variant="secondary">
            Free play
          </LinkButton>
        </div>
      </section>
    </PageShell>
  );
}
