// Snow spray from the skis, landing bursts, falling snow and ski tracks.
import * as THREE from 'three';
import { softDot } from './textures';

export class SprayParticles {
  points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private next = 0;
  constructor(private max: number) {
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.size = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: softDot() }, scale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute float life; attribute float size; varying float vLife;
        uniform float scale;
        void main() {
          vLife = life;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = life > 0.0 ? size * scale / -mv.z * (0.6 + 0.6 * (1.0 - life)) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying float vLife;
        void main() {
          if (vLife <= 0.0) discard;
          vec4 t = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), t.a * min(1.0, vLife * 1.6) * 0.85);
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  setViewportHeight(h: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = h * 0.9;
  }

  emit(p: THREE.Vector3, v: THREE.Vector3, spread: number, count: number, size = 0.35) {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      this.pos[i * 3] = p.x + (Math.random() - 0.5) * 0.3;
      this.pos[i * 3 + 1] = p.y + Math.random() * 0.1;
      this.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.3;
      this.vel[i * 3] = v.x + (Math.random() - 0.5) * spread;
      this.vel[i * 3 + 1] = v.y + Math.random() * spread * 0.8;
      this.vel[i * 3 + 2] = v.z + (Math.random() - 0.5) * spread;
      this.life[i] = 0.6 + Math.random() * 0.6;
      this.size[i] = size * (0.6 + Math.random() * 0.8);
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt * 1.1;
      this.vel[i * 3 + 1] -= 6 * dt;
      const drag = Math.exp(-2.2 * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.life.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
  }
}

/** GPU-animated snowfall in a box that wraps around the camera. */
export class Snowfall {
  points: THREE.Points;
  private mat: THREE.ShaderMaterial;
  constructor(count: number) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = Math.random() * 60;
      pos[i * 3 + 1] = Math.random() * 40;
      pos[i * 3 + 2] = Math.random() * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, cam: { value: new THREE.Vector3() }, map: { value: softDot() } },
      vertexShader: /* glsl */ `
        uniform float time; uniform vec3 cam;
        void main() {
          vec3 p = position;
          p.y -= time * 1.4;
          p.x += sin(time * 0.6 + position.z) * 1.2 + time * 0.5;
          p.z += cos(time * 0.5 + position.x) * 1.0;
          vec3 box = vec3(60.0, 40.0, 60.0);
          p = mod(p - cam + box * 0.5, box) - box * 0.5 + cam;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(90.0 / -mv.z, 1.0, 7.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(1.0, 1.0, 1.0, t.a * 0.8); }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
  }
  update(dt: number, cam: THREE.Vector3) {
    this.mat.uniforms.time.value += dt;
    this.mat.uniforms.cam.value.copy(cam);
  }
}

/** Ski tracks: a ring buffer of thin quads left behind each ski while on the snow. */
export class SkiTracks {
  mesh: THREE.Mesh;
  private pos: Float32Array;
  private alpha: Float32Array;
  private next = 0;
  private last: (THREE.Vector3 | null)[] = [null, null];
  constructor(private maxQuads = 1400) {
    this.pos = new Float32Array(maxQuads * 4 * 3);
    this.alpha = new Float32Array(maxQuads * 4);
    const idx = new Uint32Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) {
      const a = q * 4;
      idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], q * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -12,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: /* glsl */ `
        attribute float alpha; varying float vA;
        #include <fog_pars_vertex>
        void main() { vA = alpha; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        #include <fog_pars_fragment>
        void main() { gl_FragColor = vec4(0.55, 0.62, 0.74, vA * 0.38);
        #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
  }

  /** Feed the two ski contact points; pass null when airborne to break the trail. */
  add(i: number, p: THREE.Vector3 | null, side: THREE.Vector3) {
    if (!p) {
      this.last[i] = null;
      return;
    }
    const last = this.last[i];
    if (last && last.distanceToSquared(p) < 0.25) return;
    if (last && last.distanceToSquared(p) < 9) {
      const q = this.next;
      this.next = (this.next + 1) % this.maxQuads;
      const w = 0.05;
      const o = q * 12;
      const P = this.pos;
      P[o] = last.x + side.x * w; P[o + 1] = last.y + 0.03; P[o + 2] = last.z + side.z * w;
      P[o + 3] = last.x - side.x * w; P[o + 4] = last.y + 0.03; P[o + 5] = last.z - side.z * w;
      P[o + 6] = p.x + side.x * w; P[o + 7] = p.y + 0.03; P[o + 8] = p.z + side.z * w;
      P[o + 9] = p.x - side.x * w; P[o + 10] = p.y + 0.03; P[o + 11] = p.z - side.z * w;
      this.alpha.fill(1, q * 4, q * 4 + 4);
      this.mesh.geometry.attributes.position.needsUpdate = true;
    }
    this.last[i] = p.clone();
  }

  update(dt: number) {
    const a = this.alpha;
    for (let i = 0; i < a.length; i++) if (a[i] > 0) a[i] = Math.max(0, a[i] - dt * 0.025);
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }

  clear() {
    this.alpha.fill(0);
    this.last = [null, null];
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }
}
