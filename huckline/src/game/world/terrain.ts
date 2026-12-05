// The mountain: a deterministic heightfield. Downhill is +Z, up is +Y.
// The base profile is built by integrating a slope-angle profile so that
// park zones can contain terraced landings (flat run-in, knuckle, steep landing).

import { Noise2D, smoothstep, clamp, lerp } from './noise';

export const WORLD = {
  minX: -520,
  maxX: 520,
  minZ: -320,
  maxZ: 2000,
  spawnZ: -10,
  startGateZ: 4,
  finishZ: 1655,
  liftBottomZ: 1712,
  liftTopZ: -46,
  seed: 7341,
};

export type ZoneKind = 'start' | 'groomed' | 'park' | 'finish';

export interface Zone {
  name: string;
  kind: ZoneKind;
  z0: number;
  z1: number;
  halfWidth: number;
}

export const ZONES: Zone[] = [
  { name: 'Summit', kind: 'start', z0: -320, z1: 30, halfWidth: 38 },
  { name: 'Warmup Rollers', kind: 'groomed', z0: 30, z1: 255, halfWidth: 46 },
  { name: 'Rail Garden', kind: 'park', z0: 255, z1: 545, halfWidth: 60 },
  { name: 'Jump Line', kind: 'park', z0: 545, z1: 905, halfWidth: 62 },
  { name: 'Ridge Run', kind: 'groomed', z0: 905, z1: 1110, halfWidth: 46 },
  { name: 'Pro Line', kind: 'park', z0: 1110, z1: 1505, halfWidth: 64 },
  { name: 'Run Out', kind: 'groomed', z0: 1505, z1: 1630, halfWidth: 52 },
  { name: 'Base Village', kind: 'finish', z0: 1630, z1: 2000, halfWidth: 75 },
];

/** Terraced landings (knuckle z positions) used by the jump lines. */
export interface Terrace {
  knuckleZ: number;
  flatDeg: number;
  steepDeg: number;
  steepLen: number;
  zone: 'jump' | 'pro';
}

export const TERRACES: Terrace[] = [
  { knuckleZ: 640, flatDeg: 4.5, steepDeg: 29, steepLen: 20, zone: 'jump' },
  { knuckleZ: 742, flatDeg: 4.5, steepDeg: 29, steepLen: 20, zone: 'jump' },
  { knuckleZ: 844, flatDeg: 4.5, steepDeg: 29, steepLen: 20, zone: 'jump' },
  { knuckleZ: 1202, flatDeg: 6, steepDeg: 31, steepLen: 30, zone: 'pro' },
  { knuckleZ: 1322, flatDeg: 6, steepDeg: 31, steepLen: 30, zone: 'pro' },
  { knuckleZ: 1442, flatDeg: 6, steepDeg: 31, steepLen: 30, zone: 'pro' },
];

const KNUCKLE_LEN = 7;
const BOTTOM_LEN = 13;

function buildSlopeKeys(): [number, number][] {
  const keys: [number, number][] = [
    [-320, 3],
    [-60, 4],
    [8, 5],
    [42, 17],
    [240, 17],
    [272, 10],
    [535, 10],
    [558, 6],
  ];
  for (const t of TERRACES.filter((t) => t.zone === 'jump')) {
    keys.push([t.knuckleZ, t.flatDeg]);
    keys.push([t.knuckleZ + KNUCKLE_LEN, t.steepDeg]);
    keys.push([t.knuckleZ + KNUCKLE_LEN + t.steepLen, t.steepDeg]);
    keys.push([t.knuckleZ + KNUCKLE_LEN + t.steepLen + BOTTOM_LEN, t.flatDeg]);
  }
  keys.push([900, 6], [928, 19], [1085, 19], [1112, 8]);
  for (const t of TERRACES.filter((t) => t.zone === 'pro')) {
    keys.push([t.knuckleZ, t.flatDeg]);
    keys.push([t.knuckleZ + KNUCKLE_LEN + 1, t.steepDeg]);
    keys.push([t.knuckleZ + KNUCKLE_LEN + 1 + t.steepLen, t.steepDeg]);
    keys.push([t.knuckleZ + KNUCKLE_LEN + 1 + t.steepLen + BOTTOM_LEN + 2, t.flatDeg]);
  }
  keys.push([1500, 8], [1515, 12], [1598, 12], [1640, 3], [1720, 2], [2000, 2]);
  keys.sort((a, b) => a[0] - b[0]);
  return keys;
}

export const SLOPE_KEYS = buildSlopeKeys();

const TABLE_RES = 0.5;
const TABLE_N = Math.ceil((WORLD.maxZ - WORLD.minZ) / TABLE_RES) + 2;
const baseTable = new Float32Array(TABLE_N);
const slopeTable = new Float32Array(TABLE_N);
const centerTable = new Float32Array(TABLE_N);
const halfWidthTable = new Float32Array(TABLE_N);
const parkTable = new Float32Array(TABLE_N);
const rollerTable = new Float32Array(TABLE_N);

function slopeDegAt(z: number): number {
  const k = SLOPE_KEYS;
  if (z <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (z <= k[i][0]) {
      const t = (z - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
      // smooth interpolation keeps curvature continuous at the keys
      const s = t * t * (3 - 2 * t);
      return lerp(k[i - 1][1], k[i][1], s);
    }
  }
  return k[k.length - 1][1];
}

function zoneBlend(z: number, pick: (zn: Zone) => number, blend: number): number {
  // Weighted blend of zone values with soft borders.
  let wsum = 0;
  let vsum = 0;
  for (const zn of ZONES) {
    const w = smoothstep(zn.z0 - blend, zn.z0 + blend, z) * (1 - smoothstep(zn.z1 - blend, zn.z1 + blend, z));
    if (w > 0) {
      wsum += w;
      vsum += w * pick(zn);
    }
  }
  return wsum > 0 ? vsum / wsum : pick(ZONES[0]);
}

const noise = new Noise2D(WORLD.seed);
const noise2 = new Noise2D(WORLD.seed + 101);

(function buildTables() {
  let h = 0;
  // integrate from z = 0 outward so that base height(0) == 0
  const i0 = Math.round((0 - WORLD.minZ) / TABLE_RES);
  for (let i = 0; i < TABLE_N; i++) {
    const z = WORLD.minZ + i * TABLE_RES;
    slopeTable[i] = Math.tan((slopeDegAt(z) * Math.PI) / 180);
  }
  baseTable[i0] = 0;
  h = 0;
  for (let i = i0 + 1; i < TABLE_N; i++) {
    h -= 0.5 * (slopeTable[i] + slopeTable[i - 1]) * TABLE_RES;
    baseTable[i] = h;
  }
  h = 0;
  for (let i = i0 - 1; i >= 0; i--) {
    h += 0.5 * (slopeTable[i] + slopeTable[i + 1]) * TABLE_RES;
    baseTable[i] = h;
  }
  for (let i = 0; i < TABLE_N; i++) {
    const z = WORLD.minZ + i * TABLE_RES;
    const park = zoneBlend(z, (zn) => (zn.kind === 'park' ? 1 : 0), 22);
    parkTable[i] = park;
    halfWidthTable[i] = zoneBlend(z, (zn) => zn.halfWidth, 30);
    const amp = lerp(1, 0.12, park);
    centerTable[i] = amp * (24 * Math.sin(z / 230 + 0.3) + 8 * Math.sin(z / 91 + 2.2)) - 8;
    const r1 = smoothstep(55, 75, z) * (1 - smoothstep(215, 238, z));
    const r2 = smoothstep(940, 960, z) * (1 - smoothstep(1060, 1080, z));
    const r3 = smoothstep(1520, 1530, z) * (1 - smoothstep(1580, 1592, z));
    rollerTable[i] = Math.max(r1, r2, r3 * 0.7);
  }
})();

function sampleTable(tab: Float32Array, z: number): number {
  const f = (clamp(z, WORLD.minZ, WORLD.maxZ) - WORLD.minZ) / TABLE_RES;
  const i = Math.floor(f);
  const t = f - i;
  const a = tab[i];
  const b = tab[Math.min(i + 1, TABLE_N - 1)];
  return a + (b - a) * t;
}

export function baseHeight(z: number): number {
  if (z < WORLD.minZ) return baseTable[0] + (WORLD.minZ - z) * slopeTable[0];
  if (z > WORLD.maxZ) return baseTable[TABLE_N - 1] - (z - WORLD.maxZ) * slopeTable[TABLE_N - 1];
  return sampleTable(baseTable, z);
}

/** Downhill gradient (tan of slope angle) of the base profile. */
export function baseSlope(z: number): number {
  return sampleTable(slopeTable, z);
}

export function centerX(z: number): number {
  return sampleTable(centerTable, z);
}

export function halfWidth(z: number): number {
  return sampleTable(halfWidthTable, z);
}

export function parkMask(z: number): number {
  return sampleTable(parkTable, z);
}

export function zoneAt(z: number): Zone {
  for (const zn of ZONES) if (z >= zn.z0 && z < zn.z1) return zn;
  return z < ZONES[0].z0 ? ZONES[0] : ZONES[ZONES.length - 1];
}

/** Natural terrain height (without park features). */
/** Height of the valley walls beyond the groomed edge: a firm bank close in, then 25-30 degree mountainsides. */
function wallRise(e: number): number {
  if (e <= 40) return 0.032 * Math.pow(e, 1.5) + 0.0012 * e * e;
  const u = e - 40;
  return 10.016 + 0.4 * u + (0.00045 * u * u) / (1 + u / 400);
}

export function terrainHeight(x: number, z: number): number {
  const base = baseHeight(z);
  const cx = centerX(z);
  const d = x - cx;
  const ad = Math.abs(d);
  const hw = halfWidth(z);
  const pm = parkMask(z);

  const bowlK = lerp(0.0011, 0.00012, pm);
  let lat: number;
  if (ad < hw) {
    lat = bowlK * d * d;
  } else {
    const e = ad - hw;
    lat = bowlK * hw * hw + 2 * bowlK * hw * e + wallRise(e);
  }

  const off = smoothstep(hw - 3, hw + 28, ad);
  let h = base + lat;
  if (off > 0) {
    const big = noise.fbm(x * 0.011, z * 0.011, 4) * 15;
    const mid = noise2.fbm(x * 0.045, z * 0.045, 3) * 2.6;
    h += off * (big + mid + 4);
  }
  const groomFactor = (1 - off) * (1 - pm);
  if (groomFactor > 0) {
    h += groomFactor * noise.fbm(x * 0.022 + 31.7, z * 0.022 - 4.1, 3) * 0.55;
  }
  const roll = sampleTable(rollerTable, z);
  if (roll > 0) {
    const edge = 1 - smoothstep(hw - 10, hw, ad);
    h += roll * edge * 0.95 * Math.sin(((z + 0.18 * d) * Math.PI * 2) / 27);
  }
  return h;
}

/** Off-piste factor 0 (groomed) .. 1 (backcountry). */
export function offPisteFactor(x: number, z: number): number {
  const d = Math.abs(x - centerX(z));
  return smoothstep(halfWidth(z) - 3, halfWidth(z) + 28, d);
}

export function terrainNoise(): Noise2D {
  return noise;
}

const ridgeNoise = new Noise2D(WORLD.seed + 977);

/** Height used only for rendering distant scenery: the playable terrain plus big peaks far away. */
export function sceneryHeight(x: number, z: number): number {
  const cz = clamp(z, -200, 1900);
  const dRun = Math.hypot(x - centerX(cz), z - cz);
  const h = terrainHeight(x, z);
  const far = smoothstep(380, 1400, dRun);
  if (far <= 0) return h;
  const peaks = ridgeNoise.ridged(x * 0.0011 + 3.1, z * 0.0011 - 1.7, 5) * 900;
  return h + far * (peaks - 120);
}
