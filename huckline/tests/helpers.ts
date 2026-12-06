import { Skier, emptyInput, type SkierInput, type LandingInfo } from '../src/game/physics/skier';
import { TrickTracker, type TrickEvent, type TrickResult } from '../src/game/tricks/tricks';
import { PHYS_DT, WIND_SPIN, WIND_FLIP, WIND_ROLL } from '../src/game/physics/constants';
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

/** An independent copy of a skier (no observer) to try things out on. */
export function cloneSkier(s: Skier): Skier {
  const c = new Skier();
  for (const k of Object.keys(s)) {
    if (k === 'observer') continue;
    const v = (s as unknown as Record<string, unknown>)[k];
    let copy = v;
    if (v && typeof v === 'object' && typeof (v as { clone?: unknown }).clone === 'function') copy = (v as { clone(): unknown }).clone();
    else if (k === 'stats') copy = { ...(v as object) };
    (c as unknown as Record<string, unknown>)[k] = copy;
  }
  c.observer = {};
  return c;
}

/** Fly a copy of the skier to the end of the air, holding `hold` for the first `steps` steps. */
function rollout(s: Skier, hold: Partial<SkierInput>, steps: number, grabAt: (t: number) => SkierInput['grab']) {
  const c = cloneSkier(s);
  let land: LandingInfo | null = null;
  c.observer = { onLand: (_k, info) => (land = info) };
  for (let i = 0; i < 720 && c.mode === 'air'; i++) {
    c.step({ ...emptyInput(), ...(i < steps ? hold : {}), grab: grabAt(c.airTime) }, PHYS_DT);
  }
  return { c, land: land as LandingInfo | null };
}

/** Air time a jump gives, roughly, for planning the wind-up (s). */
const AIR_TIME: Record<string, number> = { 'Small Jump': 1.9, 'Medium Jump': 2.3, 'Large Jump': 2.5, 'Pro Jump': 2.8 };

/** Forward rotation a straight air needs to match the landing (rad), the flip has to allow for it. */
const LAND_PITCH = 0.8;

/**
 * Autopilot that flies a trick the way a skilled player has to: winds the rotation up while
 * charging the pop on the lip, then in the air keeps judging how the trick will come round by
 * the landing (by flying copies of the skier ahead with each choice of keys) and picks the keys
 * that bring it round best: throwing into the rotation, checking it, or letting go.
 */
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
  /** share of the needed rotation to wind up before take-off (default 0.85) */
  windup?: number;
}) {
  let airs = 0;
  let wasAir = false;
  let decideIn = 0;
  let choice: Partial<SkierInput> = {};
  const spinDir = opts.spinDir ?? 1;
  const flipDir = opts.flipDir ?? -1;
  const rollDir = opts.rollDir ?? 1;
  const S = (opts.spinDeg ?? 0) * RAD;
  const F = (opts.flipDeg ?? 0) * RAD;
  const R = (opts.rollDeg ?? 0) * RAD;
  const N = Math.round((F + R) / (2 * Math.PI));
  const share = opts.windup ?? 0.85;
  const grabAt = (t: number): SkierInput['grab'] => {
    if (!opts.grab) return null;
    const from = opts.grabFrom ?? 0.15;
    return t > from && t < from + (opts.grabFor ?? 0.6) ? opts.grab : null;
  };
  // every key combination worth trying in the air
  const choices: Partial<SkierInput>[] = [];
  for (const sp of S ? [0, 1, -1] : [0])
    for (const fl of F || R ? [0, 1, -1] : [0]) {
      const o: Partial<SkierInput> = {};
      if (sp) o.steer = -sp * spinDir;
      if (fl && F) o.pitch = fl * flipDir;
      if (fl && R) o.roll = fl * rollDir;
      choices.push(o);
    }
  return (s: Skier): Partial<SkierInput> => {
    const inp: Partial<SkierInput> = {};
    if (s.mode === 'air' && !wasAir) airs++;
    wasAir = s.mode === 'air';
    if (s.mode === 'ground') {
      if (airs === 0) {
        const rec = rampAt(s.pos.x, s.pos.z);
        if (rec && rec.ramp.kind === 'jump') {
          const dist = rec.ramp.Lt - rec.s;
          if (dist < s.speed * 0.6 && dist > s.speed * 0.07) {
            inp.jump = true;
            // wind up: rotate the upper body against the coming rotation while crouching
            const T = AIR_TIME[rec.ramp.name] ?? 2.3;
            if (S) inp.steer = -spinDir * Math.min(1, (share * S) / T / (WIND_SPIN * s.stats.spin));
            if (F) inp.pitch = flipDir * Math.min(1, (share * (F + flipDir * LAND_PITCH)) / T / (WIND_FLIP * s.stats.flip));
            if (R) inp.roll = rollDir * Math.min(1, (share * R) / T / (WIND_ROLL * s.stats.flip));
            decideIn = 0;
          }
        }
      }
      return inp;
    }
    if (s.mode !== 'air' || airs !== 1) return inp;
    if (S || F || R) {
      if (decideIn <= 0) {
        decideIn = 10;
        let best = Infinity;
        for (const o of choices) for (const hold of Object.keys(o).length ? [12, 48, 720] : [0]) {
          const { c, land } = rollout(s, o, hold, grabAt);
          const spun = Math.round(Math.abs(c.yaw - c.takeoffYaw) / Math.PI) * 180;
          let cost = Math.abs(spun - (opts.spinDeg ?? 0)) * 3 + Math.abs(c.inversions - N) * 600;
          if (!land) cost += 5000;
          else cost += land.upErr + land.yawErr * 1.5 + (land.quality === 'sketchy' ? 30 : 0);
          // keys cost a little: no need to press anything when letting go works as well
          cost += Object.keys(o).length * 4 + (hold > 12 ? 2 : 0);
          if (cost < best) {
            best = cost;
            choice = o;
          }
        }
      }
      decideIn--;
      Object.assign(inp, choice);
    }
    inp.grab = grabAt(s.airTime);
    return inp;
  };
}
