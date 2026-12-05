import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyRunToDaily, dailyChallenges, levelFromXp, seasonTier, xpForLevel, xpForRun, SEASON, type RunFacts } from '../src/state/progression';
import { ITEMS, isUnlocked, resolveLoadout, DEFAULT_LOADOUT } from '../src/state/catalog';
import { packState } from '../src/game/net/remote';
import { emptyPose } from '../src/game/render/skierModel';
import { STATE_LEN } from '../shared/protocol';
import * as THREE from 'three';

const facts = (o: Partial<RunFacts> = {}): RunFacts => ({
  score: 0,
  finished: true,
  time: 100,
  topSpeed: 20,
  tricks: 0,
  bestTrick: 0,
  bestTrickName: '',
  maxSpin: 0,
  maxInversions: 0,
  corks: 0,
  flips: 0,
  longestAir: 0,
  railDistance: 0,
  butterTime: 0,
  grabTime: 0,
  perfectLandings: 0,
  crashes: 0,
  uniqueTricks: 0,
  bestCombo: 0,
  mode: 'solo',
  ...o,
});

test('level curve is monotonic and consistent', () => {
  assert.equal(levelFromXp(0).level, 1);
  for (let l = 2; l < 40; l++) {
    assert.ok(xpForLevel(l + 1) > xpForLevel(l));
    assert.equal(levelFromXp(xpForLevel(l)).level, l);
    assert.equal(levelFromXp(xpForLevel(l) - 1).level, l - 1);
  }
});

test('run XP rewards finishing, score and tricks', () => {
  const a = xpForRun(facts({ score: 0 })).total;
  const b = xpForRun(facts({ score: 20000, tricks: 10, perfectLandings: 3, uniqueTricks: 6 })).total;
  const c = xpForRun(facts({ finished: false })).total;
  assert.ok(b > a && a > c);
});

test('daily challenges are deterministic per day and differ across days', () => {
  const d1 = dailyChallenges('2026-12-05');
  assert.deepEqual(d1, dailyChallenges('2026-12-05'));
  assert.equal(d1.length, 3);
  assert.equal(new Set(d1.map((c) => c.id)).size, 3);
  const many = new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d) => dailyChallenges(d).map((c) => c.key).join()));
  assert.ok(many.size > 1);
});

test('challenge progress: best vs sum modes', () => {
  const list = [
    { key: 'corks:2', id: 'corks', text: '', target: 2, mode: 'sum' as const, xp: 100 },
    { key: 'score:8000', id: 'score', text: '', target: 8000, mode: 'best' as const, xp: 100 },
  ];
  const progress: Record<string, number> = {};
  const completed: string[] = [];
  let done = applyRunToDaily(list, progress, completed, facts({ corks: 1, score: 5000 }));
  assert.equal(done.length, 0);
  done = applyRunToDaily(list, progress, completed, facts({ corks: 1, score: 4000 }));
  assert.deepEqual(done.map((c) => c.id), ['corks']);
  assert.equal(progress['score:8000'], 5000);
  done = applyRunToDaily(list, progress, completed, facts({ score: 9000 }));
  assert.deepEqual(done.map((c) => c.id), ['score']);
});

test('season tiers and unlock rules', () => {
  assert.equal(seasonTier(0).tier, 0);
  assert.equal(seasonTier(SEASON.tierXp * 3 + 5).tier, 3);
  assert.equal(seasonTier(1e9).tier, SEASON.tiers);
  const seasonItem = ITEMS.find((i) => i.exclusive === 'season')!;
  assert.equal(isUnlocked(seasonItem, 99, []), false);
  assert.equal(isUnlocked(seasonItem, 1, [seasonItem.id]), true);
  const lvl5 = ITEMS.find((i) => i.level === 5 && !i.exclusive)!;
  assert.equal(isUnlocked(lvl5, 4, []), false);
  assert.equal(isUnlocked(lvl5, 5, []), true);
  const r = resolveLoadout(DEFAULT_LOADOUT);
  assert.equal(r.stats.speed, 1);
  assert.match(r.outfit.jacket, /^#[0-9a-f]{6}$/i);
});

test('network state packet has the agreed length', () => {
  const s = packState(1234, new THREE.Vector3(1, 2, 3), new THREE.Quaternion(), emptyPose(), 10);
  assert.equal(s.length, STATE_LEN);
  assert.ok(s.every((v) => Number.isFinite(v)));
});
