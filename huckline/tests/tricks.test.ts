import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, run, findRamp, placeBeforeRamp, approachSpeedFor, trickPolicy } from './helpers';
import { classifyAir, ComboSystem, scoreAir, type TrickEvent } from '../src/game/tricks/tricks';
import { groundHeight } from '../src/game/world/course';
import { centerX } from '../src/game/world/terrain';

const D = Math.PI / 180;
const cls = (yaw: number, pitch: number, roll: number, maxTilt = 10, maxRoll = 0, sideways = false) =>
  classifyAir({ totalYaw: yaw * D, totalPitch: pitch * D, totalRoll: roll * D, maxTilt, maxRollDelta: maxRoll, sideways });

test('classification from actual rotation', () => {
  assert.equal(cls(362, 20, 5).base, '360');
  assert.equal(cls(362, 20, 5).direction, 'Left');
  assert.equal(cls(-545, 10, 0).base, '540');
  assert.equal(cls(-545, 10, 0).direction, 'Right');
  for (const deg of [720, 900, 1080, 1260, 1440]) assert.equal(cls(deg + 7, 0, 0).base, `${deg}`);
  assert.equal(cls(10, -355, 0).base, 'Backflip');
  assert.equal(cls(0, 362, 0).base, 'Frontflip');
  assert.equal(cls(5, -720, 0).base, 'Double Backflip');
  assert.equal(cls(720, 0, 360).base, 'Cork 720');
  assert.equal(cls(1080, 10, 720).base, 'Double Cork 1080');
  assert.equal(cls(1440, 0, 1080).base, 'Triple Cork 1440');
  assert.equal(cls(540, -360, 30, 10, 20).base, 'Rodeo 540');
  assert.equal(cls(900, -360, 120, 10, 95).base, 'Bio 900');
  assert.equal(cls(720, 360, 0).base, 'Misty 720');
  assert.equal(cls(360, 0, 70, 80, 70).base, 'Flatspin 360');
  assert.equal(cls(10, 0, 365).base, 'Barrel Roll');
  assert.equal(cls(5, 0, 0).base, 'Straight Air');
  // rail exits from a 90 degree slide count in odd 90s
  assert.equal(cls(275, 0, 0, 10, 0, true).base, '270');
  assert.equal(cls(455, 0, 0, 10, 0, true).base, '450');
});

test('scoring: bigger rotations and inversions score more; grabs, landings and variety apply', () => {
  const base = { grabs: [], airTime: 1.5, height: 3, switchTakeoff: false, perfectPop: false, fromRail: false, recent: [] as string[], unique: new Set<string>() };
  const s360 = scoreAir({ ...base, c: cls(360, 0, 0), quality: 'clean' }).score;
  const s1080 = scoreAir({ ...base, c: cls(1080, 0, 0), quality: 'clean' }).score;
  const dub = scoreAir({ ...base, c: cls(1080, 0, 720), quality: 'clean' }).score;
  assert.ok(s1080 > s360 * 2);
  assert.ok(dub > s1080 * 1.5);
  const grabbed = scoreAir({ ...base, c: cls(360, 0, 0), quality: 'clean', grabs: [{ type: 'mute', time: 1 }] });
  assert.ok(grabbed.score > s360 * 1.4);
  assert.equal(grabbed.name, 'Left 360 Mute');
  const perfect = scoreAir({ ...base, c: cls(360, 0, 0), quality: 'perfect' }).score;
  const sketchy = scoreAir({ ...base, c: cls(360, 0, 0), quality: 'sketchy' }).score;
  assert.ok(perfect > s360 && sketchy < s360);
  const repeated = scoreAir({ ...base, c: cls(360, 0, 0), quality: 'clean', recent: ['360', '360'] }).score;
  assert.ok(repeated < s360 * 0.6, 'variety penalty for repeats');
  const sw = scoreAir({ ...base, c: cls(540, 0, 0), quality: 'clean', switchTakeoff: true });
  assert.match(sw.name, /^Switch Left 540/);
  const twoGrabs = scoreAir({ ...base, c: cls(0, 0, 0), quality: 'clean', grabs: [{ type: 'japan', time: 0.5 }, { type: 'tail', time: 0.5 }] });
  assert.equal(twoGrabs.name, 'Japan to Tail');
});

test('combo multiplier, banking and crash penalty', () => {
  const c = new ComboSystem();
  const events: TrickEvent[] = [];
  c.emit = (e) => events.push(e);
  c.add(500);
  c.add(1000);
  c.add(500);
  assert.equal(c.multiplier, 3);
  assert.equal(c.comboValue, 6000);
  c.update(1, true);
  assert.equal(c.banked, 0, 'still inside the combo window');
  c.update(5, true);
  assert.equal(c.banked, 6000, 'banked after the window');
  assert.ok(events.some((e) => e.type === 'bank' && e.amount === 6000));
  c.add(2000);
  c.add(2000);
  c.crash('test');
  assert.ok(c.banked < 6000, 'crash penalty');
  assert.equal(c.pot, 0, 'unbanked combo lost');
  assert.ok(events.some((e) => e.type === 'crash' && e.lost === 8000));
});

test('real jumps: spins, flips, corks and grabs are detected from the simulation', () => {
  const cases: { label: string; ramp: string; v: number; policy: Parameters<typeof trickPolicy>[0]; expect: RegExp }[] = [
    { label: '360', ramp: 'Medium Jump', v: 12, policy: { spinDeg: 360 }, expect: /^Left 360$/ },
    { label: '720', ramp: 'Medium Jump', v: 12, policy: { spinDeg: 720, pop: true }, expect: /^Left 720$/ },
    { label: 'right 540', ramp: 'Medium Jump', v: 12, policy: { spinDeg: 540, spinDir: -1, pop: true }, expect: /^Right 540$/ },
    { label: 'backflip', ramp: 'Medium Jump', v: 12, policy: { flipDeg: 360, flipDir: -1 }, expect: /^Backflip$/ },
    { label: 'frontflip', ramp: 'Medium Jump', v: 12, policy: { flipDeg: 360, flipDir: 1, pop: true }, expect: /^Frontflip$/ },
    { label: 'cork 720', ramp: 'Large Jump', v: 13, policy: { spinDeg: 720, rollDeg: 360 }, expect: /^Left Cork 720$/ },
    { label: 'misty', ramp: 'Large Jump', v: 13, policy: { spinDeg: 540, spinDir: -1, flipDeg: 360, flipDir: 1, pop: true }, expect: /^Right Misty 540$/ },
    { label: 'rodeo', ramp: 'Large Jump', v: 13, policy: { spinDeg: 540, flipDeg: 360, flipDir: -1, pop: true }, expect: /^Left Rodeo 540$/ },
    { label: '1080 mute', ramp: 'Large Jump', v: 13, policy: { spinDeg: 1080, pop: true, windup: true, grab: 'mute', grabFrom: 0.4, grabFor: 0.7 }, expect: /^Left 1080 Mute$/ },
    { label: 'double cork', ramp: 'Pro Jump', v: 14.5, policy: { spinDeg: 1080, rollDeg: 720, pop: true, windup: true }, expect: /^Left Double Cork 1080$/ },
    { label: 'double backflip', ramp: 'Pro Jump', v: 14.5, policy: { flipDeg: 720, flipDir: -1, pop: true }, expect: /^Double Backflip$/ },
    { label: 'japan', ramp: 'Small Jump', v: 10.5, policy: { spinDeg: 360, grab: 'japan', pop: true }, expect: /^Left 360 Japan$/ },
  ];
  for (const c of cases) {
    const sim = makeSim();
    const f = findRamp(c.ramp);
    placeBeforeRamp(sim, f, 14, approachSpeedFor(f, c.v));
    run(sim, 6, trickPolicy(c.policy), (s) => s.mode === 'crashed');
    const t = sim.tricks.find((t) => t.kind === 'air');
    assert.ok(t, `${c.label}: trick landed (crash: ${sim.skier.crashReason})`);
    assert.match(t.name, c.expect, `${c.label}: got "${t.name}"`);
    assert.ok(t.score > 0);
  }
});

test('nose butter 360 on flat ground', () => {
  const sim = makeSim();
  const x = centerX(300) - 8;
  sim.skier.reset({ x, y: groundHeight(x, 300), z: 300, heading: 0 }, 9);
  run(sim, 3, (_s, t) => ({ lean: t < 1.6 ? 1 : 0, steer: t > 0.2 && t < 0.2 + (2 * Math.PI) / 5.2 ? -1 : 0 }));
  const t = sim.tricks.find((t) => t.kind === 'butter');
  assert.ok(t);
  assert.equal(t.name, 'Nose Butter 360');
});
