// Other riders in a multiplayer session: buffered snapshot interpolation + name tags.
import * as THREE from 'three';
import { SkierModel, GRAB_LIST, emptyPose, type Outfit, type PoseState } from '../render/skierModel';
import { MODES } from '../replay/replay';
import { STATE_LEN, type PlayerPublic, type StatePacket } from '../../../shared/protocol';

const INTERP_DELAY = 130; // ms behind the newest data, covers ~2 lost packets at 15 Hz

export function packState(t: number, pos: THREE.Vector3, q: THREE.Quaternion, p: PoseState, speed: number): StatePacket {
  const r = (v: number, k = 1000) => Math.round(v * k) / k;
  return [
    Math.round(t),
    r(pos.x, 100), r(pos.y, 100), r(pos.z, 100),
    r(q.x, 10000), r(q.y, 10000), r(q.z, 10000), r(q.w, 10000),
    r(p.crouch, 100), r(p.lean, 100), r(p.tuck, 100),
    GRAB_LIST.indexOf(p.grab), r(p.grabBlend, 100),
    r(p.butterPress, 100), r(p.railBalance, 100), r(p.wind, 100), r(p.compression, 100), r(p.braking, 100),
    r(p.crash, 100), MODES.indexOf(p.mode) + (p.switchStance ? 10 : 0), r(speed, 10),
  ];
}

interface Snap {
  t: number;
  s: StatePacket;
}

export class RemotePlayer {
  model: SkierModel;
  info: PlayerPublic;
  buf: Snap[] = [];
  offset = Number.NaN;
  pos = new THREE.Vector3();
  q = new THREE.Quaternion();
  pose: PoseState = emptyPose();
  speed = 0;
  score = 0;
  lastHeard = performance.now();
  hasState = false;

  constructor(info: PlayerPublic) {
    this.info = info;
    this.model = new SkierModel(info.outfit as Outfit, false);
    this.model.setNameTag(info.name, info.tagColor);
    this.model.root.visible = false;
  }

  push(s: StatePacket) {
    const now = performance.now();
    this.lastHeard = now;
    const off = now - s[0];
    // track the smallest observed latency offset; drift slowly upward to follow clock changes
    if (Number.isNaN(this.offset) || off < this.offset) this.offset = off;
    else this.offset += (off - this.offset) * 0.002;
    if (this.buf.length && s[0] <= this.buf[this.buf.length - 1].t) return;
    this.buf.push({ t: s[0], s });
    if (this.buf.length > 40) this.buf.shift();
    this.hasState = true;
  }

  sample(now: number) {
    const b = this.buf;
    if (!b.length) return;
    const target = now - this.offset - INTERP_DELAY;
    let i = b.length - 1;
    while (i > 0 && b[i].t > target) i--;
    const a = b[i];
    const c = b[Math.min(b.length - 1, i + 1)];
    let u = c.t > a.t ? (target - a.t) / (c.t - a.t) : 0;
    // extrapolate a little if data is late, then hold
    u = Math.max(0, Math.min(c === a ? 0 : 1.5, u));
    const A = a.s;
    const C = c.s;
    const L = (k: number) => A[k] + (C[k] - A[k]) * u;
    this.pos.set(L(1), L(2), L(3));
    _qa.set(A[4], A[5], A[6], A[7]);
    _qc.set(C[4], C[5], C[6], C[7]);
    this.q.slerpQuaternions(_qa, _qc, Math.min(1, u)).normalize();
    const p = this.pose;
    const near = u < 0.5 ? A : C;
    p.crouch = L(8);
    p.lean = L(9);
    p.tuck = L(10);
    p.grab = GRAB_LIST[near[11]] ?? null;
    p.grabBlend = L(12);
    p.butterPress = L(13);
    p.railBalance = L(14);
    p.wind = L(15);
    p.compression = L(16);
    p.braking = L(17);
    p.crash = L(18);
    p.switchStance = near[19] >= 10;
    p.mode = MODES[near[19] % 10] ?? 'ground';
    p.speed = L(20);
    this.speed = p.speed;
    // drop old snapshots we no longer need
    while (b.length > 2 && b[1].t < target - 500) b.shift();
  }
}

const _qa = new THREE.Quaternion();
const _qc = new THREE.Quaternion();

export class RemotePlayers {
  players = new Map<string, RemotePlayer>();

  constructor(private scene: THREE.Scene) {}

  add(info: PlayerPublic): RemotePlayer {
    const existing = this.players.get(info.sid);
    if (existing) {
      this.updateInfo(info);
      return existing;
    }
    const rp = new RemotePlayer(info);
    this.players.set(info.sid, rp);
    this.scene.add(rp.model.root);
    return rp;
  }

  updateInfo(info: PlayerPublic) {
    const rp = this.players.get(info.sid);
    if (!rp) return;
    const nameChanged = rp.info.name !== info.name || rp.info.tagColor !== info.tagColor;
    rp.info = info;
    rp.model.setOutfit(info.outfit as Outfit);
    if (nameChanged) rp.model.setNameTag(info.name, info.tagColor);
  }

  remove(sid: string) {
    const rp = this.players.get(sid);
    if (!rp) return;
    this.scene.remove(rp.model.root);
    rp.model.dispose();
    this.players.delete(sid);
  }

  clear() {
    for (const sid of Array.from(this.players.keys())) this.remove(sid);
  }

  state(sid: string, s: StatePacket) {
    if (s.length !== STATE_LEN) return;
    this.players.get(sid)?.push(s);
  }

  trick(sid: string, name: string, total: number) {
    const rp = this.players.get(sid);
    if (!rp) return;
    rp.score = total;
    rp.model.showBubble(name, rp.info.tagColor);
  }

  update(dt: number, camera: THREE.Camera) {
    const now = performance.now();
    for (const rp of this.players.values()) {
      if (!rp.hasState) continue;
      rp.sample(now);
      const stale = now - rp.lastHeard > 5000;
      const far = rp.pos.distanceToSquared(camera.position) > 420 * 420;
      rp.model.root.visible = !stale && !far;
      if (rp.model.root.visible) rp.model.update(dt, rp.pose, rp.pos, rp.q);
    }
  }
}
