import { Skier, emptyInput, settleStopAngle, type SkierInput } from '../src/game/physics/skier';
import { TrickTracker, type TrickEvent, type TrickResult } from '../src/game/tricks/tricks';
import { PHYS_DT, SPIN_BRAKE, FLIP_BRAKE, ROLL_BRAKE } from '../src/game/physics/constants';
import { ramps, rails, groundHeight, toWorld, rampAt, type RampFeature, type RailFeature } from '../src/game/world/course';

export interface Sim {
  skier: Skier;
  tracker: TrickTracker;
  events: TrickEvent[];
  tricks: TrickResult[];
  t: number;
}

export function makeSim(): Sim {
  const skier = new Skier();
  const tracker = new TrickTracker();
  skier.observer = tracker;
  const sim: Sim = { skier, tracker, events: [], tricks: [], t: 0 };
  tracker.listeners.push((e) => {
    sim.events.push(e);
    if (e.type === 'trick') sim.tricks.push(e.trick);
  });
  return sim;
}

export function run(sim: Sim, seconds: number, policy: (s: Skier, t: number) => Partial<SkierInput>, stop?: (s: Skier) => boolean) {
  const n = Math.round(seconds / PHYS_DT);
  for (let i = 0; i < n; i++) {
    const inp = { ...emptyInput(), ...policy(sim.skier, sim.t) };
    sim.skier.step(inp, PHYS_DT);
    sim.tracker.update(PHYS_DT, sim.skier);
    sim.t += PHYS_DT;
    if (stop && stop(sim.skier)) return;
  }
}

export function findRamp(name: string, idx = 0): RampFeature {
  const list = ramps.filter((r) => r.name === name);
  if (!list[idx]) throw new Error('no ramp ' + name);
  return list[idx];
}

export function findRail(name: string): RailFeature {
  const r = rails.find((r) => r.name === name);
  if (!r) throw new Error('no rail ' + name);
  return r;
}

/** Place the skier `dist` metres before the start of a ramp, aimed straight at it with a given speed. */
export function placeBeforeRamp(sim: Sim, f: RampFeature, dist: number, speed: number) {
  const w = toWorld(f.frame, -dist, 0);
  const heading = Math.atan2(f.frame.fx, f.frame.fz);
  sim.skier.reset({ x: w.x, y: groundHeight(w.x, w.z), z: w.z, heading }, speed);
}

/** Speed needed now so that the lip speed is v (accounts for climbing the kicker). */
export function approachSpeedFor(f: RampFeature, vLip: number): number {
  return Math.sqrt(vLip * vLip + 2 * 9.81 * f.H * 1.08);
}

export const RAD = Math.PI / 180;

/** Autopilot that pops on the lip, spins/flips to a target and stops in time to land. */
export function trickPolicy(opts: {
  spinDeg?: number;
  spinDir?: 1 | -1; // +1 = left
  flipDeg?: number;
  flipDir?: 1 | -1; // +1 = front
  rollDeg?: number;
  rollDir?: 1 | -1;
  grab?: SkierInput['grab'];
  grabFrom?: number;
  grabFor?: number;
  pop?: boolean;
  windup?: boolean;
}) {
  let airs = 0;
  let wasAir = false;
  return (s: Skier): Partial<SkierInput> => {
    const inp: Partial<SkierInput> = {};
    if (s.mode === 'air' && !wasAir) airs++;
    wasAir = s.mode === 'air';
    if (s.mode === 'ground') {
      if (opts.pop && airs === 0) {
        const rec = rampAt(s.pos.x, s.pos.z);
        if (rec && rec.ramp.kind === 'jump') {
          const dist = rec.ramp.Lt - rec.s;
          if (dist < s.speed * 0.6 && dist > s.speed * 0.07) {
            inp.jump = true;
            if (opts.windup && opts.spinDeg) inp.steer = -(opts.spinDir ?? 1);
          }
        }
      }
      return inp;
    }
    if (s.mode !== 'air' || airs !== 1) return inp;
    const yawDone = Math.abs(s.yaw - s.takeoffYaw) / RAD;
    // flips are measured relative to the expected landing attitude (~28 deg nose down)
    const landsSwitch = Math.round((opts.spinDeg ?? 0) / 180) % 2 === 1;
    const landPitch = (landsSwitch ? -0.49 : 0.49) - s.takeoffPitch;
    const flipTarget = opts.flipDeg ? (opts.flipDir ?? -1) * opts.flipDeg * RAD + landPitch : 0;
    // signed: once past the target (the settle may land a little beyond the guess) stop pushing
    const pitchRemaining = (flipTarget - (s.pitch - s.takeoffPitch)) * Math.sign(flipTarget || 1);
    const rollDone = Math.abs(s.roll - s.takeoffRoll) / RAD;
    if (opts.spinDeg) {
      // let go a little before the target: the settle finishes the half-turn
      const coast = settleStopAngle(s.yawRate, SPIN_BRAKE * s.stats.spin) / RAD;
      if (yawDone + coast < opts.spinDeg - 30) inp.steer = -(opts.spinDir ?? 1);
    }
    if (opts.flipDeg) {
      const coast = settleStopAngle(s.pitchRate, FLIP_BRAKE * s.stats.flip);
      if (pitchRemaining - coast > 0.5) inp.pitch = opts.flipDir ?? -1;
    }
    if (opts.rollDeg) {
      const coast = settleStopAngle(s.rollRate, ROLL_BRAKE) / RAD;
      if (rollDone + coast < opts.rollDeg - 40) inp.roll = opts.rollDir ?? 1;
    }
    if (opts.grab) {
      const from = opts.grabFrom ?? 0.15;
      const len = opts.grabFor ?? 0.6;
      if (s.airTime > from && s.airTime < from + len) inp.grab = opts.grab;
    }
    return inp;
  };
}
