// Replay recording + playback. Frames are stored as packed floats at 30 Hz.
import * as THREE from 'three';
import type { Outfit, PoseState } from '../render/skierModel';
import { GRAB_LIST } from '../render/skierModel';
import type { SkierMode } from '../physics/skier';

export const REPLAY_HZ = 30;
const FRAME = 20;
export const MODES: (SkierMode | 'sit')[] = ['ground', 'air', 'rail', 'crashed', 'frozen', 'sit'];

export interface ReplayEvent {
  t: number;
  text: string;
  score: number;
  kind: 'trick' | 'crash' | 'bank';
}

export interface Replay {
  id: string;
  name: string;
  date: number;
  score: number;
  duration: number;
  rider: string;
  outfit: Outfit;
  frames: Float32Array;
  events: ReplayEvent[];
  favorite: boolean;
  bestTrick: string;
}

export class ReplayRecorder {
  private data: number[] = [];
  private acc = 0;
  private t = 0;
  events: ReplayEvent[] = [];
  recording = false;

  start() {
    this.data = [];
    this.events = [];
    this.acc = 0;
    this.t = 0;
    this.recording = true;
  }

  get time() {
    return this.t;
  }

  record(dt: number, pos: THREE.Vector3, q: THREE.Quaternion, p: PoseState) {
    if (!this.recording) return;
    this.t += dt;
    this.acc += dt;
    if (this.acc < 1 / REPLAY_HZ && this.data.length > 0) return;
    this.acc = 0;
    if (this.data.length / FRAME > REPLAY_HZ * 60 * 6) return; // cap at 6 minutes
    this.data.push(
      this.t,
      pos.x, pos.y, pos.z,
      q.x, q.y, q.z, q.w,
      p.crouch, p.lean, p.tuck,
      GRAB_LIST.indexOf(p.grab), p.grabBlend,
      p.butterPress, p.railBalance, p.wind, p.compression, p.braking,
      p.crash, MODES.indexOf(p.mode) + (p.switchStance ? 10 : 0),
    );
  }

  event(e: Omit<ReplayEvent, 't'>) {
    if (this.recording) this.events.push({ ...e, t: this.t });
  }

  finish(meta: { name: string; score: number; rider: string; outfit: Outfit; bestTrick: string }): Replay | null {
    this.recording = false;
    if (this.data.length < FRAME * 10) return null;
    return {
      id: `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
      name: meta.name,
      date: Date.now(),
      score: meta.score,
      duration: this.t,
      rider: meta.rider,
      outfit: meta.outfit,
      frames: new Float32Array(this.data),
      events: this.events.slice(),
      favorite: false,
      bestTrick: meta.bestTrick,
    };
  }
}

const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();

/** Sample a replay at time t (seconds) with interpolation. */
export function sampleReplay(r: Replay, t: number, pos: THREE.Vector3, q: THREE.Quaternion, pose: PoseState) {
  const f = r.frames;
  const n = f.length / FRAME;
  if (n === 0) return;
  // binary search on time
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (f[mid * FRAME] <= t) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = Math.min(n - 1, i + 1);
  const a = i * FRAME;
  const b = j * FRAME;
  const span = f[b] - f[a];
  const u = span > 0 ? Math.min(1, Math.max(0, (t - f[a]) / span)) : 0;
  const L = (k: number) => f[a + k] + (f[b + k] - f[a + k]) * u;
  pos.set(L(1), L(2), L(3));
  _qa.set(f[a + 4], f[a + 5], f[a + 6], f[a + 7]);
  _qb.set(f[b + 4], f[b + 5], f[b + 6], f[b + 7]);
  q.slerpQuaternions(_qa, _qb, u);
  pose.crouch = L(8);
  pose.lean = L(9);
  pose.tuck = L(10);
  const gi = f[(u < 0.5 ? a : b) + 11];
  pose.grab = gi >= 0 ? GRAB_LIST[gi] ?? null : null;
  pose.grabBlend = L(12);
  pose.butterPress = L(13);
  pose.railBalance = L(14);
  pose.wind = L(15);
  pose.compression = L(16);
  pose.braking = L(17);
  pose.crash = L(18);
  const m = f[(u < 0.5 ? a : b) + 19];
  pose.switchStance = m >= 10;
  pose.mode = MODES[m % 10] ?? 'ground';
  const prev = Math.max(0, i - 1) * FRAME;
  const dtv = f[b] - f[prev];
  pose.speed = dtv > 0 ? Math.hypot(f[b + 1] - f[prev + 1], f[b + 2] - f[prev + 2], f[b + 3] - f[prev + 3]) / dtv : 0;
}

/** Velocity estimate (for cameras). */
export function replayVelocity(r: Replay, t: number, out: THREE.Vector3): THREE.Vector3 {
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const tmp: PoseState = { mode: 'ground', crouch: 0, lean: 0, tuck: 0, grab: null, grabBlend: 0, butterPress: 0, railBalance: 0, wind: 0, compression: 0, braking: 0, crash: 0, switchStance: false, sideways: 0, speed: 0 };
  sampleReplay(r, Math.max(0, t - 0.1), p0, q, tmp);
  sampleReplay(r, t + 0.1, p1, q, tmp);
  return out.subVectors(p1, p0).divideScalar(0.2);
}

// ---- serialization for IndexedDB / export
export function packReplay(r: Replay): Omit<Replay, 'frames'> & { frames: ArrayBuffer } {
  return { ...r, frames: r.frames.buffer.slice(0) as ArrayBuffer };
}

export function unpackReplay(o: Omit<Replay, 'frames'> & { frames: ArrayBuffer }): Replay {
  return { ...o, frames: new Float32Array(o.frames) };
}
