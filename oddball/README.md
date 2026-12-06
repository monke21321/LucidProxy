# Oddball

Open-ended trivia where the obvious answer scores least. Each prompt ("Name a country in Africa") has a board of
correct answers sorted into four tiers by how rarely people think of them:

| Tier    | Glyph | Points |
| ------- | ----- | ------ |
| Obvious | ●     | 25     |
| Offbeat | ◆     | 50     |
| Obscure | ▲     | 75     |
| Oddball | ★     | 100    |

84 prompts and about 5,000 answers across ten categories ship in `src/data/questions/`.

## Modes

- **Daily set**: 6 prompts, the same for everyone on a given local date (set #1 = 1 Oct 2026). 30 s and 3 guesses
  per prompt, or hard mode with 20 s and 1 guess. You get a streak and an emoji grid to share. The clock keeps
  running if you leave.
- **Free play**: choose the category, length (5/10/15), clock (off/20/30/45 s) and guesses (1/3/unlimited). You can
  pause at any time.
- **Party**: 2–6 players pass one device around and give secret answers to the same prompt. If two or more players
  give the same answer, each of them gets half points.
- **Archive**: every past daily set can be played. These scores appear in stats but don't count towards your streak.
- **Collection**: keeps every correct answer you have found. You can search it, filter it, reveal unfound answers
  (with a spoiler confirm) and practise any prompt.
- **Stats**: shows streaks, your average and best game, a breakdown of answers by tier, your last 14 daily sets
  (each chart can switch to a table) and your recent games.
- **Settings**: theme, motion, sound and volume, vibration, game defaults, backup download and restore, and erase.

## Answer matching

Before comparing, the game ignores case, accents, punctuation and leading articles. It also accepts aliases
(Holland → Netherlands), simple plurals and redundant words ("cheddar cheese" → Cheddar). Typos are forgiven by
edit distance: one for 5–7 letters, two for 8 or more. Answers that could mean more than one entry ask you to be
more specific and don't cost a guess. Some common wrong answers trigger explanatory hints, and those do cost a
guess. See `src/lib/game/match.ts`.

## Running it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Checks:

```bash
npm run typecheck
npm run lint
npm test           # engine, matching, bank integrity, daily rotation, scoring
```

`qa/smoke.cjs` is a Playwright click-through. It plays every mode on desktop, checks every page on a phone
viewport, and fails on any console error or on horizontal overflow. Run it against a production server, with
`BANK` pointing to a JSON dump of the question bank (see the header comment in the script).

## Artifact build

`npm run build:artifact` builds the same game as a static single-page bundle in `artifact/dist/`. It's published
as a Claude artifact. The build reuses every view. Two stand-ins in `artifact/shims/` replace `next/link` and
`next/navigation`: pages are addressed as `#daily`, `#archive-12`, `#prefs` and so on, because the artifact viewer
passes only a plain `#name` to the page. In that build, `IS_ARTIFACT` in `src/lib/platform.ts` turns off Web Share
and saves backups through the viewer's downloads capability. Copy and paste backups work everywhere.

## Stack

Next.js (App Router), React, TypeScript, Tailwind CSS v4, Framer Motion, Zustand (persisted to `localStorage`),
Zod (validates backups) and lucide-react. Fonts are self-hosted through Fontsource. Sounds are synthesised with
WebAudio, so the app ships no audio files.

There are no accounts and no server state. Progress lives in the browser and can be moved between devices with
the backup file in Settings. If storage is blocked, as in some private modes, the app keeps running in memory and
warns you that progress won't be saved.

## Layout

```
src/app/                 routes (/, /daily, /play, /party, /archive, /archive/[day], /collection, /stats,
                         /settings, /how-to-play, 404)
src/components/views/    one view per page
src/components/game/     game runner, results, answer board, timer, bursts
src/components/charts/   stat tiles, bar and column charts with tooltips and table views
src/components/ui/       button, card, modal, toast, segmented control, switch
src/lib/game/            engine: matching, daily rotation, scoring, sessions, party rules
src/lib/store/           persisted store, selectors, backup schema, safe storage
src/data/questions/      the question bank
```
