import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, run, findRamp, findRail, placeBeforeRamp, approachSpeedFor, trickPolicy, RAD } from './helpers';
import { Quaternion, Vector3 } from 'three';
import { CRASH_CROUCH, type Skier, type SkierInput } from '../src/game/physics/skier';
import { BODY_SPHERES } from '../src/game/physics/rigid';
import { groundHeight, ramps, rails, trees, lift, toWorld, railPointAt, rampAt, type RailHit } from '../src/game/world/course';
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
        s.q.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2));
        s.L.set(0, 0, 0);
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

/** Medium jump popped at the lip (holding `charge` keys while crouched), then `air` decides the keys in the air. */
function flyMedium(
  air: (s: Skier) => Partial<SkierInput>,
  charge: Partial<SkierInput> | ((s: Skier) => Partial<SkierInput>) = {},
  approach: Partial<SkierInput> = {},
) {
  const sim = makeSim();
  const f = findRamp('Medium Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
  let flew = false;
  run(
    sim,
    6,
    (s) => {
      if (s.mode === 'air') {
        flew = true;
        return air(s);
      }
      if (flew) return {};
      const rec = rampAt(s.pos.x, s.pos.z);
      if (rec && rec.ramp.kind === 'jump' && rec.ramp.Lt - rec.s < s.speed * 0.6 && rec.ramp.Lt - rec.s > s.speed * 0.07) return { ...approach, jump: true, ...(typeof charge === 'function' ? charge(s) : charge) };
      return approach;
    },
    (s) => s.mode === 'crashed' || (s.mode === 'ground' && flew),
  );
  return sim;
}

test('angular momentum is conserved: a spin keeps going after the key is let go', () => {
  const rates: number[] = [];
  flyMedium((s) => {
    if (s.airTime < 0.8) return { steer: -1 };
    if (s.airTime > 0.95 && s.airTime < 1.6) rates.push(s.spinRate);
    return {};
  });
  assert.ok(rates.length > 50);
  const first = rates[0];
  assert.ok(first > 1.5, `spinning after 0.8 s of air control: ${first}`);
  for (const r of rates) assert.ok(Math.abs(r - first) < first * 0.2, `rate stayed ~${first.toFixed(2)}: ${r.toFixed(2)}`);
});

test('air control is weak: the rotation comes from the take-off', () => {
  // holding a spin the whole air without winding it up gets well short of a 720
  const held = flyMedium(() => ({ steer: -1 }));
  const heldSpin = Math.abs(held.skier.yaw - held.skier.takeoffYaw) / RAD;
  assert.ok(heldSpin > 250 && heldSpin < 600, `held in the air: ${heldSpin}`);
  // a full wind-up while crouching throws a bigger spin with nothing held in the air
  const sim = makeSim();
  const f = findRamp('Medium Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
  run(sim, 6, trickPolicy({ spinDeg: 720, windup: 1.3 }), (s) => s.mode === 'air' && s.airTime > 0.05);
  const wound = sim.skier.spinRate;
  assert.ok(wound > 4.5, `wound-up spin rate at take-off: ${wound}`);
});

test('tucking (a grab) spins faster, opening up (holding against it) slower: same momentum', () => {
  const measure = (keys: Partial<SkierInput>) => {
    let before = 0;
    let after = 0;
    let Ly0 = 0;
    let Ly1 = 0;
    flyMedium(
      (s) => {
        if (s.airTime < 0.3) {
          before = s.spinRate;
          Ly0 = s.L.y;
          return {};
        }
        if (s.airTime < 0.65) {
          after = s.spinRate;
          Ly1 = s.L.y;
          return keys;
        }
        return {};
      },
      { steer: -0.6 },
    );
    return { ratio: after / before, momentum: Ly1 / Ly0 };
  };
  const grab = measure({ grab: 'mute' });
  assert.ok(grab.ratio > 1.2, `grab speeds the spin up: x${grab.ratio.toFixed(2)}`);
  assert.ok(Math.abs(grab.momentum - 1) < 0.05, `angular momentum unchanged by a grab: x${grab.momentum.toFixed(3)}`);
  const open = measure({ steer: 1 });
  assert.ok(open.ratio < 0.8, `opening up against the spin slows it: x${open.ratio.toFixed(2)}`);
});

test('W held from the ground (tuck) does not flip; pressing it again in the charge winds one up', () => {
  // tuck all the way and spin: a plain spin, no accidental flip
  const tucked = flyMedium((s) => ({ pitch: 1, steer: s.airTime < 0.7 ? -1 : 0 }), {}, { pitch: 1 });
  assert.equal(tucked.skier.inversions, 0);
  assert.ok(Math.abs(tucked.skier.flipAcc) < 100 * RAD, `no flip: ${tucked.skier.flipAcc / RAD}`);
  // pressing W again in the air alone is weak: it tips the body but cannot make a full flip
  const late = flyMedium((s) => (s.airTime < 0.1 ? {} : { pitch: 1 }), {}, { pitch: 1 });
  assert.ok(late.skier.mode === 'crashed' || late.skier.inversions === 0, 'no clean flip from air torque alone');
  // let go of W while charging and press it again: the flip is wound up and goes over
  const flipped = flyMedium(
    (s) => ({ pitch: s.flipAcc < 150 * RAD ? 1 : 0 }),
    (s) => ({ pitch: s.charge < 0.15 ? 0 : 1 }),
    { pitch: 1 },
  );
  assert.equal(flipped.skier.inversions, 1);
  assert.equal(flipped.tricks.find((t) => t.kind === 'air')?.name, 'Frontflip');
});

test('the body collides with the snow: a botched flip crashes instead of passing through', () => {
  const sim = makeSim();
  const f = findRamp('Medium Jump');
  placeBeforeRamp(sim, f, 14, approachSpeedFor(f, 12));
  let worstAir = Infinity;
  let worstCrash = Infinity;
  const depth = (s: Skier, crouch: number) => {
    let worst = Infinity;
    for (const b of BODY_SPHERES) {
      if (b.name === 'ski' || b.name === 'hand') continue;
      const p = b.p.clone();
      p.y -= b.crouch * crouch;
      p.applyQuaternion(s.q).add(s.pos);
      worst = Math.min(worst, p.y - b.r - groundHeight(p.x, p.z));
    }
    return worst;
  };
  let crashedAt = -1;
  run(
    sim,
    6,
    (s, t) => {
      if (s.mode === 'air') worstAir = Math.min(worstAir, depth(s, s.airCrouch()));
      if (s.mode === 'crashed') {
        if (crashedAt < 0) crashedAt = t;
        worstCrash = Math.min(worstCrash, depth(s, CRASH_CROUCH));
      }
      // a big wound-up back flip, held: far too much rotation
      if (s.mode === 'ground' && crashedAt < 0) {
        const rec = rampAt(s.pos.x, s.pos.z);
        const pop = !!rec && rec.ramp.Lt - rec.s < s.speed * 0.6 && rec.ramp.Lt - rec.s > s.speed * 0.07;
        return { jump: pop, pitch: pop ? -1 : 0 };
      }
      return s.mode === 'air' ? { pitch: -1 } : {};
    },
    (s) => crashedAt >= 0 && s.mode !== 'crashed',
  );
  assert.ok(crashedAt >= 0, 'crashed');
  assert.match(sim.events.find((e) => e.type === 'crash')?.reason ?? '', /snow|slam|Over-rotated|tips|tails/);
  assert.ok(worstAir > -0.02, `body above the snow while flying: ${worstAir}`);
  assert.ok(worstCrash > -0.05, `body above the snow while tumbling: ${worstCrash}`);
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

/** Ride onto a rail or box off its ramp, `lateral` metres off its centre line. */
function rideRail(name: string, lateral: number, speed: number, policy: (s: Skier) => Partial<SkierInput> = () => ({}), seed = 1) {
  const sim = makeSim();
  (sim.skier as unknown as { railSeed: number }).railSeed = seed; // which slide wobble this ride gets
  const ramp = ramps.find((f) => f.name === name + ' ramp')!;
  const start = toWorld(ramp.frame, -8, lateral);
  sim.skier.reset({ x: start.x, y: groundHeight(start.x, start.z), z: start.z, heading: Math.atan2(ramp.frame.fx, ramp.frame.fz) }, speed);
  let maxBal = 0;
  let left = false;
  run(sim, 5, (s) => {
    if (s.mode === 'rail') maxBal = Math.max(maxBal, Math.abs(s.railBalance));
    if (maxBal > 0 && s.mode !== 'rail') left = true;
    return policy(s);
  }, (s) => s.mode === 'crashed' || (left && s.mode === 'ground'));
  return { sim, maxBal, trick: sim.tricks.find((t) => t.kind === 'rail') };
}

test('rail balance comes from the entry: off-centre slips off into the snow, centred holds', () => {
  // landing on a thin rail with the feet off to one side and no correction: the body tips off
  // (whatever the random slide wobble: it is the entry that decides, not luck)
  const balance = (s: Skier) => (s.mode === 'rail' ? { steer: Math.max(-1, Math.min(1, s.railBalance * 2.5 + s.railBalanceVel * 0.8)) } : {});
  for (let seed = 1; seed <= 8; seed++) {
    const off = rideRail('Flat Rail', 0.15, 8, () => ({}), seed);
    assert.ok(off.maxBal > 0.95, `seed ${seed}: tipped all the way: ${off.maxBal}`);
    assert.match(off.trick?.details.join(' ') ?? '', /Slipped off/);
    // falling off is not an automatic crash: the rider drops to the snow beside it
    assert.notEqual(off.sim.skier.mode, 'crashed', off.sim.skier.crashReason);
    // the same entry, balanced with A / D, rides it out
    const held = rideRail('Flat Rail', 0.15, 8, balance, seed);
    assert.ok(held.maxBal < 0.6, `seed ${seed}: kept it: ${held.maxBal}`);
    assert.doesNotMatch(held.trick?.details.join(' ') ?? '', /Slipped off/);
    // a box is wide enough to stand on
    const box = rideRail('Long Box', 0.1, 7, () => ({}), seed);
    assert.ok(box.maxBal < 0.5, `seed ${seed}: box footing: ${box.maxBal}`);
  }
});

test('the skis keep the angle they met the rail at, and need to be over it', () => {
  const land = (yawOff: number, lateral: number) => {
    const sim = makeSim();
    const r = findRail('Long Flat Rail');
    const p = railPointAt(r, 3, {} as RailHit) as RailHit & { x: number; z: number };
    const side = new Vector3(p.dirZ, 0, -p.dirX).normalize();
    const railYaw = Math.atan2(p.dirX, p.dirZ);
    const s = sim.skier;
    s.reset({ x: p.x, y: groundHeight(p.x, p.z), z: p.z, heading: railYaw + yawOff }, 0);
    // just above it, moving along it: the snow is far below, so the next step is airborne
    s.pos.set(p.x, p.y + 0.4, p.z).addScaledVector(side, lateral);
    s.prevPos.copy(s.pos);
    s.vel.set(p.dirX * 8, 0, p.dirZ * 8);
    let rail = false;
    run(sim, 1, () => ({}), (k) => {
      rail ||= k.mode === 'rail';
      return rail || k.mode === 'crashed' || (k.mode === 'ground' && k.time > 0.5);
    });
    return { rail, offset: s.railYawOffset / RAD };
  };
  const angled = land(30 * RAD, 0);
  assert.ok(angled.rail, 'caught the rail');
  assert.ok(Math.abs(angled.offset - 30) < 8, `slid at the angle it landed: ${angled.offset}`);
  const sideways = land(90 * RAD, 0.4);
  assert.ok(sideways.rail, 'sideways skis span 0.4 m off the line');
  assert.ok(Math.abs(sideways.offset - 90) < 8, `boardslide kept: ${sideways.offset}`);
  assert.equal(land(0, 0.4).rail, false, 'skis along the rail 0.4 m to the side miss it');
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
  run(sim, 1.6, trickPolicy({ spinDeg: 720 }));
  assert.ok(rateAtTakeoff > 3, `pre-wound yaw rate ${rateAtTakeoff}`);
  void RAD;
});
