// Chunked terrain meshes + snow shader + park feature meshes (kickers, tables, rails, boxes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic } from './mergeStatic';
import { sceneryHeight, centerX, offPisteFactor, parkMask } from '../world/terrain';
import { ramps, rails, rampBump, toWorld, toLocal, type RampFeature, type RailFeature } from '../world/course';
import { clamp } from '../world/noise';
import { snowNormalMap } from './textures';

let sharedNormal: THREE.Texture | null = null;

export function createSnowMaterial(opts: { feature?: boolean } = {}): THREE.MeshStandardMaterial {
  sharedNormal ??= snowNormalMap();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    normalMap: sharedNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  if (opts.feature) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -4;
  }
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float groom;\nvarying float vGroom;\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGroom = groom;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vGroom; varying vec3 vWPos;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float cord = 0.5 + 0.5 * sin(vWPos.x * 21.0 + sin(vWPos.z * 0.05) * 2.0);
        diffuseColor.rgb *= 1.0 - vGroom * 0.06 * cord;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec2 cell = floor(vWPos.xz * 13.0);
          float h = hash12(cell);
          vec3 V = normalize(cameraPosition - vWPos);
          float tw = fract(h * 91.7 + dot(V, vec3(23.0, 11.0, 17.0)));
          float dist = length(cameraPosition - vWPos);
          float sp = step(0.986, h) * smoothstep(0.8, 1.0, tw) * (1.0 - smoothstep(18.0, 70.0, dist));
          totalEmissiveRadiance += vec3(sp * 1.4);
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'snow' + (opts.feature ? 'F' : '');
  return mat;
}

const SNOW_GROOMED = new THREE.Color(0.9, 0.93, 0.98);
const SNOW_POWDER = new THREE.Color(0.97, 0.98, 1.0);
const ROCK = new THREE.Color(0.36, 0.37, 0.4);
const ROCK_DARK = new THREE.Color(0.22, 0.23, 0.26);

function distToRun(x: number, z: number): number {
  const cz = clamp(z, -80, 1760);
  return Math.hypot(x - centerX(cz), z - cz);
}

function buildChunk(x0: number, z0: number, size: number, res: number, mat: THREE.Material): THREE.Mesh {
  const n = Math.round(size / res);
  const step = size / n;
  const W = n + 3; // with border for normals
  const H = new Float32Array(W * W);
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      H[j * W + i] = sceneryHeight(x0 + (i - 1) * step, z0 + (j - 1) * step);
    }
  }
  const vc = (n + 1) * (n + 1);
  const pos = new Float32Array(vc * 3);
  const nor = new Float32Array(vc * 3);
  const col = new Float32Array(vc * 3);
  const uv = new Float32Array(vc * 2);
  const groom = new Float32Array(vc);
  const c = new THREE.Color();
  let k = 0;
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      const h = H[(j + 1) * W + (i + 1)];
      const hl = H[(j + 1) * W + i];
      const hr = H[(j + 1) * W + i + 2];
      const hd = H[j * W + i + 1];
      const hu = H[(j + 2) * W + i + 1];
      const nx = -(hr - hl) / (2 * step);
      const nz = -(hu - hd) / (2 * step);
      const len = Math.hypot(nx, 1, nz);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      nor[k * 3] = nx / len;
      nor[k * 3 + 1] = 1 / len;
      nor[k * 3 + 2] = nz / len;
      uv[k * 2] = x / 6;
      uv[k * 2 + 1] = z / 6;
      const off = offPisteFactor(x, z);
      const g = (1 - off) * (1 - parkMask(z) * 0.5);
      groom[k] = g;
      c.copy(SNOW_GROOMED).lerp(SNOW_POWDER, off);
      const ny = 1 / len;
      // exposed rock on steep faces away from the run
      const steep = clamp((0.8 - ny) / 0.22, 0, 1) * clamp((distToRun(x, z) - 90) / 60, 0, 1);
      if (steep > 0) {
        const streak = 0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.05 + Math.sin(z * 0.02) * 3);
        c.lerp(steep > 0.7 ? ROCK_DARK : ROCK, steep * (0.55 + 0.45 * streak));
      }
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
      k++;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      const b = a + 1;
      const d = a + (n + 1);
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('groom', new THREE.BufferAttribute(groom, 1));
  geo.setIndex(vc > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  return m;
}

export function buildTerrain(detail: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'terrain';
  const mat = createSnowMaterial();
  const inner = { x0: -640, x1: 640, z0: -640, z1: 2240 };
  // 128 m tiles get their own resolution by distance to the run; 2x2 tiles are merged
  // into one mesh to keep draw calls down while still frustum-culling at 256 m.
  const C = 128;
  const S = C * 2;
  for (let z = inner.z0; z < inner.z1; z += S) {
    for (let x = inner.x0; x < inner.x1; x += S) {
      const parts: THREE.BufferGeometry[] = [];
      for (let tz = z; tz < Math.min(z + S, inner.z1); tz += C) {
        for (let tx = x; tx < Math.min(x + S, inner.x1); tx += C) {
          let dmin = Infinity;
          for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) dmin = Math.min(dmin, distToRun(tx + (C * a) / 4, tz + (C * b) / 4));
          let res = dmin < 75 ? 2 : dmin < 170 ? 4 : dmin < 380 ? 8 : 16;
          res *= detail;
          parts.push(buildChunk(tx, tz, C, Math.min(res, 32), mat).geometry);
        }
      }
      group.add(mergedMesh(parts, mat));
    }
  }
  const O = 640;
  for (let z = -1920; z < 3520; z += O) {
    for (let x = -1920; x < 1920; x += O) {
      const parts: THREE.BufferGeometry[] = [];
      for (let tz = z; tz < z + O; tz += O / 2) {
        for (let tx = x; tx < x + O; tx += O / 2) {
          if (tx >= inner.x0 && tx + O / 2 <= inner.x1 && tz >= inner.z0 && tz + O / 2 <= inner.z1) continue;
          parts.push(buildChunk(tx, tz, O / 2, 32 * Math.min(detail, 1.5), mat).geometry);
        }
      }
      if (parts.length) group.add(mergedMesh(parts, mat));
    }
  }
  return group;
}

function mergedMesh(parts: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh {
  const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts.map((g) => (g.index && g.index.array instanceof Uint16Array ? toU32(g) : g)), false)!;
  if (parts.length > 1) parts.forEach((g) => g.dispose());
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  return m;
}

function toU32(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.setIndex(new THREE.Uint32BufferAttribute(Array.from(g.index!.array), 1));
  return g;
}

// ---------------------------------------------------------------------------
// Ramps

function rampSamples(f: RampFeature): number[] {
  const s: number[] = [];
  const add = (v: number) => s.push(v);
  for (let v = -0.6; v < f.Lt - 0.01; v += 0.4) add(v);
  add(f.Lt - 0.02);
  add(f.Lt + 0.02);
  if (f.kind === 'jump') {
    // fine near the deck edge / knuckle, coarser down the landing
    for (let v = f.Lt + 0.5; v < f.sEnd + 0.6; v += v < f.knuckleS + 2 ? 0.6 : 1.1) add(v);
  } else {
    for (let v = f.Lt + 0.4; v < f.sEnd + 0.4; v += 0.4) add(v);
  }
  return s;
}

function lateralSamples(f: RampFeature): number[] {
  const maxH = Math.max(f.H, f.deckH);
  const half = f.width * 0.5;
  const ext = half + maxH / f.sideK + 0.3;
  const v: number[] = [];
  for (let x = -ext; x < -half; x += 0.5) v.push(x);
  for (let x = -half; x <= half + 0.001; x += Math.max(0.5, f.width / 10)) v.push(x);
  if (v[v.length - 1] < half) v.push(half);
  for (let x = half + 0.5; x <= ext + 0.001; x += 0.5) v.push(x);
  return v;
}

function buildRampMesh(f: RampFeature, mat: THREE.Material): THREE.Mesh {
  const ss = rampSamples(f);
  const vs = lateralSamples(f);
  const ns = ss.length;
  const nv = vs.length;
  const pos = new Float32Array(ns * nv * 3);
  const col = new Float32Array(ns * nv * 3);
  const uv = new Float32Array(ns * nv * 2);
  const groom = new Float32Array(ns * nv);
  const c = new THREE.Color();
  for (let a = 0; a < ns; a++) {
    for (let b = 0; b < nv; b++) {
      const w = toWorld(f.frame, ss[a], vs[b]);
      const bump = rampBump(f, w.x, w.z);
      const y = sceneryHeight(w.x, w.z) + bump + (bump > 0 ? 0.02 : -0.06);
      const k = a * nv + b;
      pos[k * 3] = w.x;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = w.z;
      uv[k * 2] = w.x / 6;
      uv[k * 2 + 1] = w.z / 6;
      groom[k] = 0.25;
      c.setRGB(0.93, 0.95, 0.99);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
  }
  const idx: number[] = [];
  for (let a = 0; a < ns - 1; a++) {
    for (let b = 0; b < nv - 1; b++) {
      const i0 = a * nv + b;
      const i1 = i0 + 1;
      const i2 = i0 + nv;
      const i3 = i2 + 1;
      idx.push(i0, i1, i2, i1, i3, i2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('groom', new THREE.BufferAttribute(groom, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.castShadow = true;
  return m;
}

function lipLine(f: RampFeature, s: number, color: number, width = 0.22): THREE.Mesh {
  const half = f.width * 0.5;
  const segs = 12;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const v = -half + (2 * half * i) / segs;
    for (const ds of [-width, 0]) {
      const w = toWorld(f.frame, s + ds, v);
      pos.push(w.x, sceneryHeight(w.x, w.z) + rampBump(f, w.x, w.z) + 0.035, w.z);
    }
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// Rails & boxes

const railMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ee, metalness: 0.9, roughness: 0.28 });
const legMat = new THREE.MeshStandardMaterial({ color: 0x30343c, metalness: 0.6, roughness: 0.5 });

function buildRailMesh(r: RailFeature): THREE.Group {
  const g = new THREE.Group();
  const p = r.pts;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < p.length; i += 3) pts.push(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
  if (r.kind === 'rail') {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i].clone().setY(pts[i].y - 0.045), pts[i + 1].clone().setY(pts[i + 1].y - 0.045)));
    const tube = new THREE.TubeGeometry(path, Math.max(8, pts.length * 2), 0.045, 10, false);
    const m = new THREE.Mesh(tube, railMat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    // end caps
    for (const e of [pts[0], pts[pts.length - 1]]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), railMat);
      cap.position.copy(e).setY(e.y - 0.045);
      g.add(cap);
    }
  } else {
    // box: deck + skirts down to the snow
    const half = r.width * 0.5;
    const top: number[] = [];
    const idx: number[] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const dir = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const L = pts[i].clone().addScaledVector(side, half);
      const R = pts[i].clone().addScaledVector(side, -half);
      const gl = sceneryHeight(L.x, L.z) - 0.1;
      const gr = sceneryHeight(R.x, R.z) - 0.1;
      top.push(L.x, L.y, L.z, R.x, R.y, R.z, L.x, gl, L.z, R.x, gr, R.z);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = i * 4;
      const b = a + 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1); // deck
      idx.push(a, a + 2, b, b, a + 2, b + 2); // left skirt
      idx.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3); // right skirt
    }
    // end faces
    const e = (n - 1) * 4;
    idx.push(0, 1, 2, 1, 3, 2, e, e + 2, e + 1, e + 1, e + 2, e + 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const deckMat = new THREE.MeshStandardMaterial({ color: r.color, roughness: 0.45, metalness: 0.1 });
    const m = new THREE.Mesh(geo, deckMat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    // metal coping edges
    for (const s of [1, -1]) {
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 0; i < n - 1; i++) {
        const off = (k: number) => {
          const a = pts[Math.max(0, k - 1)];
          const b = pts[Math.min(n - 1, k + 1)];
          const dir = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
          return pts[k].clone().addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), half * s);
        };
        path.add(new THREE.LineCurve3(off(i), off(i + 1)));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(path, n * 2, 0.025, 6, false), railMat));
    }
  }
  if (r.kind === 'rail') {
    // support legs every ~2.5 m
    const legGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 8);
    for (let a = 0.6; a < r.length - 0.3; a += 2.5) {
      let seg = 0;
      while (seg < r.cum.length - 2 && r.cum[seg + 1] < a) seg++;
      const t = (a - r.cum[seg]) / (r.cum[seg + 1] - r.cum[seg]);
      const i = seg * 3;
      const x = p[i] + (p[i + 3] - p[i]) * t;
      const y = p[i + 1] + (p[i + 4] - p[i + 1]) * t - 0.09;
      const z = p[i + 2] + (p[i + 5] - p[i + 2]) * t;
      const gy = sceneryHeight(x, z) - 0.2;
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.scale.y = Math.max(0.05, y - gy);
      leg.position.set(x, (y + gy) / 2, z);
      leg.castShadow = true;
      g.add(leg);
    }
  }
  return g;
}

export function buildFeatures(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'features';
  const mat = createSnowMaterial({ feature: true });
  for (const f of ramps) {
    g.add(buildRampMesh(f, mat));
    if (f.kind === 'jump') {
      g.add(lipLine(f, f.Lt, 0x1e6bff, 0.3));
      g.add(lipLine(f, f.knuckleS + 0.6, 0x1e6bff, 0.25));
    } else if (f.kind === 'kicker') {
      g.add(lipLine(f, f.Lt, 0xff4d2e, 0.25));
    }
  }
  for (const r of rails) g.add(buildRailMesh(r));
  mergeStatic(g);
  return g;
}

export { toLocal };
