// The rider profile, persisted in localStorage, with a tiny external store for React.
import { DEFAULT_LOADOUT, ITEMS, ITEM_BY_ID, TAG_COLORS, isUnlocked, type Item, type Loadout } from './catalog';
import {
  applyRunToDaily,
  dailyChallenges,
  dateKey,
  levelFromXp,
  seasonInfo,
  seasonTier,
  SEASON_REWARDS,
  xpForRun,
  type DailyChallenge,
  type RunFacts,
} from './progression';
import { defaultSettings, type Settings } from './settings';

export interface PersonalBests {
  bestRun: number;
  bestTrick: number;
  bestTrickName: string;
  bestCombo: number;
  longestAir: number;
  maxSpin: number;
  topSpeed: number;
  fastestFinish: number; // seconds, 0 = none
  totalRuns: number;
  totalTricks: number;
  totalCrashes: number;
  duelsWon: number;
  duelsPlayed: number;
}

export interface LocalScore {
  score: number;
  date: number;
  bestTrick: string;
  time: number;
}

export interface Friend {
  id: string;
  name: string;
  since: number;
}

export interface Profile {
  version: 1;
  id: string;
  name: string;
  tagColor: string;
  xp: number;
  loadout: Loadout;
  unlocked: string[];
  pbs: PersonalBests;
  topRuns: LocalScore[];
  daily: { day: string; progress: Record<string, number>; completed: string[] };
  season: { key: string; xp: number; claimed: number[] };
  friends: Friend[];
  settings: Settings;
  tutorialSeen: boolean;
}

const KEY = 'huckline.profile.v1';

function randomId(): string {
  const a = new Uint8Array(8);
  (globalThis.crypto ?? { getRandomValues: (x: Uint8Array) => x.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

const ADJ = ['Powder', 'Frosty', 'Sendy', 'Corky', 'Buttery', 'Gnarly', 'Steezy', 'Icy', 'Loose', 'Chill'];
const NOUN = ['Yeti', 'Marmot', 'Huck', 'Shredder', 'Lynx', 'Owl', 'Goat', 'Fox', 'Raven', 'Otter'];

export function randomName(): string {
  const r = (n: number) => Math.floor(Math.random() * n);
  return `${ADJ[r(ADJ.length)]}${NOUN[r(NOUN.length)]}${r(90) + 10}`;
}

export function newProfile(): Profile {
  return {
    version: 1,
    id: randomId(),
    name: randomName(),
    tagColor: TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)],
    xp: 0,
    loadout: { ...DEFAULT_LOADOUT },
    unlocked: [],
    pbs: {
      bestRun: 0,
      bestTrick: 0,
      bestTrickName: '',
      bestCombo: 0,
      longestAir: 0,
      maxSpin: 0,
      topSpeed: 0,
      fastestFinish: 0,
      totalRuns: 0,
      totalTricks: 0,
      totalCrashes: 0,
      duelsWon: 0,
      duelsPlayed: 0,
    },
    topRuns: [],
    daily: { day: dateKey(), progress: {}, completed: [] },
    season: { key: seasonInfo().key, xp: 0, claimed: [] },
    friends: [],
    settings: defaultSettings(),
    tutorialSeen: false,
  };
}

function load(): Profile {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const p = JSON.parse(raw) as Profile;
      const base = newProfile();
      // merge so new fields get defaults
      return {
        ...base,
        ...p,
        pbs: { ...base.pbs, ...p.pbs },
        loadout: { ...base.loadout, ...p.loadout },
        settings: { ...base.settings, ...p.settings },
        daily: p.daily ?? base.daily,
        season: p.season ?? base.season,
      };
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return newProfile();
}

export interface RunReward {
  xp: number;
  xpParts: [string, number][];
  levelBefore: number;
  levelAfter: number;
  newUnlocks: Item[];
  challengesDone: DailyChallenge[];
  seasonTierBefore: number;
  seasonTierAfter: number;
  newPbs: string[];
}

class ProfileStore {
  private p: Profile;
  private subs = new Set<() => void>();

  constructor() {
    this.p = load();
    // persist immediately so the rider id is stable across reloads
    this.commit(this.p);
    this.rollover();
  }

  get(): Profile {
    return this.p;
  }

  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };

  getSnapshot = () => this.p;

  private commit(next: Profile) {
    this.p = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage full or unavailable */
    }
    this.subs.forEach((f) => f());
  }

  update(fn: (p: Profile) => void) {
    const next = structuredClone(this.p);
    fn(next);
    this.commit(next);
  }

  /** New day → fresh challenges; new season → reset season pass. */
  rollover() {
    const today = dateKey();
    const season = seasonInfo().key;
    if (this.p.daily.day !== today || this.p.season.key !== season) {
      this.update((p) => {
        if (p.daily.day !== today) p.daily = { day: today, progress: {}, completed: [] };
        if (p.season.key !== season) p.season = { key: season, xp: 0, claimed: [] };
      });
    }
  }

  get level() {
    return levelFromXp(this.p.xp).level;
  }

  todaysChallenges(): DailyChallenge[] {
    return dailyChallenges(this.p.daily.day);
  }

  itemUnlocked(id: string): boolean {
    const it = ITEM_BY_ID.get(id);
    return !!it && isUnlocked(it, this.level, this.p.unlocked);
  }

  equip(id: string) {
    const it = ITEM_BY_ID.get(id);
    if (!it || !this.itemUnlocked(id)) return;
    this.update((p) => {
      p.loadout[it.slot] = id;
    });
  }

  /** Apply a finished (or abandoned) run: XP, levels, unlocks, challenges, season, PBs. */
  applyRun(f: RunFacts): RunReward {
    this.rollover();
    const before = structuredClone(this.p);
    const levelBefore = levelFromXp(before.xp).level;
    const tierBefore = seasonTier(before.season.xp).tier;
    const { total, parts } = xpForRun(f);
    const challengesDone: DailyChallenge[] = [];
    const newPbs: string[] = [];
    let xp = total;
    this.update((p) => {
      challengesDone.push(...applyRunToDaily(dailyChallenges(p.daily.day), p.daily.progress, p.daily.completed, f));
      for (const c of challengesDone) {
        parts.push([`Challenge: ${c.text}`, c.xp]);
        xp += c.xp;
      }
      // finishing all three dailies unlocks the gold jacket
      if (p.daily.completed.length >= 3 && !p.unlocked.includes('jk_gold')) p.unlocked.push('jk_gold');
      p.xp += xp;
      p.season.xp += xp;
      const pb = p.pbs;
      const better = (key: keyof PersonalBests, v: number, label: string) => {
        if (v > (pb[key] as number) && v > 0) {
          if ((pb[key] as number) > 0) newPbs.push(label);
          (pb[key] as number) = v;
        }
      };
      if (f.finished) better('bestRun', f.score, 'Best run score');
      if (f.bestTrick > pb.bestTrick) pb.bestTrickName = f.bestTrickName;
      better('bestTrick', f.bestTrick, 'Best trick');
      better('bestCombo', f.bestCombo, 'Best combo');
      better('longestAir', f.longestAir, 'Longest air');
      better('maxSpin', f.maxSpin, 'Biggest spin');
      better('topSpeed', f.topSpeed, 'Top speed');
      if (f.finished && (pb.fastestFinish === 0 || f.time < pb.fastestFinish)) {
        if (pb.fastestFinish > 0) newPbs.push('Fastest finish');
        pb.fastestFinish = f.time;
      }
      if (f.finished) pb.totalRuns++;
      pb.totalTricks += f.tricks;
      pb.totalCrashes += f.crashes;
      if (f.duelWon !== undefined) {
        pb.duelsPlayed++;
        if (f.duelWon) pb.duelsWon++;
      }
      if (f.finished && f.score > 0) {
        p.topRuns.push({ score: f.score, date: Date.now(), bestTrick: f.bestTrickName, time: f.time });
        p.topRuns.sort((a, b) => b.score - a.score);
        p.topRuns = p.topRuns.slice(0, 15);
      }
    });
    const levelAfter = levelFromXp(this.p.xp).level;
    const newUnlocks = ITEMS.filter((it) => !it.exclusive && it.level > levelBefore && it.level <= levelAfter);
    if (!before.unlocked.includes('jk_gold') && this.p.unlocked.includes('jk_gold')) newUnlocks.push(ITEM_BY_ID.get('jk_gold')!);
    return {
      xp,
      xpParts: parts,
      levelBefore,
      levelAfter,
      newUnlocks,
      challengesDone,
      seasonTierBefore: tierBefore,
      seasonTierAfter: seasonTier(this.p.season.xp).tier,
      newPbs,
    };
  }

  /** Claim a reached season tier. */
  claimTier(tier: number): string | null {
    const reached = seasonTier(this.p.season.xp).tier;
    if (tier > reached || this.p.season.claimed.includes(tier)) return null;
    const r = SEASON_REWARDS.find((x) => x.tier === tier);
    if (!r) return null;
    this.update((p) => {
      p.season.claimed.push(tier);
      if (r.kind === 'item' && r.itemId && !p.unlocked.includes(r.itemId)) p.unlocked.push(r.itemId);
      if (r.kind === 'xp' && r.xp) p.xp += r.xp;
    });
    return r.label;
  }

  setSettings(s: Settings) {
    this.update((p) => {
      p.settings = { ...s };
    });
  }

  addFriend(f: Friend) {
    if (f.id === this.p.id || this.p.friends.some((x) => x.id === f.id)) return;
    this.update((p) => {
      p.friends.push(f);
    });
  }

  removeFriend(id: string) {
    this.update((p) => {
      p.friends = p.friends.filter((f) => f.id !== id);
    });
  }

  reset() {
    this.commit(newProfile());
  }
}

export const profile = new ProfileStore();
