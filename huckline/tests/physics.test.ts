import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, run, findRamp, findRail, placeBeforeRamp, approachSpeedFor, trickPolicy, RAD } from './helpers';
import { groundHeight, ramps, rails, trees, lift, toWorld } from '../src/game/world/course';
import { centerX, WORLD } from '../src/game/world/terrain';

test('course is generated deterministically with features', () => {
  assert.ok(ramps.filter((r) => r.kind === 'jump').length >= 12, 'jump line + pro line jumps');
  assert.ok(rails.length >= 14, 'rails and boxes');
  assert.ok(trees.length > 2000, 'forest');
  assert.ok(lift.towers.length > 10, 'lift towers');
  for (const j of ramps.filter((r) => r.kind === 'jump')) {
    assert.ok(j.speedLo > 0 && j.speedHi > j.speedLo, `speed window for ${j.name}`);
  }
});

test('skier accelerates downhill under gravity and stays on the snow', () => {
  const sim = makeSim();
  sim.skier.reset({ x: centerX(930), y: groundHeight(centerX(930), 930), z: 930, heading: 0 }, 0);
  run(sim, 3, () => ({}));
  assert.ok(sim.skier.speed > 8, `speed after 3s on 19 deg slope: ${sim.skier.speed}`);
  assert.ok(sim.skier.pos.z > 940);
});

test('carving turns the velocity without killing speed; braking scrubs speed', () => {
  const a = makeSim();
  a.skier.reset({ x: centerX(300) - 8, y: groundHeight(centerX(300) - 8, 300), z: 300, heading: 0 }, 12);
  run(a, 0.6, () => ({ steer: 0.6 }));
  const travel = Math.atan2(a.skier.vel.x, a.skier.vel.z);
  assert.ok(travel < -0.25, `velocity followed the skis to the right: ${travel}`);
  assert.ok(a.skier.speed > 10.5, `carve keeps speed: ${a.skier.speed}`);

  const b = makeSim();
  b.skier.reset({ x: centerX(300) - 8, y: groundHeight(centerX(300) - 8, 300), z: 300, heading: 0 }, 12);
  run(b, 1.0, () => ({ pitch: -1 }));
  assert.ok(b.skier.speed < 6.5, `brake slows: ${b.skier.speed}`);
});

test('charged ollie leaves the ground and lands cleanly', () => {
  const sim = makeSim();
  sim.skier.reset({ x: centerX(300) - 8, y: groundHeight(centerX(300) - 8, 300), z: 300, heading: 0 }, 10);
  let maxAbove = 0;
  run(sim, 2.5, (s, t) => {
    maxAbove = Math.max(maxAbove, s.pos.y - groundHeight(s.pos.x, s.pos.z));
    return { jump: t > 0.2 && t < 0.8 };
  });
  assert.ok(maxAbove > 0.4, `ollie height ${maxAbove}`);
  assert.equal(sim.skier.mode, 'ground');
  assert.ok(sim.events.some((e) => e.type === 'land' && e.quality !== 'sketchy'));
});

test('medium jump: straight air lands on the landing', () => {
  const sim = makeSim();
  const f = findRamp('Medium Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
  run(sim, 5, trickPolicy({ pop: true }), (s) => s.mode === 'crashed');
  assert.notEqual(sim.skier.mode, 'crashed');
  const t = sim.tricks[0];
  assert.ok(t, 'a trick was scored');
  assert.ok(t.airTime > 1.5, `airtime ${t.airTime}`);
  assert.equal(t.quality, 'perfect');
});

test('landing 90 degrees sideways crashes and loses the combo', () => {
  const sim = makeSim();
  const f = findRamp('Medium Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
  run(sim, 5, trickPolicy({ spinDeg: 100 }), (s) => s.mode === 'crashed');
  assert.equal(sim.skier.mode, 'crashed');
  assert.ok(sim.events.some((e) => e.type === 'crash'));
});

test('crashed skier respawns on the slope', () => {
  const sim = makeSim();
  sim.skier.reset({ x: centerX(300), y: groundHeight(centerX(300), 300), z: 300, heading: 0 }, 10);
  sim.skier.crash('test');
  run(sim, 3, () => ({}));
  assert.notEqual(sim.skier.mode, 'crashed');
  assert.ok(sim.events.some((e) => e.type === 'respawn'));
});

test('flat rail: rides on from the ramp, slides the length, scores', () => {
  const sim = makeSim();
  const r = findRail('Flat Rail');
  const ramp = ramps.find((f) => f.name === 'Flat Rail ramp')!;
  const start = toWorld(ramp.frame, -8, 0);
  sim.skier.reset({ x: start.x, y: groundHeight(start.x, start.z), z: start.z, heading: 0 }, 8);
  run(sim, 4, (s) => (s.mode === 'rail' ? { steer: Math.max(-1, Math.min(1, s.railBalance * 2.5 + s.railBalanceVel * 0.8)) } : {}));
  const t = sim.tricks.find((t) => t.kind === 'rail');
  assert.ok(t, 'rail trick');
  assert.ok(t.railDistance > r.length * 0.8, `slid ${t.railDistance}m of ${r.length}`);
  assert.match(t.name, /Rail/);
});

test('rail balance: no input on a long box slips off eventually or wobbles', () => {
  const sim = makeSim();
  const ramp = ramps.find((f) => f.name === 'Long Box ramp')!;
  const start = toWorld(ramp.frame, -8, 0);
  sim.skier.reset({ x: start.x, y: groundHeight(start.x, start.z), z: start.z, heading: 0 }, 7);
  let maxBal = 0;
  run(sim, 4, (s) => {
    if (s.mode === 'rail') maxBal = Math.max(maxBal, Math.abs(s.railBalance));
    return {};
  });
  assert.ok(maxBal > 0.5, `unbalanced without input: ${maxBal}`);
});

test('full run from the summit reaches the finish', () => {
  const sim = makeSim();
  run(
    sim,
    200,
    (s) => {
      const look = s.pos.z + 12 + s.speed * 0.6;
      const tx = centerX(look) - 10;
      const desired = Math.atan2(tx - s.pos.x, look - s.pos.z);
      const err = Math.atan2(Math.sin(desired - s.heading), Math.cos(desired - s.heading));
      return { steer: s.mode === 'ground' ? Math.max(-1, Math.min(1, -err * 3)) : 0, pitch: s.speed < 9 && s.mode === 'ground' ? 1 : 0 };
    },
    (s) => s.finished,
  );
  assert.ok(sim.skier.finished, `finished, reached z=${sim.skier.pos.z}`);
  assert.ok(sim.skier.pos.z >= WORLD.finishZ);
});

test('pre-wind: holding a spin direction while charging starts the rotation at takeoff', () => {
  const sim = makeSim();
  const f = findRamp('Large Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 13));
  let rateAtTakeoff = 0;
  sim.tracker.listeners.push((e) => {
    if (e.type === 'takeoff' && !rateAtTakeoff) rateAtTakeoff = sim.skier.yawRate;
  });
  run(sim, 1.6, trickPolicy({ pop: true, windup: true, spinDeg: 720 }));
  assert.ok(rateAtTakeoff > 3, `pre-wound yaw rate ${rateAtTakeoff}`);
  void RAD;
});
