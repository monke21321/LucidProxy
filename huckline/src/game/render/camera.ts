// Camera rig: smooth third-person chase cam + cinematic / replay modes.
import * as THREE from 'three';
import { groundHeight } from '../world/course';
import { sceneryHeight, centerX } from '../world/terrain';

export type CamMode = 'follow' | 'far' | 'menu' | 'lift' | 'orbit' | 'trackside' | 'drone' | 'side';

export interface CamTarget {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  airborne: boolean;
  crashed: boolean;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

export class CameraRig {
  camera: THREE.PerspectiveCamera;
  mode: CamMode = 'menu';
  baseFov = 64;
  distanceScale = 1;
  shakeEnabled = true;
  orbitAngle = 0;
  orbitPitch = 0.35;
  orbitRadius = 7;
  /** sideways shift of the orbit look-at point (m), to frame the rider off-centre next to UI panels */
  orbitShift = 0;
  private heading = 0;
  private shake = 0;
  private lookAt = new THREE.Vector3();
  private time = 0;
  private trackside = new THREE.Vector3();
  private tracksideZ = -Infinity;
  private camVel = new THREE.Vector3();
  private lastLiftShot = -1;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.1, 3600);
    this.camera.position.set(0, 30, -40);
  }

  addShake(amount: number) {
    if (this.shakeEnabled) this.shake = Math.min(1, this.shake + amount);
  }

  snapTo(t: CamTarget) {
    if (t.vel.lengthSq() > 1) this.heading = Math.atan2(t.vel.x, t.vel.z);
    this.computeFollow(t, 1, true);
  }

  private computeFollow(t: CamTarget, dt: number, snap = false) {
    const speed = Math.hypot(t.vel.x, t.vel.z);
    if (speed > 1.5 && !t.crashed) {
      const target = Math.atan2(t.vel.x, t.vel.z);
      let d = target - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const rate = t.airborne ? 1.6 : 3.4;
      this.heading += d * (snap ? 1 : 1 - Math.exp(-rate * dt));
    }
    const far = this.mode === 'far';
    const dist = (far ? 9.5 : 5.4 + Math.min(speed, 30) * 0.075) * this.distanceScale;
    const height = (far ? 4.2 : 2.0 + Math.min(speed, 30) * 0.03) * this.distanceScale;
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const desired = _v.set(t.pos.x - fx * dist, t.pos.y + height, t.pos.z - fz * dist);
    // in the air keep the camera from dropping with the rider as quickly
    const gy = sceneryHeight(desired.x, desired.z);
    desired.y = Math.max(desired.y, gy + 1.3);
    if (snap) {
      this.camera.position.copy(desired);
      this.camVel.set(0, 0, 0);
    } else {
      const kx = 1 - Math.exp(-9 * dt);
      const ky = 1 - Math.exp(-(t.airborne ? 3.5 : 7) * dt);
      this.camera.position.x += (desired.x - this.camera.position.x) * kx;
      this.camera.position.z += (desired.z - this.camera.position.z) * kx;
      this.camera.position.y += (desired.y - this.camera.position.y) * ky;
      const minY = sceneryHeight(this.camera.position.x, this.camera.position.z) + 0.8;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
    }
    const look = _w.set(t.pos.x + fx * 3.5, t.pos.y + 0.9, t.pos.z + fz * 3.5);
    if (snap) this.lookAt.copy(look);
    else this.lookAt.lerp(look, 1 - Math.exp(-14 * dt));
    const fov = this.baseFov + Math.min(16, Math.max(0, speed - 6) * 0.55);
    this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-3 * dt));
  }

  update(dt: number, t: CamTarget | null, extra?: { liftPos?: THREE.Vector3; liftDir?: THREE.Vector3; liftShot?: number }) {
    this.time += dt;
    const cam = this.camera;
    switch (this.mode) {
      case 'follow':
      case 'far':
        if (t) this.computeFollow(t, dt);
        cam.lookAt(this.lookAt);
        break;
      case 'menu': {
        // slow drone flyover down the valley, ping-ponging over the park
        const u = 0.5 - 0.5 * Math.cos(this.time * 0.018);
        const cz = 140 + u * 760;
        const cx = centerX(cz) + 26 + Math.sin(this.time * 0.05) * 14;
        const lz = cz + 170;
        const lx = centerX(lz) + Math.sin(this.time * 0.05 + 1) * 10;
        const gy = Math.max(groundHeight(cx, cz), sceneryHeight(cx, cz));
        cam.position.set(cx, gy + 34 + Math.sin(this.time * 0.07) * 6, cz);
        cam.lookAt(lx, groundHeight(lx, lz) - 4, lz);
        cam.fov = this.baseFov;
        break;
      }
      case 'lift': {
        if (extra?.liftPos && extra.liftDir) {
          const side = new THREE.Vector3(extra.liftDir.z, 0, -extra.liftDir.x).normalize();
          const phase = extra.liftShot ?? Math.floor(this.time / 6) % 3;
          const cut = phase !== this.lastLiftShot;
          this.lastLiftShot = phase;
          let desired: THREE.Vector3;
          if (phase === 0) desired = extra.liftPos.clone().addScaledVector(extra.liftDir, -6).addScaledVector(side, -3).add(new THREE.Vector3(0, 1.5, 0));
          else if (phase === 1) desired = extra.liftPos.clone().addScaledVector(side, -9).add(new THREE.Vector3(0, -1, 0));
          else desired = extra.liftPos.clone().addScaledVector(extra.liftDir, 7).addScaledVector(side, 2).add(new THREE.Vector3(0, 0.5, 0));
          if (cut) cam.position.copy(desired);
          else cam.position.lerp(desired, 1 - Math.exp(-2.5 * dt));
          cam.lookAt(extra.liftPos.x, extra.liftPos.y - 2.4, extra.liftPos.z);
          cam.fov = this.baseFov;
        }
        break;
      }
      case 'orbit':
        if (t) {
          const r = this.orbitRadius;
          cam.position.set(
            t.pos.x + Math.sin(this.orbitAngle) * Math.cos(this.orbitPitch) * r,
            t.pos.y + 0.9 + Math.sin(this.orbitPitch) * r,
            t.pos.z + Math.cos(this.orbitAngle) * Math.cos(this.orbitPitch) * r,
          );
          const gy = sceneryHeight(cam.position.x, cam.position.z) + 0.5;
          if (cam.position.y < gy) cam.position.y = gy;
          _v.set(t.pos.x - cam.position.x, 0, t.pos.z - cam.position.z).normalize();
          _w.set(t.pos.x + _v.z * this.orbitShift, t.pos.y + 0.9, t.pos.z - _v.x * this.orbitShift);
          cam.lookAt(_w);
          cam.fov = this.baseFov;
        }
        break;
      case 'trackside':
        if (t) {
          if (t.pos.z > this.tracksideZ + 25 || t.pos.z < this.tracksideZ - 60) {
            const z = t.pos.z + 30 + Math.min(20, t.vel.z * 1.2);
            const side = Math.sin(z * 0.05) > 0 ? 1 : -1;
            const x = t.pos.x + side * 14;
            this.trackside.set(x, Math.max(groundHeight(x, z), sceneryHeight(x, z)) + 2.2, z);
            this.tracksideZ = z;
          }
          cam.position.copy(this.trackside);
          cam.lookAt(t.pos.x, t.pos.y + 0.9, t.pos.z);
          const dist = cam.position.distanceTo(t.pos);
          cam.fov = THREE.MathUtils.clamp(2 * Math.atan(5 / dist) * (180 / Math.PI), 18, 70);
        }
        break;
      case 'drone':
        if (t) {
          _v.set(t.pos.x - 6, t.pos.y + 22, t.pos.z - 18);
          cam.position.lerp(_v, 1 - Math.exp(-4 * dt));
          cam.lookAt(t.pos.x, t.pos.y, t.pos.z + 4);
          cam.fov = this.baseFov;
        }
        break;
      case 'side':
        if (t) {
          _v.set(t.pos.x + 10, t.pos.y + 1.5, t.pos.z + 1);
          const gy = sceneryHeight(_v.x, _v.z) + 1;
          if (_v.y < gy) _v.y = gy;
          cam.position.lerp(_v, 1 - Math.exp(-5 * dt));
          cam.lookAt(t.pos.x, t.pos.y + 0.9, t.pos.z);
          cam.fov = this.baseFov;
        }
        break;
    }
    if (this.shake > 0.001) {
      const s = this.shake * 0.12;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      this.shake *= Math.exp(-7 * dt);
    }
    cam.updateProjectionMatrix();
  }
}
