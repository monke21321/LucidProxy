// Skier physics: momentum-based carving, skidding, jump charging, airborne
// rotation with momentum, landing evaluation, rail grinding with balance,
// butters and crashes. Pure simulation (no rendering), deterministic for a
// given input sequence, stepped at a fixed rate.

import { Vector3, Quaternion, Euler, Matrix4 } from 'three';
import {
  GRAVITY,
  SNOW_FRICTION,
  DRAG_STAND,
  DRAG_TUCK,
  DRAG_AIR,
  BRAKE_DECEL,
  CARVE_GRIP,
  SKID_FRICTION,
  STEER_RATE_LOW,
  STEER_RATE_HIGH,
  POP_MIN,
  POP_MAX,
  CHARGE_TIME,
  SPIN_MAX,
  FLIP_MAX,
  ROLL_MAX,
  SPIN_ACCEL,
  FLIP_ACCEL,
  ROLL_ACCEL,
  SPIN_DAMP,
  FLIP_DAMP,
  ROLL_DAMP,
  SPIN_BRAKE,
  FLIP_BRAKE,
  ROLL_BRAKE,
  SETTLE_RESP,
  SETTLE_LATE,
  RAIL_FRICTION,
  BOX_FRICTION,
  CRASH_IMPACT,
  HARD_IMPACT,
} from './constants';
import {
  groundHeight,
  groundNormal,
  rampAt,
  railsNear,
  closestOnRail,
  railPointAt,
  treeCollision,
  respawnPoint,
  spawnPoint,
  type RailFeature,
  type RailHit,
  type RampFeature,
} from '../world/course';
import { WORLD, centerX, halfWidth } from '../world/terrain';
import { clamp } from '../world/noise';

export type SkierMode = 'ground' | 'air' | 'rail' | 'crashed' | 'frozen';
export type GrabType = 'mute' | 'japan' | 'tail' | 'safety' | 'truck' | 'blunt';

export const GRAB_NAMES: Record<GrabType, string> = {
  mute: 'Mute',
  japan: 'Japan',
  tail: 'Tail',
  safety: 'Safety',
  truck: 'Truck Driver',
  blunt: 'Blunt',
};

export interface SkierInput {
  steer: number; // -1 left .. +1 right
  pitch: number; // +1 forward (W) .. -1 back (S)
  roll: number; // -1 left .. +1 right (arrow keys)
  lean: number; // +1 up arrow (nose) .. -1 down arrow (tail)
  jump: boolean;
  grab: GrabType | null;
}

export function emptyInput(): SkierInput {
  return { steer: 0, pitch: 0, roll: 0, lean: 0, jump: false, grab: null };
}

export interface SkiStats {
  speed: number;
  spin: number;
  flip: number;
  rail: number;
  landing: number;
  pop: number;
}

export const DEFAULT_STATS: SkiStats = { speed: 1, spin: 1, flip: 1, rail: 1, landing: 1, pop: 1 };

export type LandingQuality = 'perfect' | 'clean' | 'sketchy';

export interface TakeoffInfo {
  fromRail: boolean;
  popped: boolean;
  perfectPop: boolean;
  switchStance: boolean;
  sideways: boolean;
  ramp: RampFeature | null;
}

export interface LandingInfo {
  quality: LandingQuality;
  upErr: number;
  yawErr: number;
  impact: number;
  airTime: number;
  switchLanding: boolean;
  lateGrab: boolean;
  small: boolean;
}

export interface RailStartInfo {
  rail: RailFeature;
  sideways: boolean;
  spinOnDeg: number;
  switchStance: boolean;
  fromAir: boolean;
}

export interface RailEndInfo {
  rail: RailFeature;
  distance: number;
  time: number;
  maxBalance: number;
  fell: boolean;
  popped: boolean;
  sideways: boolean;
  switchUps: number;
}

export interface ButterInfo {
  time: number;
  spinDeg: number;
  press: 'nose' | 'tail';
  aligned: boolean;
}

export interface SkierObserver {
  onTakeoff?(s: Skier, info: TakeoffInfo): void;
  onAirStep?(s: Skier, dt: number): void;
  onLand?(s: Skier, info: LandingInfo): void;
  onCrash?(s: Skier, reason: string): void;
  onRailStart?(s: Skier, info: RailStartInfo): void;
  onRailEnd?(s: Skier, info: RailEndInfo): void;
  onButterStart?(s: Skier): void;
  onButterEnd?(s: Skier, info: ButterInfo): void;
  onRespawn?(s: Skier): void;
  onFinish?(s: Skier): void;
  onPop?(s: Skier, perfect: boolean): void;
}

const Y_AXIS = new Vector3(0, 1, 0);
const TWO_PI = Math.PI * 2;

function wrapPi(a: number): number {
  a = (a + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

/** residual of angle a relative to the nearest multiple of `period` */
function residual(a: number, period: number): number {
  return a - Math.round(a / period) * period;
}

/** Angle (rad) a rotation at `rate` takes to stop under the settle's braking. */
export function settleStopAngle(rate: number, brake: number): number {
  return (rate * rate) / (2 * brake);
}

/**
 * Finishes a rotation once its key is let go. At release it picks the straight orientation
 * (a multiple of `period` from the landing attitude) nearest to where the rotation can stop,
 * then follows a braking profile into it: no reversing unless the release was only a little
 * late, and never faster than the rider was turning.
 */
class AxisSettle {
  private k: number | null = null;
  private cap = 0;

  reset() {
    this.k = null;
  }

  /** x: rotation measured from the landing attitude (rad). Returns the new rate. */
  step(x: number, r: number, period: number, brake: number, minRate: number, coast: number | null, dt: number): number {
    if (this.k === null) {
      const dir = Math.sign(r);
      // coast: how far a pre-wound rotation carries on its own; otherwise the braking distance
      const stop = x + dir * (coast ?? settleStopAngle(r, brake));
      let k = Math.round(stop / period);
      if (Math.abs(r) > 1.5 && (k * period - x) * dir < -SETTLE_LATE) k += dir;
      this.k = k;
      this.cap = Math.max(Math.abs(r), minRate);
    }
    const e = this.k * period - x;
    const want = Math.sign(e) * Math.min(Math.sqrt(2 * brake * Math.abs(e)), this.cap);
    return r + (want - r) * (1 - Math.exp(-SETTLE_RESP * dt));
  }
}

// scratch
const _n = new Vector3();
const _n2 = new Vector3();
const _vT = new Vector3();
const _s = new Vector3();
const _d = new Vector3();
const _tmp = new Vector3();
const _tmp2 = new Vector3();
const _q = new Quaternion();
const _e = new Euler(0, 0, 0, 'YXZ');
const _mat = new Matrix4();
const _railList: RailFeature[] = [];
const _hit = {} as RailHit;
const _hit2 = {} as RailHit;

export class Skier {
  pos = new Vector3();
  prevPos = new Vector3();
  vel = new Vector3();
  mode: SkierMode = 'ground';
  stats: SkiStats = { ...DEFAULT_STATS };
  observer: SkierObserver = {};

  /** ski heading (yaw) on the ground. 0 = facing +Z (downhill) */
  heading = 0;
  /** smoothed ground normal for visuals */
  normal = new Vector3(0, 1, 0);
  /** full body orientation */
  q = new Quaternion();
  switchStance = false;

  // air state (Euler accumulators: yaw about world Y, pitch about body X, roll about body Z)
  yaw = 0;
  pitch = 0;
  roll = 0;
  yawRate = 0;
  pitchRate = 0;
  rollRate = 0;
  airTime = 0;
  takeoffYaw = 0;
  takeoffPitch = 0;
  takeoffRoll = 0;
  takeoffY = 0;
  maxHeight = 0;
  fromRail = false;

  // jump charge & pre-wind
  charging = false;
  charge = 0;
  windSpin = 0;
  windFlip = 0;
  windRoll = 0;
  /** W/S held since the ground (tuck / brake): ignored for flips until it is let go and pressed again */
  private pitchLatch = 0;
  private settleSpin = new AxisSettle();
  private settleFlip = new AxisSettle();
  private settleRoll = new AxisSettle();
  /** rotation keys pressed since take-off (until then a pre-wound rotation carries on its own) */
  private airSpun = false;
  private airFlipped = false;
  private airRolled = false;
  groundTime = 0;

  // grabs
  grab: GrabType | null = null;
  grabBlend = 0;
  grabTime = 0;

  // ground feel for animation / audio
  compression = 0;
  lean = 0;
  edge = 0;
  skid = 0;
  tuck = 0;
  braking = 0;
  centripetal = 0;

  // butter
  butterPress = 0; // -1 tail .. +1 nose (smoothed)
  butterActive = false;
  butterTime = 0;
  butterSpin = 0;
  private butterDir: 'nose' | 'tail' = 'nose';

  // rail
  rail: RailFeature | null = null;
  railAlong = 0;
  railSpeed = 0;
  railTime = 0;
  railStartAlong = 0;
  railBalance = 0;
  railBalanceVel = 0;
  railMaxBalance = 0;
  railYawOffset = 0; // body yaw relative to rail direction
  railDir = new Vector3(0, 0, 1);
  railSwitchUps = 0;
  private railSeed = 1;

  // crash
  crashTime = 0;
  crashReason = '';
  private crashSpin = new Vector3();

  finished = false;
  time = 0;
  /** distance travelled this run (m) */
  distance = 0;
  topSpeed = 0;
  private slipSmooth = 0;
  private acSmooth = 0;

  constructor() {
    this.reset();
  }

  get speed(): number {
    return this.vel.length();
  }

  reset(at?: { x: number; y: number; z: number; heading: number }, speed = 0) {
    const p = at ?? spawnPoint();
    this.pos.set(p.x, p.y, p.z);
    this.prevPos.copy(this.pos);
    this.heading = p.heading;
    this.vel.set(Math.sin(p.heading) * speed, 0, Math.cos(p.heading) * speed);
    this.mode = 'ground';
    this.switchStance = false;
    this.charging = false;
    this.charge = 0;
    this.windSpin = this.windFlip = this.windRoll = 0;
    this.pitchLatch = 0;
    this.grab = null;
    this.grabBlend = 0;
    this.rail = null;
    this.butterActive = false;
    this.butterPress = 0;
    this.compression = 0;
    this.lean = 0;
    this.crashTime = 0;
    this.yawRate = this.pitchRate = this.rollRate = 0;
    groundNormal(p.x, p.z, this.normal);
    this.updateGroundOrientation(1);
  }

  newRun() {
    this.finished = false;
    this.time = 0;
    this.distance = 0;
    this.topSpeed = 0;
    this.reset();
  }

  freeze() {
    this.mode = 'frozen';
    this.vel.set(0, 0, 0);
  }

  // ------------------------------------------------------------------
  step(input: SkierInput, dt: number) {
    this.prevPos.copy(this.pos);
    this.time += dt;
    switch (this.mode) {
      case 'ground':
        this.stepGround(input, dt);
        break;
      case 'air':
        this.stepAir(input, dt);
        break;
      case 'rail':
        this.stepRail(input, dt);
        break;
      case 'crashed':
        this.stepCrashed(dt);
        break;
      case 'frozen':
        return;
    }
    if (this.mode !== 'crashed') {
      this.distance += this.pos.distanceTo(this.prevPos);
      const sp = this.speed;
      if (sp > this.topSpeed) this.topSpeed = sp;
    }
    // course boundaries
    const d = Math.abs(this.pos.x - centerX(this.pos.z));
    if (this.mode !== 'crashed' && (d > halfWidth(this.pos.z) + 150 || this.pos.z < WORLD.minZ + 10 || this.pos.z > WORLD.maxZ - 10)) {
      this.crash('Out of bounds');
    }
    if (!this.finished && this.pos.z > WORLD.finishZ && this.mode !== 'crashed') {
      this.finished = true;
      this.observer.onFinish?.(this);
    }
  }

  // ------------------------------------------------------------------
  private updateGroundOrientation(blend: number) {
    // body frame from smoothed normal + heading (+ butter press tilt)
    const up = this.normal;
    _s.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    _s.addScaledVector(up, -_s.dot(up)).normalize();
    const side = _tmp.crossVectors(up, _s).normalize(); // body +X (left)
    _mat.makeBasis(side, up, _s);
    _q.setFromRotationMatrix(_mat);
    if (blend >= 1) this.q.copy(_q);
    else this.q.slerp(_q, blend);
  }

  /** Flip input with a W/S key that is still held from the ground filtered out. */
  private flipInput(input: SkierInput): number {
    if (Math.abs(input.pitch) < 0.1) this.pitchLatch = 0;
    return this.pitchLatch !== 0 && Math.sign(input.pitch) === this.pitchLatch ? 0 : input.pitch;
  }

  private stepGround(input: SkierInput, dt: number) {
    const st = this.stats;
    this.groundTime += dt;
    groundNormal(this.pos.x, this.pos.z, _n);
    this.normal.lerp(_n, 1 - Math.exp(-14 * dt)).normalize();

    const speed = this.vel.length();

    // ---- jump charge / pre-wind
    if (Math.abs(input.pitch) > 0.5 && !this.charging && !(input.jump && this.groundTime > 0.08)) this.pitchLatch = Math.sign(input.pitch);
    const flipIn = this.flipInput(input);
    if (input.jump && this.groundTime > 0.08) {
      if (!this.charging) {
        this.charging = true;
        this.charge = 0;
      }
      this.charge = Math.min(1, this.charge + dt / CHARGE_TIME);
      const k = 1 - Math.exp(-3.2 * dt);
      this.windSpin += (-input.steer - this.windSpin) * k;
      this.windFlip += (flipIn - this.windFlip) * k;
      this.windRoll += (input.roll - this.windRoll) * k;
    } else {
      const k = Math.exp(-5 * dt);
      this.windSpin *= k;
      this.windFlip *= k;
      this.windRoll *= k;
    }
    const released = this.charging && !input.jump;

    // ---- butter (nose / tail press via arrows)
    const pressIn = this.charging ? 0 : input.lean;
    this.butterPress += (pressIn - this.butterPress) * (1 - Math.exp(-10 * dt));
    const wantButter = Math.abs(input.lean) > 0.5 && speed > 1.5 && !this.charging;
    if (wantButter && !this.butterActive) {
      this.butterActive = true;
      this.butterTime = 0;
      this.butterSpin = 0;
      this.butterDir = input.lean > 0 ? 'nose' : 'tail';
      this.observer.onButterStart?.(this);
    } else if (!wantButter && this.butterActive) {
      this.endButter();
    }

    // ---- steering
    const tucking = input.pitch > 0.5 && !this.charging && !this.butterActive;
    const braking = input.pitch < -0.5 && !this.charging && !this.butterActive;
    this.tuck += ((tucking ? 1 : 0) - this.tuck) * (1 - Math.exp(-6 * dt));
    this.braking += ((braking ? 1 : 0) - this.braking) * (1 - Math.exp(-8 * dt));
    let steerRate = STEER_RATE_LOW + (STEER_RATE_HIGH - STEER_RATE_LOW) * clamp(speed / 24, 0, 1);
    if (this.charging) steerRate *= 0.22;
    if (tucking) steerRate *= 0.7;
    if (braking) steerRate *= 1.4;
    if (this.butterActive) {
      steerRate = 5.2;
      this.butterTime += dt;
    }
    const dHeading = -input.steer * steerRate * dt;
    this.heading += dHeading;
    if (this.butterActive) this.butterSpin += dHeading;

    // ---- tangent-space velocity
    const n = this.normal.dot(_n) > 0.9 ? _n : this.normal;
    const vn = this.vel.dot(n);
    _vT.copy(this.vel).addScaledVector(n, -vn);
    _s.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    _s.addScaledVector(n, -_s.dot(n)).normalize();

    let sp = _vT.length();
    if (sp > 0.3) {
      const along = _vT.dot(_s) / sp;
      if (this.switchStance && along > 0.25) this.switchStance = false;
      else if (!this.switchStance && along < -0.25) this.switchStance = true;
    }
    _d.copy(_s).multiplyScalar(this.switchStance ? -1 : 1);

    // gravity: along-ski component always, lateral component resisted by the edge
    _tmp.set(0, -GRAVITY, 0);
    _tmp.addScaledVector(n, -_tmp.dot(n)); // tangential gravity
    const gAlong = _tmp.dot(_d);
    _tmp2.copy(_d).multiplyScalar(gAlong);
    _tmp.sub(_tmp2); // lateral gravity
    const edgeHold = this.butterActive ? 0.4 : braking ? 0.7 : 1 - clamp(this.slipSmooth * 1.5, 0, 0.6);
    _vT.addScaledVector(_tmp2, dt);
    _vT.addScaledVector(_tmp, dt * (1 - edgeHold));

    // carving: rotate velocity toward the ski direction, limited by grip
    sp = _vT.length();
    let slip = 0;
    if (sp > 0.05) {
      _tmp.crossVectors(_vT, _d);
      const sinB = _tmp.dot(n) / sp;
      const cosB = _vT.dot(_d) / sp;
      const beta = Math.atan2(sinB, cosB);
      let grip = CARVE_GRIP * (braking ? 1.5 : 1);
      if (this.butterActive) grip = 2.5; // skis pivot freely while pressing
      const maxTurn = (grip * dt) / Math.max(sp, 2.5);
      const turn = clamp(beta, -maxTurn, maxTurn);
      _q.setFromAxisAngle(n, turn);
      _vT.applyQuaternion(_q);
      slip = Math.abs(beta - turn);
      const skidDecel = SKID_FRICTION * GRAVITY * Math.sin(Math.min(slip, Math.PI / 2)) * (this.butterActive ? 0.25 : 1);
      sp = Math.max(0, sp - skidDecel * dt);
      // lateral speed bleeds when sliding sideways
      _vT.setLength(sp);
      this.edge = clamp(Math.abs(turn) / dt / 2.2, 0, 1);
      this.centripetal = (turn / dt) * sp;
    } else {
      this.edge = 0;
      this.centripetal = 0;
    }
    this.slipSmooth += (slip - this.slipSmooth) * (1 - Math.exp(-10 * dt));

    // friction + drag
    const drag = (DRAG_STAND + (DRAG_TUCK - DRAG_STAND) * this.tuck) / st.speed;
    let decel = SNOW_FRICTION * GRAVITY * Math.max(0.2, n.y) + drag * sp * sp;
    if (braking) decel += BRAKE_DECEL;
    if (sp > 0) {
      const ns = Math.max(0, sp - decel * dt);
      _vT.multiplyScalar(sp > 1e-6 ? ns / sp : 0);
      sp = ns;
    }
    // skating push on flats
    if (tucking && sp < 6) {
      _vT.addScaledVector(_d, 2.4 * dt);
      sp = _vT.length();
    }

    // skid indicator for spray/sound
    this.skid += (clamp(Math.sin(Math.min(slip * 3, Math.PI / 2)) + this.braking * 0.8, 0, 1) - this.skid) * (1 - Math.exp(-12 * dt));
    const latAcc = this.centripetal;
    this.lean += (Math.atan2(latAcc, GRAVITY) * 0.9 - this.lean) * (1 - Math.exp(-9 * dt));
    this.compression *= Math.exp(-5 * dt);

    this.vel.copy(_vT);

    // ---- pop
    if (released) {
      this.charging = false;
      this.doPop(n, false);
      return;
    }

    // ---- integrate & follow the ground
    const oldY = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    const h = groundHeight(this.pos.x, this.pos.z);
    const gap = this.pos.y - h;
    const stick = 0.035 + 0.0012 * sp;

    // centripetal launch criterion over convex terrain
    groundNormal(this.pos.x, this.pos.z, _n2);
    _tmp.subVectors(_n2, _n);
    const convex = sp > 0.5 ? (_tmp.dot(this.vel) / sp) / Math.max(sp * dt, 1e-4) : 0; // curvature (1/m), + = convex
    const ac = clamp(convex * sp * sp, -60, 40);
    this.acSmooth += (ac - this.acSmooth) * 0.25;

    const onRampRec = rampAt(this.prevPos.x, this.prevPos.z);

    const curvatureLaunch = this.acSmooth > GRAVITY * _n.y * 1.04 && sp > 6 && this.groundTime > 0.15;
    if (gap > stick || curvatureLaunch) {
      // the ground falls away: we are airborne
      const fromLip = !!onRampRec && onRampRec.s > onRampRec.ramp.Lt - 1.5;
      this.enterAir(false, false, fromLip ? onRampRec!.ramp : null);
      if (this.charging && fromLip) {
        // held the pop through the lip: auto-pop, late timing
        this.charging = false;
        this.applyPopImpulse(_n, 0.72, false);
      }
      return;
    }
    if (gap < -0.9 && this.prevPos.distanceTo(this.pos) < 1) {
      this.pos.y = oldY;
      this.crash('Hit a wall');
      return;
    }
    this.pos.y = h;
    // re-project velocity onto the new tangent plane, preserving speed (continuous contact)
    const vlen = this.vel.length();
    this.vel.addScaledVector(_n2, -this.vel.dot(_n2));
    if (this.vel.lengthSq() > 1e-8) this.vel.setLength(vlen);
    if (this.acSmooth < -6) this.compression = Math.max(this.compression, clamp(-this.acSmooth / 30, 0, 0.6));

    // rails / boxes from the ground (ride-on boxes)
    if (this.tryRailCapture(false)) return;
    if (this.checkObstacles()) return;

    this.updateGroundOrientation(1 - Math.exp(-20 * dt));
    this.yaw = this.heading;
  }

  private endButter() {
    if (!this.butterActive) return;
    this.butterActive = false;
    const sp = this.vel.length();
    const travelYaw = Math.atan2(this.vel.x, this.vel.z);
    const rel = Math.abs(residual(wrapPi(this.heading - travelYaw), Math.PI));
    const aligned = rel < (35 * Math.PI) / 180 || sp < 1;
    this.observer.onButterEnd?.(this, {
      time: this.butterTime,
      spinDeg: (this.butterSpin * 180) / Math.PI,
      press: this.butterDir,
      aligned,
    });
  }

  private doPop(n: Vector3, auto: boolean) {
    // perfect pop: released just before the lip of a kicker
    let perfect = false;
    const rec = rampAt(this.pos.x, this.pos.z);
    const sp = this.vel.length();
    if (rec && rec.ramp.kind !== 'onramp') {
      const distToLip = rec.ramp.Lt - rec.s;
      if (distToLip >= -0.2 && distToLip <= Math.max(1.2, sp * 0.16)) perfect = true;
    }
    const strength = (perfect ? 1.12 : 1) * (auto ? 0.72 : 1);
    this.enterAir(true, perfect, rec ? rec.ramp : null);
    this.applyPopImpulse(n, strength, perfect);
  }

  private applyPopImpulse(n: Vector3, strength: number, perfect: boolean) {
    const pop = (POP_MIN + (POP_MAX - POP_MIN) * this.charge) * strength * this.stats.pop;
    _tmp.copy(n).multiplyScalar(0.8).add(Y_AXIS.clone().multiplyScalar(0.2)).normalize();
    this.vel.addScaledVector(_tmp, pop);
    this.pos.addScaledVector(_tmp, 0.02);
    this.charge = 0;
    this.observer.onPop?.(this, perfect);
  }

  private enterAir(popped: boolean, perfectPop: boolean, ramp: RampFeature | null) {
    if (this.butterActive) this.endButter();
    const wasRail = this.mode === 'rail';
    this.mode = 'air';
    this.acSmooth = 0;
    this.airTime = 0;
    this.groundTime = 0;
    this.charging = false;
    // initialise Euler accumulators from the current body orientation
    _e.setFromQuaternion(this.q, 'YXZ');
    this.yaw = _e.y;
    this.pitch = _e.x;
    this.roll = _e.z;
    if (!wasRail) {
      // keep yaw continuous with the heading
      this.yaw = this.heading + wrapPi(_e.y - this.heading);
    }
    this.takeoffYaw = this.yaw;
    this.takeoffPitch = this.pitch;
    this.takeoffRoll = this.roll;
    this.takeoffY = this.pos.y;
    this.maxHeight = 0;
    this.fromRail = wasRail;
    // pre-wound rotation becomes the initial angular velocity
    this.yawRate = this.windSpin * SPIN_MAX * 0.78 * this.stats.spin;
    this.pitchRate = this.windFlip * FLIP_MAX * 0.6 * this.stats.flip;
    this.rollRate = this.windRoll * ROLL_MAX * 0.6;
    this.windSpin = this.windFlip = this.windRoll = 0;
    this.settleSpin.reset();
    this.settleFlip.reset();
    this.settleRoll.reset();
    this.airSpun = this.airFlipped = this.airRolled = false;
    const travelYaw = Math.atan2(this.vel.x, this.vel.z);
    const rel = wrapPi(this.yaw - travelYaw);
    const sideways = Math.abs(Math.abs(rel) - Math.PI / 2) < Math.PI / 4;
    this.observer.onTakeoff?.(this, {
      fromRail: wasRail,
      popped,
      perfectPop,
      switchStance: Math.abs(rel) > Math.PI / 2,
      sideways,
      ramp,
    });
  }

  // ------------------------------------------------------------------
  private stepAir(input: SkierInput, dt: number) {
    const st = this.stats;
    this.airTime += dt;
    // ballistic flight with drag
    const sp = this.vel.length();
    this.vel.y -= GRAVITY * dt;
    this.vel.addScaledVector(this.vel, -DRAG_AIR * sp * dt);
    this.pos.addScaledVector(this.vel, dt);

    // grabs
    const grabIn = input.grab;
    if (grabIn !== this.grab) {
      this.grab = grabIn;
      this.grabTime = 0;
    }
    if (this.grab) this.grabTime += dt;
    this.grabBlend += ((this.grab ? 1 : 0) - this.grabBlend) * (1 - Math.exp(-11 * dt));
    const tight = this.grab ? 1.1 : 1;

    // rotation with momentum
    const spinIn = -input.steer;
    const flipIn = this.flipInput(input);
    const rollIn = input.roll;
    if (Math.abs(spinIn) > 0.1) {
      const target = spinIn * SPIN_MAX * st.spin * tight;
      // don't slow a faster pre-wound spin in the same direction
      if (!(Math.sign(target) === Math.sign(this.yawRate) && Math.abs(this.yawRate) > Math.abs(target))) {
        this.yawRate += (target - this.yawRate) * (1 - Math.exp(-SPIN_ACCEL * dt));
      }
    }
    if (Math.abs(flipIn) > 0.1) {
      const target = flipIn * FLIP_MAX * st.flip * tight;
      if (!(Math.sign(target) === Math.sign(this.pitchRate) && Math.abs(this.pitchRate) > Math.abs(target))) {
        this.pitchRate += (target - this.pitchRate) * (1 - Math.exp(-FLIP_ACCEL * dt));
      }
    }
    if (Math.abs(rollIn) > 0.1) {
      const target = rollIn * ROLL_MAX * tight;
      if (!(Math.sign(target) === Math.sign(this.rollRate) && Math.abs(this.rollRate) > Math.abs(target))) {
        this.rollRate += (target - this.rollRate) * (1 - Math.exp(-ROLL_ACCEL * dt));
      }
    }

    // the landing attitude below: straight down the fall line of the snow underneath
    const hBelow = groundHeight(this.pos.x, this.pos.z);
    const above = this.pos.y - hBelow;
    groundNormal(this.pos.x, this.pos.z, _n);
    const near = clamp(1 - (above - 1) / 6, 0, 1);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const targetPitch = Math.atan2(_n.x * fx + _n.z * fz, _n.y);
    const lx = Math.cos(this.yaw);
    const lz = -Math.sin(this.yaw);
    const targetRoll = -Math.asin(clamp(_n.x * lx + _n.z * lz, -1, 1));
    const travelYaw = Math.atan2(this.vel.x, this.vel.z);
    const yawBase = travelYaw + TWO_PI * Math.round((this.takeoffYaw - travelYaw) / TWO_PI);

    // let go of a rotation and it finishes on the nearest straight orientation it can reach;
    // a pre-wound rotation nobody has touched yet carries on with its natural momentum first
    if (Math.abs(spinIn) > 0.1) {
      this.airSpun = true;
      this.settleSpin.reset();
    } else if (Math.abs(this.yawRate) > 0.05 || Math.abs(residual(this.yaw - yawBase, Math.PI)) > 0.02) {
      const coast = this.airSpun ? null : Math.abs(this.yawRate) / SPIN_DAMP;
      this.yawRate = this.settleSpin.step(this.yaw - yawBase, this.yawRate, Math.PI, SPIN_BRAKE * st.spin, 3, coast, dt);
    }
    if (Math.abs(flipIn) > 0.1 || Math.abs(input.lean) > 0.1) {
      if (Math.abs(flipIn) > 0.1) this.airFlipped = true;
      this.settleFlip.reset();
      if (Math.abs(flipIn) <= 0.1) this.pitchRate *= Math.exp(-FLIP_DAMP * dt);
    } else if (Math.abs(this.pitchRate) > 0.05) {
      const coast = this.airFlipped ? null : Math.abs(this.pitchRate) / FLIP_DAMP;
      this.pitchRate = this.settleFlip.step(this.pitch - targetPitch, this.pitchRate, TWO_PI, FLIP_BRAKE * st.flip, 2.5, coast, dt);
    }
    if (Math.abs(rollIn) > 0.1) {
      this.airRolled = true;
      this.settleRoll.reset();
    } else if (Math.abs(this.rollRate) > 0.05) {
      const coast = this.airRolled ? null : Math.abs(this.rollRate) / ROLL_DAMP;
      this.rollRate = this.settleRoll.step(this.roll - targetRoll, this.rollRate, TWO_PI, ROLL_BRAKE, 2.5, coast, dt);
    }
    this.yaw += this.yawRate * dt;
    this.pitch += this.pitchRate * dt + input.lean * 1.7 * dt;
    this.roll += this.rollRate * dt;

    // landing assist: ease the last few degrees toward the ground below when nothing is being held
    const kAssist = 0.8 + 3.2 * near;
    if (Math.abs(flipIn) < 0.1 && Math.abs(input.lean) < 0.1 && Math.abs(this.pitchRate) < 2.2) {
      const r = residual(this.pitch - targetPitch, TWO_PI);
      if (Math.abs(r) < 0.95) this.pitch -= r * (1 - Math.exp(-kAssist * dt));
    }
    if (Math.abs(rollIn) < 0.1 && Math.abs(this.rollRate) < 2.2) {
      const r = residual(this.roll - targetRoll, TWO_PI);
      if (Math.abs(r) < 0.85) this.roll -= r * (1 - Math.exp(-kAssist * dt));
    }
    if (Math.abs(spinIn) < 0.1 && Math.abs(this.yawRate) < 2.5) {
      const r = residual(this.yaw - yawBase, Math.PI);
      if (Math.abs(r) < 0.5) this.yaw -= r * (1 - Math.exp(-(1.5 + 2 * near) * dt));
    }

    _e.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.q.setFromEuler(_e);
    this.normal.lerp(_n, 1 - Math.exp(-4 * dt)).normalize();

    this.maxHeight = Math.max(this.maxHeight, above);
    this.compression *= Math.exp(-6 * dt);
    this.lean *= Math.exp(-4 * dt);
    this.tuck *= Math.exp(-4 * dt);
    this.observer.onAirStep?.(this, dt);

    if (this.tryRailCapture(true)) return;
    if (this.checkObstacles()) return;

    if (above <= 0) {
      this.pos.y = hBelow;
      this.land();
    }
  }

  private land() {
    const n = groundNormal(this.pos.x, this.pos.z, _n);
    const up = _tmp.set(0, 1, 0).applyQuaternion(this.q);
    const fwd = _tmp2.set(0, 0, 1).applyQuaternion(this.q);
    const upErr = (Math.acos(clamp(up.dot(n), -1, 1)) * 180) / Math.PI;
    const impact = Math.max(0, -this.vel.dot(n));
    _vT.copy(this.vel).addScaledVector(n, -this.vel.dot(n));
    const vtLen = _vT.length();
    fwd.addScaledVector(n, -fwd.dot(n));
    let yawErr = 0;
    let switchLanding = this.switchStance;
    if (fwd.lengthSq() > 1e-6 && vtLen > 0.5) {
      fwd.normalize();
      const c = fwd.dot(_vT) / vtLen;
      switchLanding = c < 0;
      yawErr = (Math.acos(clamp(Math.abs(c), 0, 1)) * 180) / Math.PI;
    }
    const small = this.airTime < 0.4;
    const tol = this.stats.landing;
    const lateGrab = this.grabBlend > 0.6 && this.airTime > 0.3;
    let crashReason = '';
    if (upErr > (small ? 80 : 62) * tol) crashReason = upErr > 120 ? 'Landed upside down' : 'Over-rotated';
    else if (yawErr > (small ? 75 : 62) * tol && vtLen > 4) crashReason = 'Landed sideways';
    else if (impact > CRASH_IMPACT * tol) crashReason = 'Flat landing';
    else if (lateGrab && upErr > 34) crashReason = 'Held the grab too long';
    if (crashReason) {
      this.crash(crashReason);
      return;
    }
    let quality: LandingQuality = 'sketchy';
    if (upErr < 13 && yawErr < 11 && impact < HARD_IMPACT && !lateGrab) quality = 'perfect';
    else if (upErr < 30 * tol && yawErr < 26 * tol && impact < HARD_IMPACT * tol && !lateGrab) quality = 'clean';

    // absorb the normal component; sketchy landings scrub speed
    this.vel.copy(_vT);
    if (quality === 'sketchy') this.vel.multiplyScalar(0.84);
    this.vel.multiplyScalar(1 - clamp((impact - 4) * 0.012, 0, 0.12));
    // skis take the body's heading
    const bodyFwd = _s.set(0, 0, 1).applyQuaternion(this.q);
    bodyFwd.addScaledVector(n, -bodyFwd.dot(n));
    this.heading = bodyFwd.lengthSq() > 1e-6 ? Math.atan2(bodyFwd.x, bodyFwd.z) : this.heading;
    this.switchStance = switchLanding;
    this.mode = 'ground';
    this.groundTime = 0;
    this.acSmooth = 0;
    this.compression = clamp(0.25 + impact / 11, 0.25, 1);
    this.yawRate = this.pitchRate = this.rollRate = 0;
    this.grab = null;
    this.grabBlend = 0;
    this.normal.copy(n);
    this.observer.onLand?.(this, {
      quality,
      upErr,
      yawErr,
      impact,
      airTime: this.airTime,
      switchLanding,
      lateGrab,
      small,
    });
  }

  // ------------------------------------------------------------------
  private tryRailCapture(fromAir: boolean): boolean {
    railsNear(this.pos.x, this.pos.z, 1, _railList);
    if (_railList.length === 0) return false;
    for (const r of _railList) {
      const hit = closestOnRail(r, this.pos.x, this.pos.z, _hit);
      const tol = r.kind === 'box' ? r.width * 0.5 + 0.22 : 0.4;
      if (hit.dist > tol) continue;
      if (hit.along < 0.02 || hit.along > r.length - 0.4) continue;
      const dy = this.pos.y - hit.y;
      const along = this.vel.x * hit.dirX + this.vel.y * hit.dirY + this.vel.z * hit.dirZ;
      if (Math.abs(along) < 1.5) continue;
      let ok = false;
      if (fromAir) {
        const prevDy = this.prevPos.y - hit.y;
        ok = dy <= 0.35 && dy >= -0.3 && prevDy >= -0.12 && this.vel.y < 1.5;
      } else {
        ok = dy >= -0.25 && dy <= 0.18;
        if (!ok && dy < -0.3 && dy > -1.4 && hit.dist < tol * 0.85 && this.vel.length() > 2) {
          this.crash(r.kind === 'box' ? 'Clipped the box' : 'Clipped the rail');
          return true;
        }
      }
      if (!ok) continue;
      this.startRail(r, hit, along, fromAir);
      return true;
    }
    return false;
  }

  private startRail(r: RailFeature, hit: RailHit, along: number, fromAir: boolean) {
    if (this.butterActive) this.endButter();
    const railYaw = Math.atan2(hit.dirX, hit.dirZ);
    const bodyYaw = fromAir ? this.yaw : this.heading;
    const rel = wrapPi(bodyYaw - railYaw);
    // snap to the nearest 90 degrees
    const snapped = Math.round(rel / (Math.PI / 2)) * (Math.PI / 2);
    const sideways = Math.abs(Math.abs(snapped) - Math.PI / 2) < 0.01;
    const spinOn = fromAir ? ((this.yaw - this.takeoffYaw + (snapped - rel)) * 180) / Math.PI : 0;
    this.mode = 'rail';
    this.rail = r;
    this.railAlong = hit.along;
    this.railStartAlong = hit.along;
    this.railSpeed = along;
    this.railTime = 0;
    this.railBalance = 0;
    this.railBalanceVel = (this.railSeed++ % 2 === 0 ? 1 : -1) * 0.15;
    this.railMaxBalance = 0;
    this.railYawOffset = snapped;
    this.railSwitchUps = 0;
    this.grab = null;
    this.grabBlend = 0;
    this.charging = false;
    this.charge = 0;
    this.yawRate = this.pitchRate = this.rollRate = 0;
    const travelRel = Math.abs(wrapPi(snapped + (along < 0 ? Math.PI : 0)));
    this.switchStance = travelRel > Math.PI / 2 + 0.01;
    this.observer.onRailStart?.(this, {
      rail: r,
      sideways,
      spinOnDeg: Math.abs(spinOn) < 60 ? 0 : spinOn,
      switchStance: this.switchStance,
      fromAir,
    });
  }

  private stepRail(input: SkierInput, dt: number) {
    const r = this.rail!;
    const p = railPointAt(r, this.railAlong, _hit2) as RailHit & { x: number; z: number };
    this.railTime += dt;
    // gravity along the rail, friction, drag
    const dirY = p.dirY;
    const sgn = Math.sign(this.railSpeed) || 1;
    const fr = (r.kind === 'box' ? BOX_FRICTION : RAIL_FRICTION) * GRAVITY;
    this.railSpeed += -GRAVITY * dirY * dt;
    this.railSpeed -= sgn * (fr + DRAG_STAND * this.railSpeed * this.railSpeed) * dt;
    if (Math.sign(this.railSpeed) !== sgn) this.railSpeed = 0;
    this.railAlong += this.railSpeed * dt;
    this.railDir.set(p.dirX, p.dirY, p.dirZ);

    // jump charge / pre-wind for spins off the rail
    if (input.jump) {
      if (!this.charging) {
        this.charging = true;
        this.charge = 0;
      }
      this.charge = Math.min(1, this.charge + dt / CHARGE_TIME);
      const k = 1 - Math.exp(-3.2 * dt);
      this.windSpin += (-input.steer - this.windSpin) * k;
      this.windFlip += (this.flipInput(input) - this.windFlip) * k;
      this.windRoll += (input.roll - this.windRoll) * k;
    } else {
      this.flipInput(input);
    }

    // balance: an inverted pendulum the rider must keep centred
    const stability = this.stats.rail * (r.kind === 'box' ? 1.6 : 1);
    const ph = this.railSeed * 1.7;
    const drift = (Math.sin(this.railTime * 2.1 + ph) * 1.0 + Math.sin(this.railTime * 4.7 + ph * 2.3) * 0.55 + 0.35 * Math.sign(Math.sin(ph))) / stability;
    const control = this.charging ? 0 : input.steer;
    this.railBalanceVel += (this.railBalance * 4.2 + drift * 2.1 - control * 5.5) * dt;
    this.railBalanceVel *= Math.exp(-1.6 * dt);
    this.railBalance += this.railBalanceVel * dt;
    this.railMaxBalance = Math.max(this.railMaxBalance, Math.abs(this.railBalance));
    // switch-ups: tap the opposite roll to swap stance on the rail
    if (Math.abs(input.roll) > 0.6 && this.railTime > 0.35 && this.railSwitchCooldown <= 0) {
      this.railYawOffset += Math.sign(input.roll) * Math.PI;
      this.railSwitchUps++;
      this.railSwitchCooldown = 0.5;
    }
    this.railSwitchCooldown -= dt;

    const q = railPointAt(r, this.railAlong, _hit) as RailHit & { x: number; z: number };
    this.pos.set(q.x, q.y, q.z);
    this.vel.set(q.dirX, q.dirY, q.dirZ).multiplyScalar(this.railSpeed);
    // body orientation: rail yaw + offset, leaning with balance
    const railYaw = Math.atan2(q.dirX, q.dirZ);
    const railPitch = -Math.asin(clamp(q.dirY, -1, 1));
    const bodyYaw = railYaw + this.railYawOffset;
    const relPitch = Math.cos(this.railYawOffset) * railPitch;
    const relRoll = -Math.sin(this.railYawOffset) * railPitch;
    _e.set(relPitch, bodyYaw, relRoll + this.railBalance * 0.5, 'YXZ');
    this.q.setFromEuler(_e);
    this.heading = bodyYaw;
    this.yaw = bodyYaw;
    this.normal.set(0, 1, 0);

    const endOfRail = this.railAlong >= r.length - 0.01 || this.railAlong <= 0.01;
    const fell = Math.abs(this.railBalance) > 1;
    const popped = this.charging && !input.jump;
    const stopped = Math.abs(this.railSpeed) < 0.4 && this.railTime > 0.3;
    if (endOfRail || fell || popped || stopped) {
      const info: RailEndInfo = {
        rail: r,
        distance: Math.abs(this.railAlong - this.railStartAlong),
        time: this.railTime,
        maxBalance: this.railMaxBalance,
        fell,
        popped,
        sideways: Math.abs(Math.abs(wrapPi(this.railYawOffset)) - Math.PI / 2) < 0.1,
        switchUps: this.railSwitchUps,
      };
      if (fell) {
        // slip off the side
        const side = Math.sign(this.railBalance);
        _tmp.set(-q.dirZ, 0, q.dirX).normalize().multiplyScalar(side * 1.8);
        this.vel.add(_tmp);
        this.vel.y += 0.6;
      } else if (!popped) {
        this.vel.y += 0.7;
      }
      this.observer.onRailEnd?.(this, info);
      this.pos.y += 0.05;
      this.rail = null;
      this.enterAir(popped, false, null);
      if (popped) {
        this.applyPopImpulse(_tmp.set(0, 1, 0), 0.85, false);
      }
    }
  }
  private railSwitchCooldown = 0;

  // ------------------------------------------------------------------
  private checkObstacles(): boolean {
    const tree = treeCollision(this.pos.x, this.pos.z, 0.3);
    if (tree && this.pos.y < tree.y + 9 * tree.scale) {
      this.crash('Hit a tree');
      return true;
    }
    return false;
  }

  crash(reason: string) {
    if (this.mode === 'crashed') return;
    if (this.butterActive) this.butterActive = false;
    if (this.mode === 'rail') this.rail = null;
    this.mode = 'crashed';
    this.crashTime = 0;
    this.crashReason = reason;
    this.charging = false;
    this.grab = null;
    this.grabBlend = 0;
    const sp = this.vel.length();
    this.crashSpin.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8).multiplyScalar(0.4 + Math.min(1, sp / 15));
    if (reason === 'Hit a tree') this.vel.multiplyScalar(-0.15);
    this.observer.onCrash?.(this, reason);
  }

  private stepCrashed(dt: number) {
    this.crashTime += dt;
    const h = groundHeight(this.pos.x, this.pos.z);
    this.vel.y -= GRAVITY * dt;
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y <= h) {
      this.pos.y = h;
      groundNormal(this.pos.x, this.pos.z, _n);
      const vn = this.vel.dot(_n);
      if (vn < 0) this.vel.addScaledVector(_n, -vn * 1.35);
      // tumbling friction
      const sp = this.vel.length();
      const dec = 7.5 * dt;
      this.vel.multiplyScalar(sp > dec ? (sp - dec) / sp : 0);
    }
    // tumble rotation
    _q.setFromEuler(_e.set(this.crashSpin.x * dt, this.crashSpin.y * dt, this.crashSpin.z * dt, 'YXZ'));
    this.q.multiply(_q);
    this.crashSpin.multiplyScalar(Math.exp(-1.6 * dt));
    if (this.crashTime > 2.1) {
      const rp = respawnPoint(this.pos.z);
      this.reset(rp, 5);
      this.observer.onRespawn?.(this);
    }
  }
}
