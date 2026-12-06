// Procedural skier: capsule limbs positioned every frame with two-bone IK so
// grabs reach the skis, crouches bend the knees and landings compress.
import * as THREE from 'three';
import type { GrabType, Skier, SkierMode } from '../physics/skier';
import { skiTopsheet, nameTagTexture } from './textures';
import { groundHeight } from '../world/course';
import { terrainHeight } from '../world/terrain';

export interface Outfit {
  jacket: string;
  jacketAccent: string;
  pants: string;
  helmet: string;
  goggles: string;
  gloves: string;
  skiBase: string;
  skiAccent: string;
  skiPattern: string;
  poles: string;
}

export const DEFAULT_OUTFIT: Outfit = {
  jacket: '#ff4f5e',
  jacketAccent: '#ffffff',
  pants: '#24314a',
  helmet: '#f5f7fa',
  goggles: '#ffb347',
  gloves: '#1b1f27',
  skiBase: '#1d2433',
  skiAccent: '#3fd0ff',
  skiPattern: 'stripes',
  poles: '#c9d2df',
};

export const GRAB_LIST: (GrabType | null)[] = [null, 'mute', 'japan', 'tail', 'safety', 'truck', 'blunt'];

/** Compact animation state — also what replays and multiplayer transmit. */
export interface PoseState {
  mode: SkierMode | 'sit';
  crouch: number;
  lean: number;
  /** Ground tuck, or in the air the body shape: positive tucked in, negative opened out. */
  tuck: number;
  grab: GrabType | null;
  grabBlend: number;
  butterPress: number;
  railBalance: number;
  wind: number;
  compression: number;
  braking: number;
  crash: number;
  switchStance: boolean;
  sideways: number; // 0..1 rail slide / hockey stop body yaw offset
  speed: number;
}

export function emptyPose(): PoseState {
  return { mode: 'ground', crouch: 0, lean: 0, tuck: 0, grab: null, grabBlend: 0, butterPress: 0, railBalance: 0, wind: 0, compression: 0, braking: 0, crash: 0, switchStance: false, sideways: 0, speed: 0 };
}

export function poseFromSkier(s: Skier, out: PoseState = emptyPose()): PoseState {
  out.mode = s.mode;
  const air = s.mode === 'air';
  // in the air the drawn crouch matches the one the body's collision spheres use
  out.crouch = air ? Math.min(1, s.airCrouch()) : Math.min(1, s.charge * 0.8);
  out.lean = s.mode === 'ground' ? s.lean : 0;
  out.tuck = air ? s.shapeTuck * 0.6 - s.shapeOpen : s.tuck;
  out.grab = s.grab;
  out.grabBlend = s.grabBlend;
  out.butterPress = s.butterPress;
  out.railBalance = s.mode === 'rail' ? s.railBalance : 0;
  out.wind = s.windSpin;
  out.compression = s.compression;
  out.braking = s.braking;
  out.crash = s.mode === 'crashed' ? Math.min(1, s.crashTime * 3) : 0;
  out.switchStance = s.switchStance;
  out.sideways = 0;
  out.speed = s.speed;
  return out;
}

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _bodyQi = new THREE.Quaternion();
const _noLeanQ = new THREE.Quaternion();
const _rootQi = new THREE.Quaternion();
const _p = new THREE.Vector3();
const SKI_OFFSET = new THREE.Vector3(0, -0.155, -0.02); // ski origin (base centre) below the ankle

/** Points along each ski's base (local to the ski) that must stay out of the snow. */
const SKI_CONTACT: [number, number, number][] = [];
for (const z of [-0.86, -0.45, 0, 0.45, 0.86]) {
  let y = 0;
  if (z > 0.62) y = Math.pow((z - 0.62) / 0.25, 2) * 0.075;
  if (z < -0.62) y = Math.pow((-0.62 - z) / 0.25, 2) * 0.06;
  for (const x of [0.052, -0.052]) SKI_CONTACT.push([x, y, z]);
}

/**
 * Height the snow is drawn at: the course surface, plus the small lift park features are
 * drawn with, plus a little for the flat triangles of the terrain mesh.
 */
function drawnSnowHeight(x: number, z: number): number {
  const g = groundHeight(x, z);
  return g + (Math.abs(g - terrainHeight(x, z)) > 0.005 ? 0.04 : 0.015);
}

function solveIK(a: THREE.Vector3, target: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, outMid: THREE.Vector3, outEnd: THREE.Vector3) {
  const d = _a.subVectors(target, a);
  let dist = d.length();
  const max = l1 + l2 - 0.001;
  const min = Math.abs(l1 - l2) + 0.01;
  if (dist < 1e-5) d.set(0, -1, 0), (dist = 1e-5);
  const dir = d.clone().divideScalar(dist);
  dist = Math.min(max, Math.max(min, dist));
  outEnd.copy(a).addScaledVector(dir, dist);
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const p = _b.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (p.lengthSq() < 1e-8) p.set(0, 0, 1);
  p.normalize();
  outMid.copy(a).addScaledVector(dir, l1 * cosA).addScaledVector(p, l1 * sinA);
}

function placeLimb(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  m.position.addVectors(a, b).multiplyScalar(0.5);
  _c.subVectors(b, a).normalize();
  m.quaternion.setFromUnitVectors(UP, _c);
}

function skiGeometry(): THREE.BufferGeometry {
  // a twin-tip ski with rocker, built as an extruded strip
  const len = 1.74;
  const segs = 28;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = -len / 2 + len * t;
    let y = 0;
    if (z > 0.62) y = Math.pow((z - 0.62) / 0.25, 2) * 0.075;
    if (z < -0.62) y = Math.pow((-0.62 - z) / 0.25, 2) * 0.06;
    const w = 0.048 + 0.006 * Math.abs(z) / 0.87 * (Math.abs(z) > 0.75 ? 0.4 : 1);
    for (const [x, yy] of [[w, y + 0.022], [-w, y + 0.022], [w, y], [-w, y]] as const) {
      pos.push(x, yy, z);
    }
    uv.push(1, t, 0, t, 1, t, 0, t);
    if (i < segs) {
      const a = i * 4;
      const b = a + 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1); // top
      idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2); // base
      idx.push(a, a + 2, b, a + 2, b + 2, b); // side
      idx.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3); // side
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

interface GrabPose {
  footY: number;
  footZ: number;
  footX: number;
  skiPitch: number;
  skiYaw: number;
  hands: ({ ski: 0 | 1; z: number; side: number } | null)[]; // [left hand, right hand]
  bend: number;
}

const GRAB_POSES: Record<GrabType, GrabPose> = {
  mute: { footY: 0.56, footZ: 0.02, footX: 0.02, skiPitch: -0.15, skiYaw: 0.25, hands: [{ ski: 1, z: 0.28, side: -1 }, null], bend: 0.55 },
  japan: { footY: 0.62, footZ: -0.22, footX: -0.03, skiPitch: 0.55, skiYaw: -0.35, hands: [null, { ski: 0, z: 0.32, side: -1 }], bend: 0.6 },
  tail: { footY: 0.5, footZ: -0.05, footX: 0.01, skiPitch: 0.75, skiYaw: 0.05, hands: [null, { ski: 1, z: -0.6, side: 0 }], bend: 0.5 },
  safety: { footY: 0.56, footZ: 0.0, footX: 0.02, skiPitch: 0.05, skiYaw: 0.1, hands: [null, { ski: 1, z: 0.05, side: 1 }], bend: 0.6 },
  truck: { footY: 0.62, footZ: 0.1, footX: 0.0, skiPitch: -0.25, skiYaw: 0, hands: [{ ski: 0, z: 0.32, side: 1 }, { ski: 1, z: 0.32, side: 1 }], bend: 0.7 },
  blunt: { footY: 0.55, footZ: -0.18, footX: 0.0, skiPitch: 1.1, skiYaw: 0.1, hands: [null, { ski: 1, z: -0.8, side: 0 }], bend: 0.45 },
};

export class SkierModel {
  root = new THREE.Group();
  private body = new THREE.Group(); // lean / sideways offset
  private mats: Record<string, THREE.MeshStandardMaterial> = {};
  private parts: Record<string, THREE.Mesh> = {};
  private skis: THREE.Mesh[] = [];
  private skiMat: THREE.MeshStandardMaterial;
  private poles: THREE.Mesh[] = [];
  private tag: THREE.Sprite | null = null;
  private bubble: THREE.Sprite | null = null;
  private bubbleLife = 0;
  // smoothed pose
  private sm = { hipY: 0.92, pitch: 0.2, grab: 0, crouch: 0, butter: 0, lean: 0, side: 0, crash: 0, rail: 0, tuck: 0, comp: 0, wind: 0, brake: 0 };
  private curGrab: GrabType | null = null;
  private outfit: Outfit;

  constructor(outfit: Outfit = DEFAULT_OUTFIT, castShadow = true) {
    this.outfit = { ...outfit };
    this.root.add(this.body);
    const m = (c: string, rough = 0.75, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
    this.mats.jacket = m(outfit.jacket, 0.7);
    this.mats.accent = m(outfit.jacketAccent, 0.7);
    this.mats.pants = m(outfit.pants, 0.85);
    this.mats.helmet = m(outfit.helmet, 0.35, 0.1);
    this.mats.goggles = new THREE.MeshStandardMaterial({ color: outfit.goggles, roughness: 0.08, metalness: 0.85, emissive: new THREE.Color(outfit.goggles).multiplyScalar(0.18) });
    this.mats.frame = m('#111318', 0.5);
    this.mats.gloves = m(outfit.gloves, 0.8);
    this.mats.boots = m('#20242c', 0.4, 0.2);
    this.mats.face = m('#1a1c22', 0.9);
    this.mats.poles = m(outfit.poles, 0.3, 0.8);
    this.skiMat = new THREE.MeshStandardMaterial({ map: skiTopsheet(outfit.skiBase, outfit.skiAccent, outfit.skiPattern), roughness: 0.35, metalness: 0.15 });

    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);
    const add = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow;
      this.parts[name] = mesh;
      this.body.add(mesh);
      return mesh;
    };
    add('torso', cap(0.165, 0.3), this.mats.jacket).scale.set(1.12, 1, 0.78);
    add('stripe', new THREE.CylinderGeometry(0.188, 0.188, 0.07, 16, 1, true), this.mats.accent).scale.set(1.12, 1, 0.78);
    add('hips', new THREE.SphereGeometry(0.17, 12, 10), this.mats.pants).scale.set(1.1, 0.8, 0.8);
    add('neck', new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), this.mats.face);
    add('helmet', new THREE.SphereGeometry(0.142, 18, 14), this.mats.helmet).scale.set(1, 0.95, 1.1);
    add('goggle', new THREE.CylinderGeometry(0.146, 0.146, 0.075, 18, 1, true, -1.25, 2.5), this.mats.goggles);
    add('goggleBand', new THREE.CylinderGeometry(0.144, 0.144, 0.04, 18, 1, true), this.mats.frame);
    for (const s of ['L', 'R']) {
      add('thigh' + s, cap(0.085, 0.3), this.mats.pants);
      add('shin' + s, cap(0.075, 0.3), this.mats.pants);
      add('boot' + s, new THREE.BoxGeometry(0.13, 0.22, 0.3), this.mats.boots);
      add('uarm' + s, cap(0.062, 0.18), this.mats.jacket);
      add('farm' + s, cap(0.055, 0.17), this.mats.jacket);
      add('hand' + s, new THREE.SphereGeometry(0.062, 10, 8), this.mats.gloves);
    }
    const skiGeo = skiGeometry();
    for (let i = 0; i < 2; i++) {
      const ski = new THREE.Mesh(skiGeo, this.skiMat);
      ski.castShadow = castShadow;
      this.body.add(ski);
      this.skis.push(ski);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 1.15, 6), this.mats.poles);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 10), this.mats.frame);
      basket.position.y = -0.5;
      pole.add(basket);
      pole.castShadow = castShadow;
      this.body.add(pole);
      this.poles.push(pole);
    }
  }

  setOutfit(o: Outfit) {
    this.outfit = { ...o };
    this.mats.jacket.color.set(o.jacket);
    this.mats.accent.color.set(o.jacketAccent);
    this.mats.pants.color.set(o.pants);
    this.mats.helmet.color.set(o.helmet);
    this.mats.goggles.color.set(o.goggles);
    this.mats.goggles.emissive.set(o.goggles).multiplyScalar(0.18);
    this.mats.gloves.color.set(o.gloves);
    this.mats.poles.color.set(o.poles);
    this.skiMat.map?.dispose();
    this.skiMat.map = skiTopsheet(o.skiBase, o.skiAccent, o.skiPattern);
    this.skiMat.needsUpdate = true;
  }

  getOutfit(): Outfit {
    return this.outfit;
  }

  setNameTag(name: string | null, color = '#ffffff') {
    if (this.tag) {
      this.root.remove(this.tag);
      (this.tag.material as THREE.SpriteMaterial).map?.dispose();
      this.tag.material.dispose();
      this.tag = null;
    }
    if (!name) return;
    const { tex, aspect } = nameTagTexture(name, color);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(0.42 * aspect, 0.42, 1);
    sp.position.set(0, 2.35, 0);
    sp.renderOrder = 10;
    this.root.add(sp);
    this.tag = sp;
  }

  /** A short-lived label above the rider (used for other players' tricks). */
  showBubble(text: string, color = '#ffe27a') {
    this.clearBubble();
    const { tex, aspect } = nameTagTexture(text, color);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(0.5 * aspect, 0.5, 1);
    sp.renderOrder = 11;
    this.root.add(sp);
    this.bubble = sp;
    this.bubbleLife = 2.6;
  }

  private clearBubble() {
    if (!this.bubble) return;
    this.root.remove(this.bubble);
    (this.bubble.material as THREE.SpriteMaterial).map?.dispose();
    this.bubble.material.dispose();
    this.bubble = null;
  }

  /** Apply a pose. `q` is the body orientation from physics. */
  update(dt: number, pose: PoseState, pos: THREE.Vector3, q: THREE.Quaternion) {
    this.root.position.copy(pos);
    this.root.quaternion.copy(q);
    if (this.tag || this.bubble) {
      // labels stay upright above the rider whatever the body is doing
      _labelQ.copy(q).invert();
      this.tag?.position.set(0, 2.35, 0).applyQuaternion(_labelQ);
      if (this.bubble) {
        this.bubbleLife -= dt;
        const rise = (2.6 - this.bubbleLife) * 0.25;
        this.bubble.position.set(0, 2.9 + rise, 0).applyQuaternion(_labelQ);
        (this.bubble.material as THREE.SpriteMaterial).opacity = Math.min(1, this.bubbleLife / 0.6);
        if (this.bubbleLife <= 0) this.clearBubble();
      }
    }
    const sm = this.sm;
    const k = (rate: number) => 1 - Math.exp(-rate * dt);
    const grabOn = pose.grab ? pose.grabBlend : 0;
    if (pose.grab) this.curGrab = pose.grab;
    const air = pose.mode === 'air';
    const sit = pose.mode === 'sit';
    sm.crouch += (pose.crouch - sm.crouch) * k(10);
    sm.tuck += (pose.tuck - sm.tuck) * k(6);
    sm.comp += (pose.compression - sm.comp) * k(18);
    sm.grab += (grabOn - sm.grab) * k(14);
    sm.butter += (pose.butterPress - sm.butter) * k(10);
    sm.lean += (pose.lean - sm.lean) * k(10);
    sm.crash += (pose.crash - sm.crash) * k(8);
    sm.rail += ((pose.mode === 'rail' ? 1 : 0) - sm.rail) * k(10);
    sm.wind += (pose.wind - sm.wind) * k(8);
    sm.brake += (pose.braking - sm.brake) * k(8);

    // whole-body offsets: lean into turns (the upper body inclines; the skis stay on the snow
    // and roll onto their edges), butter press (pivoting on the nose or tail that is in the
    // snow, so the other end lifts), hockey-stop rotation
    const brakeYaw = sm.brake * 1.05 * (pose.switchStance ? -1 : 1);
    const butterPitch = sm.butter * 0.3;
    const contactZ = 0.68 * Math.sign(sm.butter);
    this.body.rotation.set(butterPitch, brakeYaw, -sm.lean, 'YXZ');
    this.body.position.set(0, contactZ * Math.sin(butterPitch), contactZ * (1 - Math.cos(butterPitch)));
    this.body.updateMatrix();
    _bodyQi.copy(this.body.quaternion).invert();
    _noLeanQ.setFromEuler(_e.set(butterPitch, brakeYaw, 0, 'YXZ'));
    // root -> world, to keep the skis out of the drawn snow
    this.root.updateMatrix();
    _m.copy(this.root.matrix);
    if (this.root.parent) _m.premultiply(this.root.parent.matrixWorld);
    _rootQi.copy(this.root.quaternion).invert();
    const edge = -sm.lean * 0.8;
    const touchSnow = !sit && pose.mode !== 'rail';

    const crouch = Math.min(1, sm.crouch + sm.comp * 0.7);
    const tuckIn = Math.max(0, sm.tuck);
    const openOut = Math.max(0, -sm.tuck);
    let hipY = 0.93 - 0.3 * crouch - 0.16 * tuckIn;
    let pitch = 0.16 + 0.5 * crouch + 0.55 * tuckIn - 0.12 * openOut;
    const gp = this.curGrab ? GRAB_POSES[this.curGrab] : null;
    const g = gp ? sm.grab : 0;
    if (gp) {
      pitch += gp.bend * g;
      hipY -= 0.05 * g;
    }
    if (sit) {
      hipY = 0;
      pitch = 0.1;
    }
    if (sm.crash > 0) {
      hipY = THREE.MathUtils.lerp(hipY, 0.55, sm.crash);
      pitch = THREE.MathUtils.lerp(pitch, -0.4, sm.crash);
    }
    sm.hipY += (hipY - sm.hipY) * k(16);
    sm.pitch += (pitch - sm.pitch) * k(12);

    const pelvis = _d.set(0, sm.hipY, -0.06 * crouch - (sit ? 0.15 : 0));
    // torso frame
    const twist = -brakeYaw * 0.75 + sm.wind * 0.45 + (pose.mode === 'rail' ? pose.railBalance * 0.15 : 0);
    const side = (pose.mode === 'rail' ? pose.railBalance * 0.35 : 0) + (gp && g ? (gp.hands[1] ? -0.15 : 0.15) * g : 0);
    _e.set(sm.pitch, twist, side, 'YXZ');
    const torsoQ = new THREE.Quaternion().setFromEuler(_e);
    const chest = pelvis.clone().add(new THREE.Vector3(0, 0.5, 0).applyQuaternion(torsoQ));
    const P = this.parts;
    P.hips.position.copy(pelvis);
    P.hips.quaternion.copy(torsoQ);
    P.torso.position.copy(pelvis).add(new THREE.Vector3(0, 0.27, 0).applyQuaternion(torsoQ));
    P.torso.quaternion.copy(torsoQ);
    P.stripe.position.copy(pelvis).add(new THREE.Vector3(0, 0.36, 0).applyQuaternion(torsoQ));
    P.stripe.quaternion.copy(torsoQ);
    const headQ = torsoQ.clone().multiply(_q.setFromEuler(_e.set(-sm.pitch * 0.75, 0, 0)));
    const neck = chest.clone().add(new THREE.Vector3(0, 0.05, 0.02).applyQuaternion(torsoQ));
    P.neck.position.copy(neck);
    P.neck.quaternion.copy(torsoQ);
    const head = neck.clone().add(new THREE.Vector3(0, 0.17, 0.03).applyQuaternion(headQ));
    P.helmet.position.copy(head);
    P.helmet.quaternion.copy(headQ);
    P.goggle.position.copy(head).add(new THREE.Vector3(0, -0.015, 0.0).applyQuaternion(headQ));
    P.goggle.quaternion.copy(headQ).multiply(_q.setFromAxisAngle(UP, Math.PI / 2));
    P.goggleBand.position.copy(P.goggle.position);
    P.goggleBand.quaternion.copy(headQ);

    // ---- legs & skis
    const feet: THREE.Vector3[] = [];
    const skiQs: THREE.Quaternion[] = [];
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1; // 0 = left (+x), 1 = right
      const foot = new THREE.Vector3(s * 0.12, 0.155, 0);
      let skiPitch = 0;
      let skiYaw = 0;
      if (gp && g > 0) {
        foot.y += (gp.footY - 0.155) * g;
        foot.z += gp.footZ * g;
        foot.x -= s * gp.footX * g;
        skiPitch = gp.skiPitch * g;
        skiYaw = gp.skiYaw * g * s;
      } else if (air) {
        foot.y += 0.12 * crouch;
      }
      if (sit) {
        foot.set(s * 0.13, -0.45, 0.42);
        skiPitch = 0.35;
      }
      if (sm.crash > 0) {
        foot.x += s * 0.25 * sm.crash;
        foot.z += (i === 0 ? 0.3 : -0.25) * sm.crash;
        skiYaw += s * 0.6 * sm.crash;
      }
      // place foot and ski in the rider's (unleaned) frame: on the snow, tilted onto the edge
      const skiQ = new THREE.Quaternion().setFromEuler(_e.set(skiPitch, skiYaw, edge, 'YXZ')).premultiply(_noLeanQ);
      foot.applyQuaternion(_noLeanQ).add(this.body.position);
      if (touchSnow) {
        // lift the foot until no part of the ski base is under the snow (tips, tails and edges)
        let lift = 0;
        for (const c of SKI_CONTACT) {
          _p.set(c[0], c[1], c[2]).add(SKI_OFFSET).applyQuaternion(skiQ).add(foot).applyMatrix4(_m);
          const under = drawnSnowHeight(_p.x, _p.z) - _p.y;
          if (under > lift) lift = under;
        }
        if (lift > 0) foot.add(_p.set(0, Math.min(lift, 0.6), 0).applyQuaternion(_rootQi));
      }
      // back into the body's frame, which carries the lean
      foot.sub(this.body.position).applyQuaternion(_bodyQi);
      skiQ.premultiply(_bodyQi);
      feet.push(foot);
      skiQs.push(skiQ);
      const hip = pelvis.clone().add(new THREE.Vector3(s * 0.1, -0.06, 0).applyQuaternion(torsoQ));
      const knee = new THREE.Vector3();
      const ankle = new THREE.Vector3();
      const pole = new THREE.Vector3(s * 0.15, 0, 1).applyQuaternion(skiQs[i]);
      solveIK(hip, foot, 0.44, 0.44, pole, knee, ankle);
      placeLimb(P['thigh' + (i === 0 ? 'L' : 'R')], hip, knee);
      placeLimb(P['shin' + (i === 0 ? 'L' : 'R')], knee, ankle);
      const boot = P['boot' + (i === 0 ? 'L' : 'R')];
      boot.position.copy(ankle).add(new THREE.Vector3(0, -0.04, 0.02).applyQuaternion(skiQs[i]));
      boot.quaternion.copy(skiQs[i]);
      const ski = this.skis[i];
      ski.position.copy(ankle).add(_p.copy(SKI_OFFSET).applyQuaternion(skiQs[i]));
      ski.quaternion.copy(skiQs[i]);
    }

    // ---- arms
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const sh = chest.clone().add(new THREE.Vector3(s * 0.2, -0.05, 0).applyQuaternion(torsoQ));
      let hand = new THREE.Vector3(s * 0.34, sm.hipY + 0.12, 0.32);
      if (air) hand.lerp(new THREE.Vector3(s * 0.45, sm.hipY + 0.28, 0.2), 0.6);
      if (tuckIn > 0.05) hand.lerp(new THREE.Vector3(s * 0.13, sm.hipY + 0.32, 0.52), tuckIn);
      // opened out against a rotation: arms wide
      if (openOut > 0.05) hand.lerp(new THREE.Vector3(s * 0.72, chest.y + 0.05, 0.02), openOut * 0.9);
      if (sm.rail > 0.01) hand.lerp(new THREE.Vector3(s * 0.7, chest.y - 0.05 + s * pose.railBalance * 0.25, 0.08), sm.rail);
      if (sm.brake > 0.05) hand.lerp(new THREE.Vector3(s * 0.4, sm.hipY + 0.2, 0.35).applyAxisAngle(UP, -brakeYaw * 0.75), sm.brake);
      if (sit) hand.set(s * 0.25, 0.15, 0.3);
      // grab: put the hand on the ski
      const gh = gp ? gp.hands[i] : null;
      if (gh && g > 0) {
        const skiIdx = gh.ski;
        const sq = skiQs[skiIdx];
        const sideSign = skiIdx === 0 ? 1 : -1;
        const local = new THREE.Vector3(gh.side * sideSign * 0.06, 0.03, gh.z).applyQuaternion(sq);
        const target = feet[skiIdx].clone().add(new THREE.Vector3(0, -0.13, 0).applyQuaternion(sq)).add(local);
        hand.lerp(target, g);
      }
      if (sm.crash > 0) hand.lerp(new THREE.Vector3(s * 0.75, chest.y + 0.3, -0.1), sm.crash);
      const elbow = new THREE.Vector3();
      const wrist = new THREE.Vector3();
      solveIK(sh, hand, 0.29, 0.27, new THREE.Vector3(s * 0.8, -0.3, -0.6), elbow, wrist);
      const L = i === 0 ? 'L' : 'R';
      placeLimb(P['uarm' + L], sh, elbow);
      placeLimb(P['farm' + L], elbow, wrist);
      P['hand' + L].position.copy(wrist);
      // poles hang from the hands
      const pole = this.poles[i];
      let pdir = new THREE.Vector3(s * 0.08, -0.82, -0.56);
      if (sm.tuck > 0.3) pdir.lerp(new THREE.Vector3(s * 0.1, -0.1, -1), sm.tuck);
      if (air || (gh && g > 0)) pdir.lerp(new THREE.Vector3(s * 0.35, -0.45, -0.8), 0.7);
      if (sit) pdir.set(s * 0.1, -0.9, 0.3);
      pdir.normalize();
      pole.quaternion.setFromUnitVectors(UP, pdir.clone().negate());
      pole.position.copy(wrist).addScaledVector(pdir, 0.5);
    }
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    Object.values(this.mats).forEach((m) => m.dispose());
    this.skiMat.map?.dispose();
    this.skiMat.dispose();
    this.setNameTag(null);
    this.clearBubble();
  }
}

const _labelQ = new THREE.Quaternion();
