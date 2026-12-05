// Course layout: park features (jumps, kickers, rails, boxes), trees, lift line,
// plus the ground query API the physics uses. Fully deterministic so every
// client (and the tests) see exactly the same mountain.

import {
  WORLD,
  TERRACES,
  terrainHeight,
  baseSlope,
  centerX,
  halfWidth,
  offPisteFactor,
  parkMask,
} from './terrain';
import { mulberry32, clamp } from './noise';
import { GRAVITY, DRAG_AIR } from '../physics/constants';

export interface Frame {
  ox: number;
  oz: number;
  fx: number;
  fz: number;
}

export function toLocal(f: Frame, x: number, z: number): { s: number; v: number } {
  const dx = x - f.ox;
  const dz = z - f.oz;
  return { s: dx * f.fx + dz * f.fz, v: -dx * f.fz + dz * f.fx };
}

export function toWorld(f: Frame, s: number, v: number): { x: number; z: number } {
  return { x: f.ox + f.fx * s - f.fz * v, z: f.oz + f.fz * s + f.fx * v };
}

export type RampKind = 'jump' | 'kicker' | 'onramp';
export type JumpSize = 'S' | 'M' | 'L' | 'XL' | 'side';

export interface RampFeature {
  kind: RampKind;
  id: number;
  name: string;
  size: JumpSize;
  frame: Frame;
  width: number;
  sideK: number;
  R: number;
  Lt: number;
  H: number;
  deckH: number;
  deckLen: number;
  fadeLen: number;
  backK: number;
  sEnd: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  lipDeg: number;
  /** recommended lip speed window (m/s) — used by the HUD speed guide */
  speedLo: number;
  speedHi: number;
  knuckleS: number;
  landEndS: number;
}

export type RailKind = 'rail' | 'box';

export interface RailFeature {
  kind: RailKind;
  id: number;
  name: string;
  /** world-space polyline of the slide surface, xyz triplets */
  pts: number[];
  cum: number[];
  length: number;
  width: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  color: number;
}

export interface TreeInstance {
  x: number;
  y: number;
  z: number;
  scale: number;
  kind: number;
  rot: number;
}

export interface RockInstance {
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
}

// ---------------------------------------------------------------------------
// Ramp profile evaluation

export function rampProfile(f: RampFeature, s: number): number {
  if (s <= 0) return 0;
  if (s <= f.Lt) return f.R - Math.sqrt(Math.max(0, f.R * f.R - s * s));
  if (f.kind === 'jump') {
    const d0 = f.Lt + f.deckLen;
    if (s <= d0) return f.deckH;
    const t = (s - d0) / f.fadeLen;
    if (t >= 1) return 0;
    return f.deckH * (0.5 + 0.5 * Math.cos(Math.PI * t));
  }
  return Math.max(0, f.H - f.backK * (s - f.Lt));
}

export function rampBump(f: RampFeature, x: number, z: number): number {
  if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) return 0;
  const { s, v } = toLocal(f.frame, x, z);
  if (s <= 0 || s >= f.sEnd) return 0;
  const p = rampProfile(f, s);
  if (p <= 0) return 0;
  const over = Math.abs(v) - f.width * 0.5;
  return over > 0 ? Math.max(0, p - over * f.sideK) : p;
}

function finalizeRampBounds(f: RampFeature) {
  const maxH = Math.max(f.H, f.deckH);
  const halfW = f.width * 0.5 + maxH / f.sideK + 0.5;
  const corners = [
    toWorld(f.frame, -0.5, -halfW),
    toWorld(f.frame, -0.5, halfW),
    toWorld(f.frame, f.sEnd + 0.5, -halfW),
    toWorld(f.frame, f.sEnd + 0.5, halfW),
  ];
  f.minX = Math.min(...corners.map((c) => c.x));
  f.maxX = Math.max(...corners.map((c) => c.x));
  f.minZ = Math.min(...corners.map((c) => c.z));
  f.maxZ = Math.max(...corners.map((c) => c.z));
}

function makeRamp(opts: {
  kind: RampKind;
  name: string;
  size: JumpSize;
  frame: Frame;
  width: number;
  lipDeg: number;
  Lt: number;
  deckLen?: number;
  deckDrop?: number;
  fadeLen?: number;
  backK?: number;
  sideK?: number;
  absoluteH?: number;
}): RampFeature {
  const { frame } = opts;
  const lipZ = frame.oz + frame.fz * opts.Lt;
  const alpha = baseSlope(lipZ);
  let thetaRel = Math.atan(Math.tan((opts.lipDeg * Math.PI) / 180) + alpha);
  let R = opts.Lt / Math.sin(thetaRel);
  let H = R * (1 - Math.cos(thetaRel));
  if (opts.absoluteH !== undefined) {
    // choose the arc so the lip reaches exactly absoluteH
    // H/Lt = tan(theta/2)
    thetaRel = 2 * Math.atan(opts.absoluteH / opts.Lt);
    R = opts.Lt / Math.sin(thetaRel);
    H = opts.absoluteH;
  }
  const deckH = Math.max(0, H - (opts.deckDrop ?? 0.25));
  const deckLen = opts.deckLen ?? 0;
  const fadeLen = opts.fadeLen ?? 0;
  const backK = opts.backK ?? 1.2;
  const sEnd =
    opts.kind === 'jump' ? opts.Lt + deckLen + fadeLen : opts.Lt + H / backK;
  const f: RampFeature = {
    kind: opts.kind,
    id: 0,
    name: opts.name,
    size: opts.size,
    frame,
    width: opts.width,
    sideK: opts.sideK ?? 0.95,
    R,
    Lt: opts.Lt,
    H,
    deckH,
    deckLen,
    fadeLen,
    backK,
    sEnd,
    minX: 0,
    maxX: 0,
    minZ: 0,
    maxZ: 0,
    lipDeg: opts.lipDeg,
    speedLo: 0,
    speedHi: 0,
    knuckleS: opts.Lt + deckLen,
    landEndS: sEnd,
  };
  finalizeRampBounds(f);
  return f;
}

// ---------------------------------------------------------------------------
// Course assembly

export const ramps: RampFeature[] = [];
export const rails: RailFeature[] = [];
export const trees: TreeInstance[] = [];
export const rocks: RockInstance[] = [];

const BUCKET = 10;
const NB = Math.ceil((WORLD.maxZ - WORLD.minZ) / BUCKET) + 1;
const rampBuckets: number[][] = Array.from({ length: NB }, () => []);
const railBuckets: number[][] = Array.from({ length: NB }, () => []);
const TREE_CELL = 8;
const treeGrid = new Map<number, number[]>();

function bucketRange(minZ: number, maxZ: number): [number, number] {
  const a = clamp(Math.floor((minZ - WORLD.minZ) / BUCKET), 0, NB - 1);
  const b = clamp(Math.floor((maxZ - WORLD.minZ) / BUCKET), 0, NB - 1);
  return [a, b];
}

function addRamp(f: RampFeature) {
  f.id = ramps.length;
  ramps.push(f);
  const [a, b] = bucketRange(f.minZ, f.maxZ);
  for (let i = a; i <= b; i++) rampBuckets[i].push(f.id);
}

function addRail(r: RailFeature) {
  r.id = rails.length;
  rails.push(r);
  const [a, b] = bucketRange(r.minZ - 1, r.maxZ + 1);
  for (let i = a; i <= b; i++) railBuckets[i].push(r.id);
}

function straightFrame(x: number, z: number): Frame {
  return { ox: x, oz: z, fx: 0, fz: 1 };
}

function angledFrame(x: number, z: number, yawDeg: number): Frame {
  const a = (yawDeg * Math.PI) / 180;
  return { ox: x, oz: z, fx: Math.sin(a), fz: Math.cos(a) };
}

/** Rail defined by local control points (s, v, heightAboveSnow), with a ride-on ramp. */
function buildRail(opts: {
  name: string;
  kind: RailKind;
  x: number;
  z: number;
  yawDeg?: number;
  pts: [number, number, number][];
  width?: number;
  color?: number;
  ramp?: boolean;
}) {
  const frame = opts.yawDeg ? angledFrame(opts.x, opts.z, opts.yawDeg) : straightFrame(opts.x, opts.z);
  const startH = opts.pts[0][2];
  let rampLen = 0;
  if (opts.ramp !== false && startH > 0.3) {
    rampLen = clamp(startH / Math.tan((7 * Math.PI) / 180), 3.2, 10);
    const rampFrame: Frame = { ...frame, ox: frame.ox - frame.fx * rampLen, oz: frame.oz - frame.fz * rampLen };
    const r = makeRamp({
      kind: 'onramp',
      name: opts.name + ' ramp',
      size: 'side',
      frame: rampFrame,
      width: opts.kind === 'box' ? 2.6 : 2.2,
      lipDeg: 0,
      Lt: rampLen,
      absoluteH: startH - 0.04,
      backK: 1.4,
      sideK: 1.1,
    });
    addRamp(r);
  }
  // densify polyline (every ~1m) so the rail follows the terrain shape exactly
  const pts: number[] = [];
  for (let i = 0; i < opts.pts.length - 1; i++) {
    const [s0, v0, h0] = opts.pts[i];
    const [s1, v1, h1] = opts.pts[i + 1];
    const segLen = Math.hypot(s1 - s0, v1 - v0);
    const n = Math.max(1, Math.ceil(segLen / 1.0));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const s = s0 + (s1 - s0) * t;
      const v = v0 + (v1 - v0) * t;
      const h = h0 + (h1 - h0) * t;
      const w = toWorld(frame, s, v);
      pts.push(w.x, terrainHeight(w.x, w.z) + h, w.z);
    }
  }
  {
    const [s, v, h] = opts.pts[opts.pts.length - 1];
    const w = toWorld(frame, s, v);
    pts.push(w.x, terrainHeight(w.x, w.z) + h, w.z);
  }
  const cum = [0];
  for (let i = 3; i < pts.length; i += 3) {
    const d = Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2], pts[i + 2] - pts[i - 1]);
    cum.push(cum[cum.length - 1] + d);
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pts.length; i += 3) {
    minX = Math.min(minX, pts[i]);
    maxX = Math.max(maxX, pts[i]);
    minZ = Math.min(minZ, pts[i + 2]);
    maxZ = Math.max(maxZ, pts[i + 2]);
  }
  const width = opts.width ?? (opts.kind === 'box' ? 0.6 : 0.08);
  addRail({
    kind: opts.kind,
    id: 0,
    name: opts.name,
    pts,
    cum,
    length: cum[cum.length - 1],
    width,
    minX: minX - width,
    maxX: maxX + width,
    minZ: minZ - width,
    maxZ: maxZ + width,
    color: opts.color ?? (opts.kind === 'box' ? 0x2b6cff : 0xd8dde6),
  });
}

/** Ballistic flight from a ramp lip. Returns landing s (feature-local) and impact data. */
export function simulateFlight(
  f: RampFeature,
  speed: number,
  pop: number,
): { s: number; normalImpact: number; airtime: number } {
  const lipS = f.Lt;
  const lipW = toWorld(f.frame, lipS, 0);
  const groundAt = (s: number) => {
    const w = toWorld(f.frame, s, 0);
    return groundHeight(w.x, w.z);
  };
  const y0 = groundAt(lipS - 0.001);
  const slope = (groundAt(lipS - 0.001) - groundAt(lipS - 0.05)) / 0.049;
  const ang = Math.atan(slope);
  let vs = Math.cos(ang) * speed - Math.sin(ang) * pop;
  let vy = Math.sin(ang) * speed + Math.cos(ang) * pop;
  let s = lipS;
  let y = y0 + 0.02;
  const dt = 1 / 240;
  let t = 0;
  void lipW;
  while (t < 8) {
    const sp = Math.hypot(vs, vy);
    vs -= DRAG_AIR * sp * vs * dt;
    vy -= (GRAVITY + DRAG_AIR * sp * vy) * dt;
    s += vs * dt;
    y += vy * dt;
    t += dt;
    const g = groundAt(s);
    if (y <= g && t > 0.05) {
      const gs = (groundAt(s + 0.05) - groundAt(s - 0.05)) / 0.1;
      const nl = Math.hypot(1, gs);
      const nx = -gs / nl;
      const ny = 1 / nl;
      const normalImpact = -(vs * nx + vy * ny);
      return { s, normalImpact, airtime: t };
    }
  }
  return { s, normalImpact: 99, airtime: t };
}

function designJump(opts: {
  name: string;
  size: JumpSize;
  laneX: number;
  knuckleZ: number;
  lipDeg: number;
  Lt: number;
  width: number;
  designSpeed: number;
  designPop: number;
  targetIntoLanding: number;
  steepLen: number;
}) {
  // search the gap length (lip -> knuckle) so the design speed lands at the target
  let best: RampFeature | null = null;
  let bestErr = Infinity;
  for (let gap = 2; gap <= 40; gap += 0.5) {
    const lipZ = opts.knuckleZ - gap;
    const frame = straightFrame(opts.laneX, lipZ - opts.Lt);
    const deckLen = gap + 1.5;
    const f = makeRamp({
      kind: 'jump',
      name: opts.name,
      size: opts.size,
      frame,
      width: opts.width,
      lipDeg: opts.lipDeg,
      Lt: opts.Lt,
      deckLen,
      fadeLen: 0,
      deckDrop: 0.3,
    });
    f.fadeLen = 9 + f.deckH * 3.5;
    f.sEnd = f.Lt + f.deckLen + f.fadeLen;
    f.knuckleS = opts.Lt + gap;
    f.landEndS = opts.Lt + gap + 7 + opts.steepLen;
    finalizeRampBounds(f);
    // temporarily register for flight simulation
    addRamp(f);
    const res = simulateFlight(f, opts.designSpeed, opts.designPop);
    removeLastRamp();
    const err = Math.abs(res.s - (f.knuckleS + opts.targetIntoLanding));
    if (err < bestErr) {
      bestErr = err;
      best = f;
    }
  }
  const f = best!;
  addRamp(f);
  // speed window: slowest speed that clears the knuckle, fastest that lands before the landing ends
  let lo = 0;
  let hi = 0;
  for (let v = 5; v <= 30; v += 0.25) {
    const r = simulateFlight(f, v, 4);
    if (!lo && r.s >= f.knuckleS + 1.5) lo = v;
    if (r.s <= f.landEndS - 2) hi = v;
  }
  f.speedLo = lo;
  f.speedHi = Math.max(hi, lo + 1);
}

function removeLastRamp() {
  const f = ramps.pop()!;
  const [a, b] = bucketRange(f.minZ, f.maxZ);
  for (let i = a; i <= b; i++) {
    const arr = rampBuckets[i];
    const k = arr.lastIndexOf(f.id);
    if (k >= 0) arr.splice(k, 1);
  }
}

function buildCourse() {
  // --- Warmup side hits
  const sideHits: [number, number][] = [
    [95, -1], [140, 1], [185, -1], [228, 1],
    [960, 1], [1005, -1], [1050, 1],
  ];
  for (const [z, side] of sideHits) {
    const hw = halfWidth(z);
    const x = centerX(z) + side * (hw - 9);
    addRamp(
      makeRamp({
        kind: 'kicker',
        name: 'Side Hit',
        size: 'side',
        frame: angledFrame(x, z, -side * 22),
        width: 5,
        lipDeg: 18,
        Lt: 4.2,
        backK: 0.9,
      }),
    );
  }

  // --- Rail Garden
  const lane = (z: number, off: number) => centerX(z) + off;
  const L = -17;
  const R = 17;
  buildRail({ name: 'Flat Box', kind: 'box', x: lane(292, L), z: 292, pts: [[0, 0, 0.5], [10, 0, 0.5]] });
  buildRail({ name: 'Flat Rail', kind: 'rail', x: lane(292, 0), z: 292, pts: [[0, 0, 0.6], [10, 0, 0.6]] });
  buildRail({ name: 'Down Box', kind: 'box', x: lane(292, R), z: 292, pts: [[0, 0, 1.0], [10, 0, 0.4]], color: 0xff5a36 });

  buildRail({ name: 'Kinked Rail', kind: 'rail', x: lane(356, L), z: 356, pts: [[0, 0, 0.75], [5, 0, 0.75], [11, 0, 0.3]] });
  buildRail({ name: 'Rainbow Box', kind: 'box', x: lane(356, 0), z: 356, pts: [[0, 0, 0.5], [3, 0, 0.95], [6, 0, 1.15], [9, 0, 0.95], [12, 0, 0.5]], color: 0xffc21a });
  buildRail({ name: 'Down Rail', kind: 'rail', x: lane(356, R), z: 356, pts: [[0, 0, 1.15], [12, 0, 0.35]] });

  buildRail({ name: 'Long Box', kind: 'box', x: lane(420, L), z: 420, pts: [[0, 0, 0.5], [16, 0, 0.5]], color: 0x19c37d });
  buildRail({ name: 'Flat-Down-Flat', kind: 'rail', x: lane(420, 0), z: 420, pts: [[0, 0, 0.8], [4, 0, 0.8], [9, 0, 0.35], [14, 0, 0.35]] });
  buildRail({ name: 'C-Rail', kind: 'rail', x: lane(420, R), z: 420, pts: [[0, 0, 0.6], [4, 1.2, 0.6], [8, 1.6, 0.6], [12, 1.2, 0.6], [16, 0, 0.6]] });

  buildRail({ name: 'Down-Flat-Down', kind: 'rail', x: lane(486, L), z: 486, pts: [[0, 0, 1.1], [4, 0, 0.7], [8, 0, 0.7], [12, 0, 0.3]] });
  buildRail({ name: 'Wide Box', kind: 'box', x: lane(486, 0), z: 486, pts: [[0, 0, 0.55], [14, 0, 0.55]], width: 1.1, color: 0x8a4dff });
  buildRail({ name: 'Long Flat Rail', kind: 'rail', x: lane(486, R), z: 486, pts: [[0, 0, 0.65], [15, 0, 0.65]] });

  // --- Jump Line (S / M / L lanes on each terrace)
  for (const [i, t] of TERRACES.entries()) {
    if (t.zone === 'jump') {
      const x0 = centerX(t.knuckleZ);
      designJump({ name: 'Small Jump', size: 'S', laneX: x0 - 21, knuckleZ: t.knuckleZ, lipDeg: 23, Lt: 5, width: 6.5, designSpeed: 10.5, designPop: 4.2, targetIntoLanding: 8, steepLen: t.steepLen });
      designJump({ name: 'Medium Jump', size: 'M', laneX: x0, knuckleZ: t.knuckleZ, lipDeg: 26, Lt: 7, width: 8.5, designSpeed: 12, designPop: 4.4, targetIntoLanding: 10, steepLen: t.steepLen });
      designJump({ name: 'Large Jump', size: 'L', laneX: x0 + 21, knuckleZ: t.knuckleZ, lipDeg: 28, Lt: 8.5, width: 10, designSpeed: 13, designPop: 4.6, targetIntoLanding: 12, steepLen: t.steepLen });
    } else {
      const x0 = centerX(t.knuckleZ);
      designJump({ name: 'Pro Jump', size: 'XL', laneX: x0 + 2, knuckleZ: t.knuckleZ, lipDeg: 29, Lt: 10.5, width: 12, designSpeed: 14.5, designPop: 4.8, targetIntoLanding: 15, steepLen: t.steepLen });
      designJump({ name: 'Medium Jump', size: 'M', laneX: x0 - 26, knuckleZ: t.knuckleZ, lipDeg: 26, Lt: 7, width: 8.5, designSpeed: 12, designPop: 4.4, targetIntoLanding: 12, steepLen: t.steepLen });
      // rails on the run-in flats of the pro line
      const rz = t.knuckleZ - 70;
      if (i % 2 === 0) {
        buildRail({ name: 'Pro Down Rail', kind: 'rail', x: lane(rz, 27), z: rz, pts: [[0, 0, 1.3], [6, 0, 0.9], [18, 0, 0.4]] });
      } else {
        buildRail({ name: 'Mega Box', kind: 'box', x: lane(rz, 27), z: rz, pts: [[0, 0, 0.7], [20, 0, 0.7]], width: 0.8, color: 0xff2e88 });
      }
    }
  }

  // --- Run Out snow boxes (flush, butter practice)
  buildRail({ name: 'Butter Box', kind: 'box', x: lane(1540, -12), z: 1540, pts: [[0, 0, 0.16], [8, 0, 0.16]], width: 1.0, color: 0x00b3c7, ramp: false });
  buildRail({ name: 'Butter Box', kind: 'box', x: lane(1572, 12), z: 1572, pts: [[0, 0, 0.16], [8, 0, 0.16]], width: 1.0, color: 0x00b3c7, ramp: false });

  buildForest();
}

// ---------------------------------------------------------------------------
// Lift line

export interface LiftLine {
  towers: { x: number; y: number; z: number }[];
  bottom: { x: number; y: number; z: number };
  top: { x: number; y: number; z: number };
}

function liftX(z: number): number {
  const t = (z - WORLD.liftTopZ) / (WORLD.liftBottomZ - WORLD.liftTopZ);
  return 92 + t * 34;
}

export const lift: LiftLine = (() => {
  const towers: { x: number; y: number; z: number }[] = [];
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const z = WORLD.liftTopZ + ((WORLD.liftBottomZ - WORLD.liftTopZ) * i) / n;
    const x = liftX(z);
    towers.push({ x, y: terrainHeight(x, z) + 11, z });
  }
  // make sure the cable clears the ground between towers
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < towers.length - 1; i++) {
      const a = towers[i];
      const b = towers[i + 1];
      for (let k = 1; k < 8; k++) {
        const t = k / 8;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const cy = a.y + (b.y - a.y) * t - 2.6;
        const need = terrainHeight(x, z) + 4;
        if (cy < need) {
          a.y += need - cy;
          b.y += need - cy;
        }
      }
    }
  }
  const bz = WORLD.liftBottomZ;
  const tz = WORLD.liftTopZ;
  return {
    towers,
    bottom: { x: liftX(bz), y: terrainHeight(liftX(bz), bz), z: bz },
    top: { x: liftX(tz), y: terrainHeight(liftX(tz), tz), z: tz },
  };
})();

// ---------------------------------------------------------------------------
// Forest

function treeKey(ix: number, iz: number) {
  return ix * 100003 + iz;
}

function nearFeature(x: number, z: number, pad: number): boolean {
  for (const f of ramps) {
    if (x > f.minX - pad && x < f.maxX + pad && z > f.minZ - pad && z < f.maxZ + pad) return true;
  }
  for (const r of rails) {
    if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return true;
  }
  return false;
}

function buildForest() {
  const rnd = mulberry32(WORLD.seed ^ 0x5eed);
  const target = 3600;
  let attempts = 0;
  while (trees.length < target && attempts < 60000) {
    attempts++;
    const z = WORLD.minZ + 20 + rnd() * (WORLD.maxZ - WORLD.minZ - 40);
    const x = WORLD.minX + 20 + rnd() * (WORLD.maxX - WORLD.minX - 40);
    const off = offPisteFactor(x, z);
    const d = Math.abs(x - centerX(z));
    const hw = halfWidth(z);
    if (d < hw + 3) {
      // sparse edge trees only outside the park
      if (parkMask(z) > 0.2 || d < hw - 1 || rnd() > 0.15) continue;
    }
    if (Math.abs(x - liftX(z)) < 9 && z > WORLD.liftTopZ - 30 && z < WORLD.liftBottomZ + 30) continue;
    if (z > 1615 && z < 1820 && d < 110) continue; // base village clearing
    if (z < 25 && z > -95 && d < 60) continue; // summit clearing
    // density modulation for natural clumps
    const clump = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * Math.cos(z * 0.037 - x * 0.01);
    if (rnd() > 0.25 + 0.75 * clump * Math.max(0.35, off)) continue;
    if (nearFeature(x, z, 6)) continue;
    const y = terrainHeight(x, z);
    const scale = 0.75 + rnd() * 0.75 + (off > 0.8 ? rnd() * 0.4 : 0);
    const t: TreeInstance = { x, y, z, scale, kind: rnd() < 0.82 ? 0 : 1, rot: rnd() * Math.PI * 2 };
    trees.push(t);
    const k = treeKey(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL));
    let cell = treeGrid.get(k);
    if (!cell) treeGrid.set(k, (cell = []));
    cell.push(trees.length - 1);
  }
  let r = 0;
  while (rocks.length < 420 && r < 20000) {
    r++;
    const z = WORLD.minZ + rnd() * (WORLD.maxZ - WORLD.minZ);
    const x = WORLD.minX + rnd() * (WORLD.maxX - WORLD.minX);
    if (offPisteFactor(x, z) < 0.7) continue;
    if (Math.abs(x - liftX(z)) < 8) continue;
    rocks.push({ x, y: terrainHeight(x, z), z, scale: 0.6 + rnd() * 2.2, rot: rnd() * 6.28 });
  }
}

// ---------------------------------------------------------------------------
// Ground queries

export function groundHeight(x: number, z: number): number {
  let h = terrainHeight(x, z);
  const bi = Math.floor((z - WORLD.minZ) / BUCKET);
  if (bi >= 0 && bi < NB) {
    const list = rampBuckets[bi];
    let bump = 0;
    for (let i = 0; i < list.length; i++) {
      const b = rampBump(ramps[list[i]], x, z);
      if (b > bump) bump = b;
    }
    h += bump;
  }
  return h;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

const NEPS = 0.12;
/** one-sided difference across discontinuities (lips, box edges), central otherwise */
function slopeAcross(hm: number, h0: number, hp: number): number {
  const fwd = hp - h0;
  const back = h0 - hm;
  if (Math.abs(fwd - back) > 0.05) return (Math.abs(fwd) < Math.abs(back) ? fwd : back) / NEPS;
  return (hp - hm) / (2 * NEPS);
}

export function groundNormal(x: number, z: number, out: Vec3Like): Vec3Like {
  const h0 = groundHeight(x, z);
  const gx = slopeAcross(groundHeight(x - NEPS, z), h0, groundHeight(x + NEPS, z));
  const gz = slopeAcross(groundHeight(x, z - NEPS), h0, groundHeight(x, z + NEPS));
  const nx = -gx;
  const nz = -gz;
  const l = Math.hypot(nx, 1, nz);
  out.x = nx / l;
  out.y = 1 / l;
  out.z = nz / l;
  return out;
}

/** If (x,z) is on a takeoff ramp, returns the ramp and distance to its lip. */
export function rampAt(x: number, z: number): { ramp: RampFeature; s: number; v: number } | null {
  const bi = Math.floor((z - WORLD.minZ) / BUCKET);
  if (!(bi >= 0 && bi < NB)) return null; // also rejects NaN
  for (const id of rampBuckets[bi]) {
    const f = ramps[id];
    if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
    const { s, v } = toLocal(f.frame, x, z);
    if (s > -2 && s < f.Lt + 0.4 && Math.abs(v) < f.width * 0.5 + 0.5) return { ramp: f, s, v };
  }
  return null;
}

/** Next jump ahead of the skier in its lane (for the HUD speed guide). */
export function jumpAhead(x: number, z: number, maxDist: number): { ramp: RampFeature; dist: number } | null {
  let best: { ramp: RampFeature; dist: number } | null = null;
  for (const f of ramps) {
    if (f.kind !== 'jump') continue;
    const { s, v } = toLocal(f.frame, x, z);
    const dist = f.Lt - s;
    if (dist < -0.5 || dist > maxDist) continue;
    if (Math.abs(v) > f.width * 0.5 + 3) continue;
    if (!best || dist < best.dist) best = { ramp: f, dist };
  }
  return best;
}

export function railsNear(x: number, z: number, pad: number, out: RailFeature[]): RailFeature[] {
  out.length = 0;
  const bi = Math.floor((z - WORLD.minZ) / BUCKET);
  if (!(bi >= 0 && bi < NB)) return out; // also rejects NaN
  for (const id of railBuckets[bi]) {
    const r = rails[id];
    if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) out.push(r);
  }
  return out;
}

export interface RailHit {
  rail: RailFeature;
  seg: number;
  t: number;
  dist: number; // horizontal distance from the rail line
  along: number; // distance along the rail from its start
  y: number; // rail surface height at the closest point
  dirX: number;
  dirY: number;
  dirZ: number;
}

export function closestOnRail(r: RailFeature, x: number, z: number, out: RailHit): RailHit {
  let bestD = Infinity;
  const p = r.pts;
  for (let i = 0; i < p.length - 3; i += 3) {
    const ax = p[i], ay = p[i + 1], az = p[i + 2];
    const bx = p[i + 3], by = p[i + 4], bz = p[i + 5];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 0 ? ((x - ax) * dx + (z - az) * dz) / len2 : 0;
    t = clamp(t, 0, 1);
    const cx = ax + dx * t;
    const cz = az + dz * t;
    const d = Math.hypot(x - cx, z - cz);
    if (d < bestD) {
      bestD = d;
      const seg = i / 3;
      const segLen = r.cum[seg + 1] - r.cum[seg];
      const dy = by - ay;
      const l3 = Math.hypot(dx, dy, dz) || 1;
      out.rail = r;
      out.seg = seg;
      out.t = t;
      out.dist = d;
      out.along = r.cum[seg] + segLen * t;
      out.y = ay + dy * t;
      out.dirX = dx / l3;
      out.dirY = dy / l3;
      out.dirZ = dz / l3;
    }
  }
  return out;
}

/** Point on rail at a distance along it. */
export function railPointAt(r: RailFeature, along: number, out: RailHit): RailHit {
  const a = clamp(along, 0, r.length);
  let seg = 0;
  while (seg < r.cum.length - 2 && r.cum[seg + 1] < a) seg++;
  const segLen = r.cum[seg + 1] - r.cum[seg] || 1;
  const t = (a - r.cum[seg]) / segLen;
  const p = r.pts;
  const i = seg * 3;
  const dx = p[i + 3] - p[i], dy = p[i + 4] - p[i + 1], dz = p[i + 5] - p[i + 2];
  const l = Math.hypot(dx, dy, dz) || 1;
  out.rail = r;
  out.seg = seg;
  out.t = t;
  out.dist = 0;
  out.along = a;
  out.y = p[i + 1] + dy * t;
  out.dirX = dx / l;
  out.dirY = dy / l;
  out.dirZ = dz / l;
  (out as RailHit & { x?: number; z?: number }).x = p[i] + dx * t;
  (out as RailHit & { x?: number; z?: number }).z = p[i + 2] + dz * t;
  return out;
}

export function treeCollision(x: number, z: number, radius: number): TreeInstance | null {
  const ix = Math.floor(x / TREE_CELL);
  const iz = Math.floor(z / TREE_CELL);
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const cell = treeGrid.get(treeKey(ix + a, iz + b));
      if (!cell) continue;
      for (const id of cell) {
        const t = trees[id];
        const r = 0.35 * t.scale + radius;
        const dx = t.x - x;
        const dz = t.z - z;
        if (dx * dx + dz * dz < r * r) return t;
      }
    }
  }
  return null;
}

export function spawnPoint(): { x: number; y: number; z: number; heading: number } {
  const z = WORLD.spawnZ;
  const x = centerX(z);
  return { x, y: groundHeight(x, z), z, heading: 0 };
}

/** Safe respawn spot near a given z on the groomed centre line. */
export function respawnPoint(z: number): { x: number; y: number; z: number; heading: number } {
  let zz = clamp(z - 6, WORLD.spawnZ, WORLD.finishZ - 5);
  // never respawn on top of a feature
  for (let k = 0; k < 40; k++) {
    const x = centerX(zz) - 8;
    if (!nearFeature(x, zz, 3)) return { x, y: groundHeight(x, zz), z: zz, heading: 0 };
    zz -= 4;
  }
  const x = centerX(zz);
  return { x, y: groundHeight(x, zz), z: zz, heading: 0 };
}

buildCourse();

export const COURSE_INFO = {
  rampCount: ramps.length,
  railCount: rails.length,
  treeCount: trees.length,
};
