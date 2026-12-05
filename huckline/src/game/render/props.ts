// World props: instanced forest + rocks, the chairlift (animated), gates, fences, signs, village.
import * as THREE from 'three';
import { mergeStatic } from './mergeStatic';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trees, rocks, lift, ramps, toWorld } from '../world/course';
import { WORLD, ZONES, centerX, halfWidth, sceneryHeight, terrainHeight } from '../world/terrain';
import { mulberry32 } from '../world/noise';
import { bannerTexture, signTexture } from './textures';

function colorize(geo: THREE.BufferGeometry, fn: (nx: number, ny: number, nz: number, y: number) => THREE.Color): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  const p = g.getAttribute('position');
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const c = fn(n.getX(i), n.getY(i), n.getZ(i), p.getY(i));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

function pineGeometry(tiers: number, tall: boolean, lod = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const green = new THREE.Color('#1f4a34');
  const greenDark = new THREE.Color('#163828');
  const snow = new THREE.Color('#eef3fa');
  const trunk = new THREE.CylinderGeometry(0.12, 0.18, 1.6, 6);
  trunk.translate(0, 0.8, 0);
  if (!lod) parts.push(colorize(trunk, () => new THREE.Color('#4a3426')));
  const H = tall ? 9.5 : 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const r = (tall ? 1.7 : 2.3) * (1 - t * 0.72);
    const h = (H / tiers) * 1.55;
    const cone = new THREE.ConeGeometry(r * (lod ? 1.08 : 1), h * (lod ? 1.1 : 1), lod ? 5 : tall ? 7 : 8, 1, lod);
    cone.translate(0, 1.2 + t * (H - 1.6) + h / 2, 0);
    parts.push(
      colorize(cone, (nx, ny, _nz, y) => {
        const snowy = THREE.MathUtils.smoothstep(ny, 0.35, 0.75) * 0.9;
        const base = (Math.sin(nx * 9 + y) > 0 ? green : greenDark).clone();
        return base.lerp(snow, snowy);
      }),
    );
  }
  const g = mergeGeometries(parts)!;
  return g;
}

function rockGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  const rnd = mulberry32(99);
  for (let i = 0; i < p.count; i++) {
    const s = 0.75 + rnd() * 0.45;
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s);
  }
  return colorize(g, (_nx, ny) => new THREE.Color('#5b5e66').lerp(new THREE.Color('#f2f5fa'), THREE.MathUtils.smoothstep(ny, 0.5, 0.85)));
}

export interface PropsOptions {
  treeFraction: number;
  treeShadows: boolean;
}

export class Props {
  group = new THREE.Group();
  private chairs: THREE.InstancedMesh;
  private forest: { mesh: THREE.InstancedMesh; full: THREE.BufferGeometry; lod: THREE.BufferGeometry; center: THREE.Vector3; radius: number }[] = [];
  private riderChair!: THREE.Mesh;
  private liftPathUp: THREE.Vector3[] = [];
  private liftCum: number[] = [];
  readonly liftLength: number;
  private chairSpacing = 26;
  private time = 0;
  private dummy = new THREE.Object3D();

  constructor(opts: PropsOptions) {
    this.group.name = 'props';
    this.buildForest(opts);
    this.buildRocks();
    this.liftLength = this.buildLiftStatic();
    this.chairs = this.buildChairs();
    this.buildGates();
    this.buildFences();
    this.buildSigns();
    this.buildVillage();
    mergeStatic(this.group, { skip: new Set([this.riderChair]) });
  }

  private buildForest(opts: PropsOptions) {
    const geos = [pineGeometry(4, false), pineGeometry(5, true)];
    // distant LOD: fewer, coarser tiers and no trunk
    const lods = [pineGeometry(2, false, true), pineGeometry(3, true, true)];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    const rnd = mulberry32(7);
    const bins = new Map<string, { kind: number; m: THREE.Matrix4 }[]>();
    const q = new THREE.Quaternion();
    for (const t of trees) {
      if (rnd() > opts.treeFraction) continue;
      const key = `${t.kind}:${Math.floor(t.z / 360)}:${Math.floor(t.x / 360)}`;
      let arr = bins.get(key);
      if (!arr) bins.set(key, (arr = []));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y - 0.3, t.z), q, new THREE.Vector3(t.scale, t.scale * (0.9 + (t.rot % 0.3)), t.scale));
      arr.push({ kind: t.kind, m });
    }
    for (const arr of bins.values()) {
      const im = new THREE.InstancedMesh(geos[arr[0].kind], mat, arr.length);
      arr.forEach((a, i) => im.setMatrixAt(i, a.m));
      im.castShadow = opts.treeShadows;
      im.receiveShadow = false;
      im.computeBoundingSphere();
      this.group.add(im);
      this.forest.push({ mesh: im, full: geos[arr[0].kind], lod: lods[arr[0].kind], center: im.boundingSphere!.center.clone(), radius: im.boundingSphere!.radius });
    }
  }

  /** Swap distant forest bins to the low-poly tree. */
  updateLod(cam: THREE.Vector3) {
    for (const f of this.forest) {
      const d = Math.max(0, f.center.distanceTo(cam) - f.radius);
      const want = d > 160 ? f.lod : f.full;
      if (f.mesh.geometry !== want) f.mesh.geometry = want;
    }
  }

  private buildRocks() {
    const geo = rockGeometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    const im = new THREE.InstancedMesh(geo, mat, rocks.length);
    const q = new THREE.Quaternion();
    rocks.forEach((r, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.rot);
      im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y - r.scale * 0.25, r.z), q, new THREE.Vector3(r.scale, r.scale, r.scale)));
    });
    im.computeBoundingSphere();
    im.frustumCulled = false;
    this.group.add(im);
  }

  // ---------------------------------------------------------------- lift
  private buildLiftStatic(): number {
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.7, roughness: 0.45 });
    const towers = lift.towers;
    const postGeo = new THREE.CylinderGeometry(0.28, 0.4, 1, 8);
    const armGeo = new THREE.BoxGeometry(6.2, 0.35, 0.35);
    for (const t of towers) {
      const gy = sceneryHeight(t.x, t.z);
      const post = new THREE.Mesh(postGeo, towerMat);
      post.scale.y = t.y - gy + 0.5;
      post.position.set(t.x, (t.y + gy) / 2, t.z);
      post.castShadow = true;
      this.group.add(post);
      const arm = new THREE.Mesh(armGeo, towerMat);
      arm.position.set(t.x, t.y + 0.2, t.z);
      this.group.add(arm);
    }
    // cable path (up line on +x side)
    const up: THREE.Vector3[] = [];
    const sag = 1.1;
    for (let i = towers.length - 1; i > 0; i--) {
      const a = towers[i];
      const b = towers[i - 1];
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        up.push(new THREE.Vector3(a.x + (b.x - a.x) * t + 2.6, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t));
      }
    }
    up.push(new THREE.Vector3(towers[0].x + 2.6, towers[0].y, towers[0].z));
    this.liftPathUp = up;
    this.liftCum = [0];
    for (let i = 1; i < up.length; i++) this.liftCum.push(this.liftCum[i - 1] + up[i].distanceTo(up[i - 1]));
    const cableMat = new THREE.LineBasicMaterial({ color: 0x2a2f38 });
    const upLine = new THREE.BufferGeometry().setFromPoints(up);
    this.group.add(new THREE.Line(upLine, cableMat));
    const down = up.map((p) => p.clone().setX(p.x - 5.2));
    this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(down), cableMat));
    // stations
    const stMat = new THREE.MeshStandardMaterial({ color: 0x9b4a2e, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.9 });
    for (const st of [lift.bottom, lift.top]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 10), stMat);
      b.position.set(st.x, st.y + 2.5, st.z + (st === lift.top ? -8 : 8));
      b.castShadow = true;
      b.receiveShadow = true;
      this.group.add(b);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.8, 11.5), roofMat);
      roof.position.copy(b.position).add(new THREE.Vector3(0, 3.4, 0));
      this.group.add(roof);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.18, 8, 24), towerMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(st.x, (st === lift.top ? lift.towers[0].y : lift.towers[lift.towers.length - 1].y) - 0.3, st.z);
      this.group.add(wheel);
    }
    return this.liftCum[this.liftCum.length - 1];
  }

  private buildChairs(): THREE.InstancedMesh {
    const parts: THREE.BufferGeometry[] = [];
    const hanger = new THREE.BoxGeometry(0.08, 2.6, 0.08);
    hanger.translate(0, -1.3, 0);
    const seat = new THREE.BoxGeometry(1.9, 0.12, 0.6);
    seat.translate(0, -2.65, 0.1);
    const back = new THREE.BoxGeometry(1.9, 0.7, 0.1);
    back.translate(0, -2.3, -0.2);
    const bar = new THREE.BoxGeometry(1.9, 0.06, 0.06);
    bar.translate(0, -2.05, 0.55);
    parts.push(hanger, seat, back, bar);
    const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    const mat = new THREE.MeshStandardMaterial({ color: 0x2d6cdf, metalness: 0.4, roughness: 0.5 });
    const count = Math.floor((this.liftLength * 2) / this.chairSpacing);
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.frustumCulled = false;
    im.castShadow = true;
    this.group.add(im);
    // the player's own chair, placed explicitly during the lift ride
    this.riderChair = new THREE.Mesh(geo, mat);
    this.riderChair.castShadow = true;
    this.riderChair.visible = false;
    this.group.add(this.riderChair);
    return im;
  }

  /** Show the player's chair at a point on the up line (null hides it). */
  placeRiderChair(p: THREE.Vector3 | null, dir?: THREE.Vector3) {
    if (!p || !dir) {
      this.riderChair.visible = false;
      return;
    }
    this.riderChair.visible = true;
    this.riderChair.position.copy(p);
    this.riderChair.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
  }

  /** Position + forward direction along the lift's up line at distance d from the bottom. */
  liftPoint(d: number, out: THREE.Vector3, dir?: THREE.Vector3): THREE.Vector3 {
    const cum = this.liftCum;
    const L = this.liftLength;
    d = Math.max(0, Math.min(L - 0.001, d));
    let i = 0;
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid + 1;
      else hi = mid;
    }
    i = Math.max(0, lo - 1);
    const t = (d - cum[i]) / (cum[i + 1] - cum[i] || 1);
    out.lerpVectors(this.liftPathUp[i], this.liftPathUp[i + 1], t);
    if (dir) dir.subVectors(this.liftPathUp[i + 1], this.liftPathUp[i]).normalize();
    return out;
  }

  update(dt: number) {
    this.time += dt;
    const speed = 5;
    const L = this.liftLength;
    const n = this.chairs.count;
    const p = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      let d = (this.time * speed + i * this.chairSpacing) % (2 * L);
      const goingUp = d < L;
      if (!goingUp) d = 2 * L - d;
      this.liftPoint(d, p, dir);
      if (!goingUp) {
        p.x -= 5.2;
        dir.negate();
      }
      this.dummy.position.copy(p);
      this.dummy.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
      this.dummy.updateMatrix();
      this.chairs.setMatrixAt(i, this.dummy.matrix);
    }
    this.chairs.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- gates & signage
  private arch(z: number, width: number, text: string, bg: string, fg = '#ffffff') {
    const cx = centerX(z);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.6, metalness: 0.3 });
    for (const s of [-1, 1]) {
      const x = cx + (s * width) / 2;
      const gy = sceneryHeight(x, z);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), postMat);
      post.position.set(x, gy + 3.5, z);
      post.castShadow = true;
      this.group.add(post);
    }
    const gy = Math.max(sceneryHeight(cx - width / 2, z), sceneryHeight(cx + width / 2, z));
    const tex = bannerTexture(text, bg, fg);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * (160 / 1024) * 1.6),
      new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.7 }),
    );
    banner.position.set(cx, gy + 6.2, z);
    banner.rotation.y = Math.PI;
    banner.castShadow = true;
    this.group.add(banner);
  }

  private buildGates() {
    this.arch(WORLD.startGateZ, 22, 'HUCKLINE', '#ff3d6e');
    this.arch(WORLD.finishZ, 46, 'FINISH', '#1e6bff');
    for (const zn of ZONES) {
      if (zn.kind !== 'park') continue;
      this.arch(zn.z0 + 6, halfWidth(zn.z0 + 6) * 2 - 6, zn.name.toUpperCase(), '#11151f', '#ffd23f');
    }
    // start hut
    const hut = new THREE.Mesh(new THREE.BoxGeometry(7, 3.2, 5), new THREE.MeshStandardMaterial({ color: 0x223355, roughness: 0.7 }));
    const hx = centerX(-30) + 16;
    hut.position.set(hx, terrainHeight(hx, -30) + 1.4, -30);
    hut.castShadow = true;
    this.group.add(hut);
  }

  private buildFences() {
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5);
    const netGeo = new THREE.BoxGeometry(0.04, 0.9, 1);
    const posts: THREE.Matrix4[] = [];
    const nets: THREE.Matrix4[] = [];
    const tmp = new THREE.Object3D();
    for (const zn of ZONES) {
      if (zn.kind !== 'park') continue;
      for (const s of [-1, 1]) {
        let prev: THREE.Vector3 | null = null;
        for (let z = zn.z0 + 8; z < zn.z1 - 4; z += 4) {
          const x = centerX(z) + s * (halfWidth(z) + 1);
          const p = new THREE.Vector3(x, sceneryHeight(x, z), z);
          tmp.position.copy(p).setY(p.y + 0.6);
          tmp.rotation.set(0, 0, 0);
          tmp.scale.set(1, 1, 1);
          tmp.updateMatrix();
          posts.push(tmp.matrix.clone());
          if (prev) {
            const mid = prev.clone().add(p).multiplyScalar(0.5);
            const len = prev.distanceTo(p);
            tmp.position.copy(mid).setY(mid.y + 0.75);
            tmp.lookAt(p.x, mid.y + 0.75 + (p.y - prev.y) * 0, p.z);
            tmp.scale.set(1, 1, len);
            tmp.updateMatrix();
            nets.push(tmp.matrix.clone());
          }
          prev = p;
        }
      }
    }
    const pm = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x333333 }), posts.length);
    posts.forEach((m, i) => pm.setMatrixAt(i, m));
    pm.computeBoundingSphere();
    const nm = new THREE.InstancedMesh(netGeo, new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8 }), nets.length);
    nets.forEach((m, i) => nm.setMatrixAt(i, m));
    nm.computeBoundingSphere();
    this.group.add(pm, nm);
  }

  private buildSigns() {
    const colors: Record<string, string> = { S: '#1faa59', M: '#1e6bff', L: '#151a24', XL: '#e0262f' };
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x444a55 });
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xff8a00, side: THREE.DoubleSide });
    const flagGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.8, -0.25, 0)]);
    flagGeo.computeVertexNormals();
    const texCache = new Map<string, THREE.Texture>();
    for (const f of ramps) {
      if (f.kind !== 'jump') continue;
      const label = f.size;
      let tex = texCache.get(label);
      if (!tex) texCache.set(label, (tex = signTexture(label, colors[label] ?? '#333')));
      const w = toWorld(f.frame, -22, -f.width / 2 - 2.5);
      const gy = sceneryHeight(w.x, w.z);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(w.x, gy + 1.3, w.z);
      this.group.add(pole);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }));
      sign.position.set(w.x, gy + 2.6, w.z);
      sign.rotation.y = Math.PI;
      this.group.add(sign);
      // lip flags
      for (const s of [-1, 1]) {
        const lw = toWorld(f.frame, f.Lt, s * (f.width / 2 + 0.6));
        const ly = sceneryHeight(lw.x, lw.z);
        const p = new THREE.Mesh(poleGeo, poleMat);
        p.position.set(lw.x, ly + 1.3, lw.z);
        this.group.add(p);
        const fl = new THREE.Mesh(flagGeo, flagMat);
        fl.position.set(lw.x, ly + 2.55, lw.z);
        fl.rotation.y = s > 0 ? Math.PI : 0;
        this.group.add(fl);
      }
    }
  }

  private buildVillage() {
    const rnd = mulberry32(55);
    const wallColors = [0x8b4a2b, 0x6e3b24, 0xa0613a, 0x5d4636];
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 1690 + (i >> 1) * 22 + rnd() * 6;
      const x = centerX(z) + side * (62 + rnd() * 30);
      const gy = terrainHeight(x, z);
      const w = 8 + rnd() * 5;
      const d = 7 + rnd() * 4;
      const h = 4 + rnd() * 3;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: wallColors[i % 4], roughness: 0.85 }));
      body.position.set(x, gy + h / 2 - 0.5, z);
      body.castShadow = true;
      body.receiveShadow = true;
      this.group.add(body);
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 - 0.8, 0);
      shape.lineTo(0, h * 0.55);
      shape.lineTo(w / 2 + 0.8, 0);
      shape.lineTo(-w / 2 - 0.8, 0);
      const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 1.4, bevelEnabled: false });
      roofGeo.translate(0, 0, -(d + 1.4) / 2);
      const roof = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.9 }));
      roof.position.set(x, gy + h - 0.5, z);
      roof.castShadow = true;
      this.group.add(roof);
      // warm windows
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, h * 0.3), new THREE.MeshBasicMaterial({ color: 0xffc46b }));
      win.position.set(x, gy + h * 0.45, z - d / 2 - 0.01);
      win.rotation.y = Math.PI;
      this.group.add(win);
    }
  }
}
