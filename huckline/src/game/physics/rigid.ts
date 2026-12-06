// Rigid-body helpers for the rider in the air and when crashing: inertia that changes with
// body shape, torque-free rotation from angular momentum, and sphere contacts with the snow.
// Body frame: +X = rider's left, +Y = up the body, +Z = forward along the skis.
import { Quaternion, Vector3 } from 'three';
import { groundHeight, groundNormal } from '../world/course';

/** Rider + gear mass (kg). */
export const MASS = 80;

/**
 * Principal moments of inertia (kg m^2) about the centre of mass for a rider in an athletic
 * stance with skis on: flips (X) and rolls (Z) turn the whole body end over end and are heavy,
 * spinning about the long axis (Y) is light. X and Z are kept equal so off-axis rotations
 * precess smoothly (a cork) instead of tumbling about the unstable middle axis.
 */
export const INERTIA = new Vector3(12, 2.2, 12);

/** Centre of mass in the body frame (the root is at the ski bases, between the boots). */
export const COM = new Vector3(0, 0.86, 0);

/**
 * Moments for a body shape. tuck 0..1: knees up and arms in (grabs, pulling in); open 0..1:
 * arms and legs spread. Angular momentum is conserved, so tucking spins faster, opening slower.
 */
export function inertiaFor(tuck: number, open: number, out: Vector3): Vector3 {
  const t = Math.max(0, Math.min(1, tuck));
  const o = Math.max(0, Math.min(1, open));
  return out.set(
    INERTIA.x * (1 - 0.36 * t) * (1 + 0.18 * o),
    INERTIA.y * (1 - 0.26 * t) * (1 + 0.6 * o),
    INERTIA.z * (1 - 0.36 * t) * (1 + 0.18 * o),
  );
}

const _qi = new Quaternion();
const _ax = new Vector3();
const _dq = new Quaternion();

/** Body-frame angular velocity from world angular momentum: w = I^-1 (q^-1 L). */
export function bodyOmega(q: Quaternion, L: Vector3, I: Vector3, out: Vector3): Vector3 {
  _qi.copy(q).invert();
  return out.copy(L).applyQuaternion(_qi).divide(I);
}

/** World angular momentum for a world angular velocity: L = q I (q^-1 w). */
export function momentumFor(q: Quaternion, wWorld: Vector3, I: Vector3, out: Vector3): Vector3 {
  _qi.copy(q).invert();
  return out.copy(wWorld).applyQuaternion(_qi).multiply(I).applyQuaternion(q);
}

/** Integrate an orientation by a body-frame angular velocity: q <- q * exp(w dt). */
export function integrateOrientation(q: Quaternion, wBody: Vector3, dt: number) {
  const ang = wBody.length() * dt;
  if (ang < 1e-10) return;
  _ax.copy(wBody).normalize();
  _dq.setFromAxisAngle(_ax, ang);
  q.multiply(_dq).normalize();
}

/** A collision sphere fixed to the body. */
export interface BodySphere {
  name: 'head' | 'chest' | 'hips' | 'knee' | 'hand' | 'ski';
  /** position in the body frame for a rider standing tall */
  p: Vector3;
  /** how much of the crouch lowers it (m at full crouch) */
  crouch: number;
  r: number;
}

export const BODY_SPHERES: BodySphere[] = [
  { name: 'head', p: new Vector3(0, 1.6, 0.04), crouch: 0.34, r: 0.12 },
  { name: 'chest', p: new Vector3(0, 1.24, 0.02), crouch: 0.28, r: 0.17 },
  { name: 'hips', p: new Vector3(0, 0.88, -0.07), crouch: 0.26, r: 0.15 },
  { name: 'knee', p: new Vector3(0.11, 0.5, 0.13), crouch: 0.1, r: 0.08 },
  { name: 'knee', p: new Vector3(-0.11, 0.5, 0.13), crouch: 0.1, r: 0.08 },
  { name: 'hand', p: new Vector3(0.36, 0.95, 0.25), crouch: 0.2, r: 0.05 },
  { name: 'hand', p: new Vector3(-0.36, 0.95, 0.25), crouch: 0.2, r: 0.05 },
  { name: 'ski', p: new Vector3(0.12, 0.03, 0.84), crouch: 0, r: 0.04 },
  { name: 'ski', p: new Vector3(-0.12, 0.03, 0.84), crouch: 0, r: 0.04 },
  { name: 'ski', p: new Vector3(0.12, 0.03, -0.84), crouch: 0, r: 0.04 },
  { name: 'ski', p: new Vector3(-0.12, 0.03, -0.84), crouch: 0, r: 0.04 },
];

const _w = new Vector3();
const _p = new Vector3();

/**
 * First body part (not the skis or hands) that is touching the snow, or null.
 * pos is the root (ski bases), crouch 0..1.
 */
export function bodyTouchingSnow(pos: Vector3, q: Quaternion, crouch: number): BodySphere | null {
  for (const s of BODY_SPHERES) {
    if (s.name === 'ski' || s.name === 'hand') continue;
    _p.copy(s.p);
    _p.y -= s.crouch * crouch;
    _w.copy(_p).applyQuaternion(q).add(pos);
    if (_w.y - s.r < groundHeight(_w.x, _w.z)) return s;
  }
  return null;
}

/** +1 if a ski tip, -1 if a ski tail is in the snow (more than a few cm), else 0. */
export function skiEndInSnow(pos: Vector3, q: Quaternion): number {
  for (const s of BODY_SPHERES) {
    if (s.name !== 'ski') continue;
    _w.copy(s.p).applyQuaternion(q).add(pos);
    if (_w.y - s.r < groundHeight(_w.x, _w.z) - 0.04) return Math.sign(s.p.z);
  }
  return 0;
}

const _n = new Vector3();
const _r = new Vector3();
const _v = new Vector3();
const _t = new Vector3();
const _tmp = new Vector3();
const _omega = new Vector3();
const _Iinv = new Vector3();
const _qm = new Quaternion();

/** rad/s */
export const MAX_TUMBLE_RATE = 14;

/** I_world^-1 applied to a world vector. */
function applyInvInertia(q: Quaternion, I: Vector3, v: Vector3, out: Vector3): Vector3 {
  _qi.copy(q).invert();
  _Iinv.set(1 / I.x, 1 / I.y, 1 / I.z);
  return out.copy(v).applyQuaternion(_qi).multiply(_Iinv).applyQuaternion(q);
}

/**
 * One step of a tumbling rigid body (the crashed rider) on the snow. com / vel are the centre
 * of mass and its velocity, L the world angular momentum about it. Spheres that sink into the
 * snow are pushed out and get normal + friction impulses, so nothing passes through the ground.
 * Returns how many spheres touched.
 */
export function stepTumble(com: Vector3, vel: Vector3, q: Quaternion, L: Vector3, I: Vector3, dt: number, crouch = 0.8, friction = 0.45): number {
  vel.y -= 9.81 * dt;
  vel.multiplyScalar(Math.exp(-0.02 * vel.length() * dt));
  com.addScaledVector(vel, dt);
  // flailing limbs drag on the air, and a limp body never whirls faster than this
  L.multiplyScalar(Math.exp(-0.5 * dt));
  bodyOmega(q, L, I, _omega);
  const w = _omega.length();
  if (w > MAX_TUMBLE_RATE) L.multiplyScalar(MAX_TUMBLE_RATE / w);
  // midpoint step: plain Euler gains energy when the body turns fast
  _qm.copy(q);
  integrateOrientation(_qm, bodyOmega(q, L, I, _omega), dt * 0.5);
  integrateOrientation(q, bodyOmega(_qm, L, I, _omega), dt);

  let touching = 0;
  for (let iter = 0; iter < 2; iter++) {
    for (const s of BODY_SPHERES) {
      _r.copy(s.p);
      _r.y -= s.crouch * crouch;
      _r.sub(COM).applyQuaternion(q); // arm from the centre of mass
      _w.copy(com).add(_r);
      const g = groundHeight(_w.x, _w.z);
      const depth = g + s.r - _w.y;
      if (depth <= 0) continue;
      if (iter === 0) touching++;
      groundNormal(_w.x, _w.z, _n);
      // push out of the snow (the snow is a height field, so straight up always gets out)
      com.y += depth;
      // velocity of the contact point
      applyInvInertia(q, I, L, _omega);
      _v.crossVectors(_omega, _r).add(vel);
      const vn = _v.dot(_n);
      if (vn >= 0) continue;
      // effective mass along a direction d: 1 / (1/m + d . ((I^-1 (r x d)) x r))
      const kN = 1 / MASS + _n.dot(_tmp.crossVectors(applyInvInertia(q, I, _tmp.crossVectors(_r, _n), _tmp), _r));
      const jn = (-(1 + 0.12) * vn) / kN;
      vel.addScaledVector(_n, jn / MASS);
      L.add(_tmp.crossVectors(_r, _n).multiplyScalar(jn));
      // Coulomb friction against the sliding direction of the contact point
      applyInvInertia(q, I, L, _omega);
      _v.crossVectors(_omega, _r).add(vel);
      _t.copy(_v).addScaledVector(_n, -_v.dot(_n));
      const vt = _t.length();
      if (vt < 1e-5) continue;
      _t.divideScalar(vt);
      const mu = s.name === 'ski' ? friction * 0.55 : friction;
      const kT = 1 / MASS + _t.dot(_tmp.crossVectors(applyInvInertia(q, I, _tmp.crossVectors(_r, _t), _tmp), _r));
      const jt = Math.min(mu * jn, vt / kT);
      vel.addScaledVector(_t, -jt / MASS);
      L.add(_tmp.crossVectors(_r, _t).multiplyScalar(-jt));
    }
  }
  if (touching) L.multiplyScalar(Math.exp(-1.5 * dt)); // snow soaks up tumbling
  return touching;
}
