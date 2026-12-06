// Skier physics: momentum-based carving, skidding, jump charging, rigid-body flight (angular
// momentum from the take-off, body shape, weak air control), landing evaluation, rail sliding
// with a balance pendulum, butters, and crashes that tumble as a rigid body on the snow.
// Pure simulation (no rendering), deterministic for a given input sequence, fixed rate.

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
  WIND_SPIN,
  WIND_FLIP,
  WIND_ROLL,
  TQ_SPIN,
  TQ_FLIP,
  TQ_ROLL,
  TQ_LEAN,
  REFLEX_TORQUE,
  REFLEX_RANGE,
  REFLEX_MAX_RATE,
  REFLEX_YAW_TORQUE,
  REFLEX_YAW_RANGE,
  CARVE_CARRY,
  KICK_CARRY,
  RAIL_FRICTION,
  BOX_FRICTION,
  RAIL_FALL_ANGLE,
  RAIL_STIFFNESS,
  RAIL_CONTROL,
  RAIL_SWITCH_TIME,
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
import { clamp, hash2 } from '../world/noise';
import { COM, bodyOmega, bodyTouchingSnow, inertiaFor, integrateOrientation, momentumFor, skiEndInSnow, stepTumble } from './rigid';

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
/** how crumpled the body is while tumbling (for its collision spheres) */
export const CRASH_CROUCH = 0.8;

function wrapPi(a: number): number {
  a = (a + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

/** residual of angle a relative to the nearest multiple of `period` */
function residual(a: number, period: number): number {
  return a - Math.round(a / period) * period;
}

/** Smooth deterministic wobble in -1..1 (value noise over time). */
function wobble(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hash2(i, seed) * 2 - 1;
  const b = hash2(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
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
const _com = new Vector3();
const _wb = new Vector3();
const _w = new Vector3();
const _tq = new Vector3();
const _up = new Vector3();
const _side = new Vector3();
const _fwd = new Vector3();
const _qm = new Quaternion();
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

  // air state. The body is a rigid body: angular momentum L (world, about the centre of mass)
  // is what the take-off gave it plus air-control and reflex torques; the angular velocity
  // follows from L and the current inertia, which changes with the body shape.
  L = new Vector3();
  /** world angular velocity (rad/s) */
  omega = new Vector3();
  inertia = inertiaFor(0, 0, new Vector3());
  /** body shape in the air: knees / arms pulled in (0..1) and spread out (0..1) */
  shapeTuck = 0;
  shapeOpen = 0;
  /** body heading (yaw about world Y, + = left); in the air the take-off heading plus the spin so far */
  yaw = 0;
  /** rates about world up, body X and body Z (rad/s) */
  yawRate = 0;
  pitchRate = 0;
  rollRate = 0;
  airTime = 0;
  takeoffYaw = 0;
  takeoffY = 0;
  maxHeight = 0;
  fromRail = false;
  /** times the rider went upside down this air (body up pointing below the horizon) */
  inversions = 0;
  /** body has been upright since the last inversion (the next one can count) */
  invArmed = true;
  /** rotation since take-off about world up, the take-off side axis (+ = front) and forward axis (rad) */
  spinAcc = 0;
  flipAcc = 0;
  rollAcc = 0;
  /** rate the spin is going at now (rad/s, + = left) */
  spinRate = 0;
  private lastHeading = 0;
  private headingValid = false;
  private toSide = new Vector3(1, 0, 0);
  private toFwd = new Vector3(0, 0, 1);
  /** most tilted the body got without going upside down (deg) */
  maxTilt = 0;
  /** the rider threw a flip / roll or a spin this air: the reflex stays out of the way of it */
  private commitTilt = false;
  private commitSpin = false;

  // jump charge & pre-wind
  charging = false;
  charge = 0;
  windSpin = 0;
  windFlip = 0;
  windRoll = 0;
  /** W/S held since the ground (tuck / brake): ignored for flips until it is let go and pressed again */
  private pitchLatch = 0;
  /** heading change rate on the ground (rad/s) and the turning of the snow under the skis */
  private headingRate = 0;
  private groundSpin = new Vector3();
  private prevNormal = new Vector3(0, 1, 0);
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
  /** lean off the rail, -1..1 of the angle at which the rider slips off */
  railBalance = 0;
  railBalanceVel = 0;
  railMaxBalance = 0;
  /** lean angle (rad, + toward the rail's left side) and its rate */
  railLean = 0;
  railLeanVel = 0;
  railYawOffset = 0; // body yaw relative to rail direction
  /** sideways offset of the feet from the rail centre line (boxes are wide) */
  railOffset = 0;
  railDir = new Vector3(0, 0, 1);
  railSwitchUps = 0;
  private railSwitchLeft = 0;
  private railSwitchCooldown = 0;
  private railSeed = 1;
  private leftRail: RailFeature | null = null;

  // crash
  crashTime = 0;
  crashReason = '';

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
    this.L.set(0, 0, 0);
    this.omega.set(0, 0, 0);
    this.shapeTuck = this.shapeOpen = 0;
    this.headingRate = 0;
    this.groundSpin.set(0, 0, 0);
    this.leftRail = null;
    groundNormal(p.x, p.z, this.normal);
    this.prevNormal.copy(this.normal);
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
    // how fast the snow under the skis is turning the rider over (kicker transitions)
    _tmp.crossVectors(this.prevNormal, this.normal).divideScalar(dt);
    this.groundSpin.lerp(_tmp, 1 - Math.exp(-20 * dt));
    this.prevNormal.copy(this.normal);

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
    this.headingRate += (dHeading / dt - this.headingRate) * (1 - Math.exp(-15 * dt));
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
      const held = this.charging;
      this.enterAir(held && fromLip, false, fromLip ? onRampRec!.ramp : null);
      if (held && fromLip) {
        // held the pop through the lip: auto-pop, late timing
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
    const st = this.stats;
    this.mode = 'air';
    this.acSmooth = 0;
    this.airTime = 0;
    this.groundTime = 0;
    this.charging = false;
    // heading at take-off: continuous with the ground heading
    _e.setFromQuaternion(this.q, 'YXZ');
    this.yaw = wasRail ? _e.y : this.heading + wrapPi(_e.y - this.heading);
    this.takeoffYaw = this.yaw;
    this.takeoffY = this.pos.y;
    this.maxHeight = 0;
    this.fromRail = wasRail;
    this.inversions = 0;
    this.invArmed = true;
    this.spinAcc = this.flipAcc = this.rollAcc = 0;
    this.lastHeading = this.yaw;
    this.headingValid = true;
    this.maxTilt = 0;
    this.toFwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.toSide.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    // angular momentum at take-off: the wind-up the rider threw (twist about the body's long
    // axis, flip about its side axis, roll about its forward axis), the turn they were carving
    // and part of the kicker's transition
    this.shapeTuck = this.shapeOpen = 0;
    inertiaFor(0, 0, this.inertia);
    _up.set(0, 1, 0).applyQuaternion(this.q);
    _side.set(1, 0, 0).applyQuaternion(this.q);
    _fwd.set(0, 0, 1).applyQuaternion(this.q);
    // (spins are thrown about the vertical: the rider sets the axis, not the kicker's tilt)
    _w.set(0, this.windSpin * WIND_SPIN * st.spin, 0);
    _w.addScaledVector(_side, this.windFlip * WIND_FLIP * st.flip);
    _w.addScaledVector(_fwd, this.windRoll * WIND_ROLL * st.flip);
    if (!wasRail) {
      _w.y += this.headingRate * CARVE_CARRY;
      _tmp.copy(this.groundSpin);
      _tmp.y = 0;
      _w.addScaledVector(_tmp, KICK_CARRY);
    }
    momentumFor(this.q, _w, this.inertia, this.L);
    this.omega.copy(_w);
    this.commitTilt = Math.abs(this.windFlip) > 0.3 || Math.abs(this.windRoll) > 0.3;
    this.commitSpin = Math.abs(this.windSpin) > 0.3;
    this.windSpin = this.windFlip = this.windRoll = 0;
    this.headingRate = 0;
    this.groundSpin.set(0, 0, 0);
    this.trackRates();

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

  /** Rates about world up, body X and body Z from the angular velocity. */
  private trackRates() {
    this.yawRate = this.omega.y;
    this.spinRate = this.omega.y;
    this.pitchRate = this.omega.dot(_tmp.set(1, 0, 0).applyQuaternion(this.q));
    this.rollRate = this.omega.dot(_tmp.set(0, 0, 1).applyQuaternion(this.q));
  }

  /**
   * Spin since take-off (rad, + = left): the rotation about the vertical, made to agree with
   * where the skis point now (which decides a regular or switch landing).
   */
  spinTotal(): number {
    _fwd.set(0, 0, 1).applyQuaternion(this.q);
    _up.set(0, 1, 0).applyQuaternion(this.q);
    if (_up.y < 0.3 || Math.hypot(_fwd.x, _fwd.z) < 0.3) return this.spinAcc;
    const h = wrapPi(Math.atan2(_fwd.x, _fwd.z) - this.takeoffYaw);
    return h + TWO_PI * Math.round((this.spinAcc - h) / TWO_PI);
  }

  // ------------------------------------------------------------------
  private stepAir(input: SkierInput, dt: number) {
    const st = this.stats;
    this.airTime += dt;
    // the centre of mass flies ballistically (with drag); the body turns about it
    _com.copy(COM).applyQuaternion(this.q).add(this.pos);
    const sp = this.vel.length();
    this.vel.y -= GRAVITY * dt;
    this.vel.addScaledVector(this.vel, -DRAG_AIR * sp * dt);
    _com.addScaledVector(this.vel, dt);

    // grabs
    const grabIn = input.grab;
    if (grabIn !== this.grab) {
      this.grab = grabIn;
      this.grabTime = 0;
    }
    if (this.grab) this.grabTime += dt;
    this.grabBlend += ((this.grab ? 1 : 0) - this.grabBlend) * (1 - Math.exp(-11 * dt));

    const spinIn = -input.steer;
    const flipIn = this.flipInput(input);
    const rollIn = input.roll;

    // body shape: a grab pulls the knees in, throwing the arms into a rotation wraps up, pulling
    // against it opens up. Angular momentum is conserved, so tucked turns faster, open slower.
    // "Into" is judged on the twist about the long axis and on the swing of the long axis
    // (flipping / rolling, measured against the take-off directions).
    bodyOmega(this.q, this.L, this.inertia, _wb);
    _w.copy(_wb).applyQuaternion(this.q);
    _up.set(0, 1, 0).applyQuaternion(this.q);
    const twist0 = _w.dot(_up);
    _tmp2.copy(_w).addScaledVector(_up, -twist0);
    const into = (inp: number, w: number) => (Math.abs(inp) < 0.1 ? 0 : Math.abs(w) < 0.6 || Math.sign(inp) === Math.sign(w) ? 1 : -1);
    const sI = into(spinIn, twist0);
    const fI = into(flipIn, _tmp2.dot(this.toSide));
    const rI = into(rollIn, _tmp2.dot(this.toFwd));
    let tuckT = this.grab ? 1 : 0;
    if (fI > 0 || rI > 0) tuckT = Math.max(tuckT, 0.75);
    else if (sI > 0) tuckT = Math.max(tuckT, 0.35);
    const openT = sI < 0 || fI < 0 || rI < 0 ? 1 : 0;
    const kShape = 1 - Math.exp(-9 * dt);
    this.shapeTuck += (tuckT - this.shapeTuck) * kShape;
    this.shapeOpen += (openT - this.shapeOpen) * kShape;
    inertiaFor(this.shapeTuck, this.shapeOpen, this.inertia);

    // air control: torques from swinging the arms and hips, weak next to what the take-off gave.
    // The spin key twists the body about its long axis; flip and roll throw it over relative to
    // the direction of travel (so they still mean the same thing once the body has turned).
    const hands = this.grab ? 0.6 : 1;
    _tq.copy(_up).multiplyScalar(spinIn * TQ_SPIN * st.spin);
    _tq.addScaledVector(this.toSide, flipIn * TQ_FLIP * st.flip + input.lean * TQ_LEAN);
    _tq.addScaledVector(this.toFwd, rollIn * TQ_ROLL * st.flip);
    this.L.addScaledVector(_tq, dt * hands);

    // balance reflex: level the skis to the snow below and line them up with the direction of
    // travel. Only for small errors and slow rotations, and only as strong as a body can be.
    groundNormal(_com.x, _com.z, _n);
    this.normal.lerp(_n, 1 - Math.exp(-4 * dt)).normalize();
    _up.set(0, 1, 0).applyQuaternion(this.q);
    bodyOmega(this.q, this.L, this.inertia, _wb);
    _w.copy(_wb).applyQuaternion(this.q);
    const tiltKeys = Math.abs(flipIn) > 0.1 || Math.abs(rollIn) > 0.1 || Math.abs(input.lean) > 0.1;
    if (Math.abs(flipIn) > 0.1 || Math.abs(rollIn) > 0.1) this.commitTilt = true;
    if (Math.abs(spinIn) > 0.1) this.commitSpin = true;
    // a thrown flip is left alone until it has been over and the landing comes back into view
    const spotting = !this.commitTilt || (this.inversions > 0 && this.invArmed);
    _tmp.crossVectors(_up, this.normal);
    const sinE = _tmp.length();
    const err = Math.atan2(sinE, _up.dot(this.normal));
    _tmp2.copy(_w).addScaledVector(_up, -_w.dot(_up)); // flipping / rolling part of the rotation
    const perpRate = _tmp2.length();
    if (!tiltKeys && spotting && err < REFLEX_RANGE && perpRate < REFLEX_MAX_RATE) {
      const fade = Math.min(1, (REFLEX_RANGE - err) / 0.3) * Math.min(1, (REFLEX_MAX_RATE - perpRate) / 0.8);
      if (sinE > 1e-6) _tmp.multiplyScalar(err / sinE);
      _tq.copy(_tmp).multiplyScalar(3.2).sub(_tmp2).multiplyScalar(this.inertia.x * 7);
      const max = REFLEX_TORQUE * fade * hands;
      if (_tq.lengthSq() > max * max) _tq.setLength(max);
      this.L.addScaledVector(_tq, dt);
    }
    if (Math.abs(spinIn) < 0.1) {
      _fwd.set(0, 0, 1).applyQuaternion(this.q);
      _fwd.addScaledVector(_up, -_fwd.dot(_up));
      _tmp.copy(this.vel).addScaledVector(_up, -this.vel.dot(_up));
      if (_tmp.lengthSq() > 4 && _fwd.lengthSq() > 0.04) {
        _tmp.normalize();
        _fwd.normalize();
        if (_fwd.dot(_tmp) < 0) _tmp.negate(); // switch is fine if it is nearer
        const e = Math.atan2(_tmp2.crossVectors(_fwd, _tmp).dot(_up), _fwd.dot(_tmp));
        const wUp = _w.dot(_up);
        // a thrown spin is only helped round, or caught once it is well under way
        const helps = !this.commitSpin || e * wUp > 0 || Math.abs(this.yaw - this.takeoffYaw) > 2.1;
        if (helps && Math.abs(e) < REFLEX_YAW_RANGE && Math.abs(wUp) < 2.6) {
          const max = REFLEX_YAW_TORQUE * Math.min(1, (REFLEX_YAW_RANGE - Math.abs(e)) / 0.25) * hands;
          const tq = clamp(this.inertia.y * (e * 3 - wUp) * 8, -max, max);
          this.L.addScaledVector(_up, tq * dt);
        }
      }
    }

    // torque-free rotation for the rest (midpoint step)
    bodyOmega(this.q, this.L, this.inertia, _wb);
    _qm.copy(this.q);
    integrateOrientation(_qm, _wb, dt * 0.5);
    bodyOmega(_qm, this.L, this.inertia, _wb);
    integrateOrientation(this.q, _wb, dt);
    this.omega.copy(_wb).applyQuaternion(_qm);
    // the root (ski bases) hangs off the centre of mass
    this.pos.copy(COM).applyQuaternion(this.q).negate().add(_com);

    // what the rider actually did, for trick naming. Spin: about the vertical while the body is
    // upright, about its own long axis (twist) once it is off axis, as in a cork. Flip / roll:
    // the swing of the long axis, measured against the take-off side and forward directions.
    _up.set(0, 1, 0).applyQuaternion(this.q);
    _fwd.set(0, 0, 1).applyQuaternion(this.q);
    const twist = this.omega.dot(_up);
    const fh = _fwd.x * _fwd.x + _fwd.z * _fwd.z;
    if (_up.y > 0.5 && fh > 0.09) {
      // heading of the skis, unwrapped
      const h = Math.atan2(_fwd.x, _fwd.z);
      this.spinAcc += this.headingValid ? wrapPi(h - this.lastHeading) : twist * dt;
      this.lastHeading = h;
      this.headingValid = true;
      _tmp.crossVectors(this.omega, _fwd);
      this.spinRate = (_fwd.z * _tmp.x - _fwd.x * _tmp.z) / fh;
    } else {
      this.spinAcc += twist * dt;
      this.headingValid = false;
      this.spinRate = twist;
    }
    _tmp.copy(this.omega).addScaledVector(_up, -twist);
    this.flipAcc += _tmp.dot(this.toSide) * dt;
    this.rollAcc += _tmp.dot(this.toFwd) * dt;
    if (this.invArmed && _up.y < -0.25) {
      this.inversions++;
      this.invArmed = false;
    } else if (_up.y > 0.1) this.invArmed = true;
    if (_up.y > -0.17) this.maxTilt = Math.max(this.maxTilt, (Math.acos(clamp(_up.y, -1, 1)) * 180) / Math.PI);
    this.yaw = this.takeoffYaw + this.spinAcc;
    const sr = this.spinRate;
    this.trackRates();
    this.spinRate = sr;

    const hBelow = groundHeight(this.pos.x, this.pos.z);
    const above = this.pos.y - hBelow;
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
      return;
    }
    // anything but the skis reaching the snow first is a crash
    const hit = bodyTouchingSnow(this.pos, this.q, this.airCrouch());
    if (hit) {
      this.crash(hit.name === 'head' ? 'Head-first into the snow' : hit.name === 'knee' ? 'Knees into the snow' : 'Body slam');
      return;
    }
    // a ski tip or tail digging in with the body far off the slope throws the rider
    const end = skiEndInSnow(this.pos, this.q);
    if (end !== 0) {
      _up.set(0, 1, 0).applyQuaternion(this.q);
      groundNormal(this.pos.x, this.pos.z, _n);
      if (_up.dot(_n) < Math.cos((55 * Math.PI) / 180)) this.crash(end > 0 ? 'Caught the tips' : 'Landed on the tails');
    }
  }

  /** How crouched the body is in the air (for its collision shape). */
  airCrouch(): number {
    return 0.22 + 0.5 * this.shapeTuck;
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
    this.yaw = this.takeoffYaw + this.spinTotal();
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
    this.L.set(0, 0, 0);
    this.omega.set(0, 0, 0);
    this.shapeTuck = this.shapeOpen = 0;
    this.leftRail = null;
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
    railsNear(this.pos.x, this.pos.z, 1.2, _railList);
    if (_railList.length === 0) return false;
    // skis' heading on the snow plane
    let fx: number, fz: number;
    if (fromAir) {
      _fwd.set(0, 0, 1).applyQuaternion(this.q);
      const l = Math.hypot(_fwd.x, _fwd.z) || 1;
      fx = _fwd.x / l;
      fz = _fwd.z / l;
    } else {
      fx = Math.sin(this.heading);
      fz = Math.cos(this.heading);
    }
    for (const r of _railList) {
      if (fromAir && r === this.leftRail && this.airTime < 0.6) continue;
      const hit = closestOnRail(r, this.pos.x, this.pos.z, _hit);
      if (hit.along < 0.02 || hit.along > r.length - 0.4) continue;
      // the rail has to pass under the skis: their footprint is long, so a rail crossed at an
      // angle can be caught well off the boots, one met along the skis only right under them
      const hl = Math.hypot(hit.dirX, hit.dirZ) || 1;
      const sinT = Math.abs(fx * (hit.dirZ / hl) - fz * (hit.dirX / hl));
      const reach = (r.kind === 'box' ? r.width * 0.5 : 0.03) + 0.17 + 0.8 * sinT;
      if (hit.dist > reach) continue;
      const dy = this.pos.y - hit.y;
      const along = this.vel.x * hit.dirX + this.vel.y * hit.dirY + this.vel.z * hit.dirZ;
      let ok = false;
      if (fromAir) {
        const prevDy = this.prevPos.y - hit.y;
        if (prevDy >= -0.05 && dy <= 0.3 && this.vel.y < 1.5) ok = dy >= -0.3;
        else if (prevDy < -0.1 && dy < 0 && dy > -1.3 && hit.dist < reach * 0.85 && this.speed > 2) {
          // came at it from below the top: the legs hit the side
          this.crash(r.kind === 'box' ? 'Clipped the box' : 'Clipped the rail');
          return true;
        }
      } else {
        ok = dy >= -0.25 && dy <= 0.18;
        if (!ok && dy < -0.3 && dy > -1.4 && hit.dist < reach * 0.85 && this.vel.length() > 2) {
          this.crash(r.kind === 'box' ? 'Clipped the box' : 'Clipped the rail');
          return true;
        }
      }
      if (!ok || Math.abs(along) < 1.2) continue;
      if (fromAir && -this.vel.y > CRASH_IMPACT) {
        this.crash(r.kind === 'box' ? 'Slammed the box' : 'Slammed the rail');
        return true;
      }
      this.startRail(r, hit, along, fromAir);
      return true;
    }
    return false;
  }

  private startRail(r: RailFeature, hit: RailHit, along: number, fromAir: boolean) {
    if (this.butterActive) this.endButter();
    const railYaw = Math.atan2(hit.dirX, hit.dirZ);
    let bodyYaw = this.heading;
    if (fromAir) {
      _fwd.set(0, 0, 1).applyQuaternion(this.q);
      bodyYaw = Math.atan2(_fwd.x, _fwd.z);
    }
    // the skis stay at whatever angle they met the rail
    const rel = wrapPi(bodyYaw - railYaw);
    const sideways = Math.abs(Math.abs(rel) - Math.PI / 2) < Math.PI / 4;
    const spinOn = fromAir ? (this.spinTotal() * 180) / Math.PI : 0;
    // where the feet are across the rail, and how the body was moving and leaning: that is the
    // balance the rider starts the slide with
    const p = railPointAt(r, hit.along, _hit2) as RailHit & { x: number; z: number };
    const hl = Math.hypot(hit.dirX, hit.dirZ) || 1;
    const sx = hit.dirZ / hl; // rail's left (+) side, horizontal
    const sz = -hit.dirX / hl;
    const offset = (this.pos.x - p.x) * sx + (this.pos.z - p.z) * sz;
    const latVel = this.vel.x * sx + this.vel.z * sz;
    _up.set(0, 1, 0).applyQuaternion(this.q);
    const bodyLean = fromAir ? Math.asin(clamp(_up.x * sx + _up.z * sz, -1, 1)) : 0;
    const h = 0.9;
    let lean = bodyLean;
    let leanVel = (latVel / h) * 0.55; // the feet stop on the rail, the body carries on
    if (r.kind === 'box') {
      this.railOffset = clamp(offset, -(r.width * 0.5 - 0.12), r.width * 0.5 - 0.12);
    } else {
      this.railOffset = 0;
      lean += (offset / h) * 0.9; // feet off to one side: the body is already leaning the other way
    }
    if (fromAir) {
      // a flip or roll still going when the skis hit the rail tips the body off it
      _tmp.set(hit.dirX, 0, hit.dirZ).normalize();
      leanVel -= this.omega.dot(_tmp) * 0.5;
    }
    this.mode = 'rail';
    this.rail = r;
    this.railAlong = hit.along;
    this.railStartAlong = hit.along;
    this.railSpeed = along;
    this.railTime = 0;
    this.railLean = clamp(lean, -RAIL_FALL_ANGLE * 0.95, RAIL_FALL_ANGLE * 0.95);
    this.railLeanVel = leanVel;
    this.railBalance = this.railLean / RAIL_FALL_ANGLE;
    this.railBalanceVel = this.railLeanVel / RAIL_FALL_ANGLE;
    this.railMaxBalance = Math.abs(this.railBalance);
    this.railYawOffset = rel;
    this.railSwitchUps = 0;
    this.railSwitchLeft = 0;
    this.railSwitchCooldown = 0;
    this.railSeed++;
    this.grab = null;
    this.grabBlend = 0;
    this.charging = false;
    this.charge = 0;
    this.yawRate = this.pitchRate = this.rollRate = 0;
    this.L.set(0, 0, 0);
    this.omega.set(0, 0, 0);
    this.shapeTuck = this.shapeOpen = 0;
    const travelRel = Math.abs(wrapPi(rel + (along < 0 ? Math.PI : 0)));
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

    // balance: an inverted pendulum about the rail. Within the footing (a box is wide, a rail
    // is not) the stance holds the body; past it gravity tips it over, and the stance only
    // takes part of that. A / D shift the body back over the feet.
    const st = this.stats;
    const h = 0.9 - 0.18 * this.charge;
    const footing = r.kind === 'box' ? Math.max(0.02, r.width * 0.5 - Math.abs(this.railOffset) - 0.08) : 0.02;
    const x = h * Math.sin(this.railLean);
    const over = Math.sign(x) * Math.max(0, Math.abs(x) - footing);
    const stiff = Math.min(0.86, RAIL_STIFFNESS * st.rail);
    let acc = (GRAVITY / h) * (over / h) * (1 - stiff) - (Math.abs(x) <= footing ? 6 * this.railLean : 0);
    // the slide is never perfectly smooth: small bumps, more of them the faster you go
    acc += wobble(this.railTime * 2.6, this.railSeed) * (0.2 + Math.abs(this.railSpeed) * 0.024) * (r.kind === 'box' ? 0.6 : 1);
    const control = this.charging ? 0.45 : 1;
    acc -= input.steer * RAIL_CONTROL * control;
    // switch-ups: Q / E (roll) turns the skis 180 on the rail, which unsettles the balance
    if (this.railSwitchLeft === 0 && Math.abs(input.roll) > 0.6 && this.railTime > 0.3 && this.railSwitchCooldown <= 0) {
      this.railSwitchLeft = Math.sign(input.roll) * Math.PI;
    }
    if (this.railSwitchLeft !== 0) {
      const stepA = Math.sign(this.railSwitchLeft) * Math.min(Math.abs(this.railSwitchLeft), (Math.PI / RAIL_SWITCH_TIME) * dt);
      this.railYawOffset += stepA;
      this.railSwitchLeft -= stepA;
      acc += Math.sign(stepA) * wobble(this.railTime * 5, this.railSeed + 7) * 3.2;
      if (Math.abs(this.railSwitchLeft) < 1e-6) {
        this.railSwitchLeft = 0;
        this.railSwitchUps++;
        this.railSwitchCooldown = 0.25;
      }
    }
    this.railSwitchCooldown -= dt;
    this.railLeanVel += acc * dt;
    this.railLeanVel *= Math.exp(-1.1 * dt);
    this.railLean += this.railLeanVel * dt;
    this.railBalance = this.railLean / RAIL_FALL_ANGLE;
    this.railBalanceVel = this.railLeanVel / RAIL_FALL_ANGLE;
    this.railMaxBalance = Math.max(this.railMaxBalance, Math.abs(this.railBalance));

    const q = railPointAt(r, this.railAlong, _hit) as RailHit & { x: number; z: number };
    const hl = Math.hypot(q.dirX, q.dirZ) || 1;
    const sx = q.dirZ / hl;
    const sz = -q.dirX / hl;
    this.pos.set(q.x + sx * this.railOffset, q.y, q.z + sz * this.railOffset);
    this.vel.set(q.dirX, q.dirY, q.dirZ).multiplyScalar(this.railSpeed);
    // body orientation: rail yaw + offset, tipped by the lean about the rail
    const railYaw = Math.atan2(q.dirX, q.dirZ);
    const railPitch = -Math.asin(clamp(q.dirY, -1, 1));
    const bodyYaw = railYaw + this.railYawOffset;
    const relPitch = Math.cos(this.railYawOffset) * railPitch;
    const relRoll = -Math.sin(this.railYawOffset) * railPitch;
    _e.set(relPitch, bodyYaw, relRoll, 'YXZ');
    this.q.setFromEuler(_e);
    _tmp.set(q.dirX, q.dirY, q.dirZ);
    _q.setFromAxisAngle(_tmp, -this.railLean);
    this.q.premultiply(_q);
    this.heading = bodyYaw;
    this.yaw = bodyYaw;
    this.normal.set(0, 1, 0);

    const endOfRail = this.railAlong >= r.length - 0.01 || this.railAlong <= 0.01;
    const fell = Math.abs(this.railLean) > RAIL_FALL_ANGLE;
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
        sideways: Math.abs(Math.abs(wrapPi(this.railYawOffset)) - Math.PI / 2) < Math.PI / 4,
        switchUps: this.railSwitchUps,
      };
      const side = Math.sign(this.railLean) || 1;
      if (fell || stopped) {
        // slip off the side the body is falling to, still turning that way
        this.vel.x += sx * side * (0.9 + Math.abs(this.railLeanVel) * h * 0.6);
        this.vel.z += sz * side * (0.9 + Math.abs(this.railLeanVel) * h * 0.6);
      }
      this.observer.onRailEnd?.(this, info);
      this.leftRail = r;
      this.rail = null;
      this.pos.y += 0.02;
      const wound = Math.abs(this.windSpin) > 0.2;
      this.enterAir(popped, false, null);
      // the lean rate carries into the air as a roll about the rail
      _w.set(q.dirX, q.dirY, q.dirZ).multiplyScalar(-this.railLeanVel);
      // without a wound-up spin the rider turns the skis back to straight as they leave
      if (!wound) {
        const travelYaw = Math.atan2(this.vel.x, this.vel.z);
        const e = residual(wrapPi(this.yaw - travelYaw), Math.PI);
        _w.y -= e / 0.45;
      }
      bodyOmega(this.q, this.L, this.inertia, _wb);
      _wb.applyQuaternion(this.q).add(_w);
      momentumFor(this.q, _wb, this.inertia, this.L);
      this.omega.copy(_wb);
      this.trackRates();
      if (popped) this.applyPopImpulse(_tmp.set(0, 1, 0), 0.85, false);
    }
  }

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
    const was = this.mode;
    if (this.butterActive) this.butterActive = false;
    if (this.mode === 'rail') this.rail = null;
    this.mode = 'crashed';
    this.crashTime = 0;
    this.crashReason = reason;
    this.charging = false;
    this.grab = null;
    this.grabBlend = 0;
    // from here the rider is a limp rigid body: whatever it was turning with in the air it keeps,
    // on the snow the skis catch and pitch the body forward over them
    if (was !== 'air') {
      const sp = this.vel.length();
      _side.set(1, 0, 0).applyQuaternion(this.q);
      _fwd.set(0, 0, 1).applyQuaternion(this.q);
      _w.copy(_side).multiplyScalar(clamp(sp * 0.22, 0.5, 4.5) * (reason === 'Hit a tree' ? -1 : 1));
      _w.addScaledVector(_fwd, -this.lean * 1.5 + (was === 'rail' ? -this.railLeanVel : 0));
      _w.y += this.headingRate * 0.5;
      inertiaFor(0.3, 0.5, this.inertia);
      momentumFor(this.q, _w, this.inertia, this.L);
    } else {
      // the body goes limp and spreads out: same angular momentum, slower turning
      inertiaFor(0.3, 0.5, this.inertia);
    }
    this.shapeTuck = this.shapeOpen = 0;
    if (reason === 'Hit a tree') this.vel.multiplyScalar(-0.15);
    this.observer.onCrash?.(this, reason);
  }

  private stepCrashed(dt: number) {
    this.crashTime += dt;
    // tumble: centre of mass + angular momentum, with the head, body, knees, hands and skis as
    // spheres that the snow pushes back on and drags at, so nothing goes through the ground
    _com.copy(COM).applyQuaternion(this.q).add(this.pos);
    stepTumble(_com, this.vel, this.q, this.L, this.inertia, dt, CRASH_CROUCH);
    this.pos.copy(COM).applyQuaternion(this.q).negate().add(_com);
    bodyOmega(this.q, this.L, this.inertia, _wb);
    this.omega.copy(_wb).applyQuaternion(this.q);
    if (this.crashTime > 2.4) {
      const rp = respawnPoint(this.pos.z);
      this.reset(rp, 5);
      this.observer.onRespawn?.(this);
    }
  }
}
