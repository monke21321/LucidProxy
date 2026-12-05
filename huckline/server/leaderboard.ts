import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { MAX_SCORE, type Board, type LeaderEntry, type PlayerPublic, type RunSubmit } from '../shared/protocol';

interface Data {
  all: LeaderEntry[];
  trick: LeaderEntry[];
  daily: { day: string; entries: LeaderEntry[] };
}

const KEEP = 50;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export class Leaderboards {
  private data: Data = { all: [], trick: [], daily: { day: today(), entries: [] } };
  private saving: Promise<void> = Promise.resolve();

  constructor(private file: string) {}

  async load() {
    try {
      const d = JSON.parse(await readFile(this.file, 'utf8')) as Partial<Data>;
      this.data = { all: d.all ?? [], trick: d.trick ?? [], daily: d.daily ?? { day: today(), entries: [] } };
    } catch {
      /* first run */
    }
  }

  private roll() {
    if (this.data.daily.day !== today()) this.data.daily = { day: today(), entries: [] };
  }

  get(board: Board): LeaderEntry[] {
    this.roll();
    if (board === 'daily') return this.data.daily.entries;
    if (board === 'trick') return this.data.trick;
    return this.data.all;
  }

  private insert(list: LeaderEntry[], e: LeaderEntry): { list: LeaderEntry[]; rank: number } {
    const existing = list.findIndex((x) => x.profileId === e.profileId);
    if (existing >= 0) {
      if (list[existing].score >= e.score) return { list, rank: existing + 1 };
      list.splice(existing, 1);
    }
    list.push(e);
    list.sort((a, b) => b.score - a.score);
    const trimmed = list.slice(0, KEEP);
    const rank = trimmed.findIndex((x) => x.profileId === e.profileId);
    return { list: trimmed, rank: rank >= 0 ? rank + 1 : 0 };
  }

  async submit(p: PlayerPublic, r: RunSubmit): Promise<{ daily: number; all: number; trick: number }> {
    this.roll();
    const score = Math.round(Math.max(0, Math.min(MAX_SCORE, Number(r.score) || 0)));
    const trickScore = Math.round(Math.max(0, Math.min(MAX_SCORE, Number(r.bestTrickScore) || 0)));
    const bestTrick = String(r.bestTrick ?? '').slice(0, 60);
    const base = { profileId: p.profileId, name: p.name, color: p.tagColor, bestTrick, date: Date.now() };
    const all = this.insert(this.data.all, { ...base, score });
    this.data.all = all.list;
    const daily = this.insert(this.data.daily.entries, { ...base, score });
    this.data.daily.entries = daily.list;
    const trick = trickScore > 0 ? this.insert(this.data.trick, { ...base, score: trickScore }) : { list: this.data.trick, rank: 0 };
    this.data.trick = trick.list;
    this.save();
    return { daily: daily.rank, all: all.rank, trick: trick.rank };
  }

  private save() {
    const snapshot = JSON.stringify(this.data);
    this.saving = this.saving.then(async () => {
      try {
        await mkdir(dirname(this.file), { recursive: true });
        const tmp = this.file + '.tmp';
        await writeFile(tmp, snapshot);
        await rename(tmp, this.file);
      } catch (e) {
        console.error('leaderboard save failed', e);
      }
    });
  }
}
