import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, run, findRamp, findRail, placeBeforeRamp, approachSpeedFor, trickPolicy, RAD } from './helpers';
import type { Skier, SkierInput } from '../src/game/physics/skier';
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

test('touching down sideways crashes and loses the combo', () => {
  const sim = makeSim();
  const f = findRamp('Medium Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
  let turned = false;
  run(
    sim,
    5,
    (s) => {
      // rider still 90 degrees across the fall line just before touchdown
      if (s.mode === 'air' && !turned && s.vel.y < 0 && s.pos.y - groundHeight(s.pos.x, s.pos.z) < 0.5) {
        s.yaw = s.takeoffYaw + Math.PI / 2;
        s.yawRate = 0;
        turned = true;
      }
      return {};
    },
    (s) => s.mode === 'crashed',
  );
  assert.ok(turned);
  assert.equal(sim.skier.mode, 'crashed');
  assert.ok(sim.events.some((e) => e.type === 'crash'));
});

/** Holds a spin key and lets go once the rider has turned `releaseDeg`. */
function spinAndRelease(releaseDeg: number, ramp = 'Medium Jump', v = 12) {
  const sim = makeSim();
  const f = findRamp(ramp);
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, v));
  let let_go = false;
  run(
    sim,
    6,
    (s) => {
      if (s.mode !== 'air') return {};
      if (Math.abs(s.yaw - s.takeoffYaw) / RAD >= releaseDeg) let_go = true;
      return let_go ? {} : { steer: -1 };
    },
    (s) => s.mode === 'crashed' || (s.mode === 'ground' && let_go),
  );
  return { sim, trick: sim.tricks.find((t) => t.kind === 'air') };
}

test('letting go of a spin finishes it on the nearest straight landing', () => {
  // anywhere from well before 360 to a little past it lands a clean 360
  for (const at of [250, 300, 330, 360, 385]) {
    const { sim, trick } = spinAndRelease(at);
    assert.notEqual(sim.skier.mode, 'crashed', `released at ${at}: ${sim.skier.crashReason}`);
    assert.equal(trick?.name, 'Left 360', `released at ${at}`);
  }
  // later than that carries on to the next half-turn
  assert.equal(spinAndRelease(430).trick?.name, 'Left 540');
  assert.equal(spinAndRelease(160).trick?.name, 'Left 180');
});

test('W held from the ground (tuck) does not flip; pressing it again in the air does', () => {
  const ride = (policy: (s: Skier) => Partial<SkierInput>) => {
    const sim = makeSim();
    const f = findRamp('Medium Jump');
    placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
    let flew = false;
    run(sim, 6, (s) => {
      if (s.mode === 'air') flew = true;
      return policy(s);
    }, (s) => s.mode === 'crashed' || (s.mode === 'ground' && flew));
    return sim;
  };
  // tuck all the way and spin: a plain spin, no accidental flip
  const tucked = ride((s) => ({ pitch: 1, steer: s.mode === 'air' && Math.abs(s.yaw - s.takeoffYaw) < 300 * RAD ? -1 : 0 }));
  assert.notEqual(tucked.skier.mode, 'crashed', tucked.skier.crashReason);
  assert.equal(tucked.tricks.find((t) => t.kind === 'air')?.name, 'Left 360');
  // let go of W after take-off and press it again: front flip
  const flipped = ride((s) => {
    if (s.mode !== 'air') return { pitch: 1 };
    if (s.airTime < 0.1) return {};
    return { pitch: s.pitch - s.takeoffPitch < 290 * RAD ? 1 : 0 };
  });
  assert.equal(flipped.tricks.find((t) => t.kind === 'air')?.name, 'Frontflip');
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
