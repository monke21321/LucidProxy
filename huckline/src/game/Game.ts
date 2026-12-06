// The engine: owns the renderer, world, local rider, camera, effects and run flow.
import * as THREE from 'three';
import { Skier, emptyInput, DEFAULT_STATS, type SkiStats, type SkierInput } from './physics/skier';
import { PHYS_DT } from './physics/constants';
import { COM } from './physics/rigid';
import { TrickTracker, type TrickEvent, type TrickResult, type RunStats } from './tricks/tricks';
import { Environment } from './render/environment';
import { buildTerrain, buildFeatures } from './render/terrainMesh';
import { Props } from './render/props';
import { SkierModel, DEFAULT_OUTFIT, poseFromSkier, emptyPose, type Outfit, type PoseState } from './render/skierModel';
import { SprayParticles, Snowfall, SkiTracks } from './render/particles';
import { CameraRig, type CamMode } from './render/camera';
import { Input } from './input/input';
import { GameAudio } from './audio/audio';
import { ReplayRecorder, sampleReplay, replayVelocity, type Replay } from './replay/replay';
import { graphicsProfile, type Settings, type GraphicsProfile } from '../state/settings';
import { groundHeight, jumpAhead, spawnPoint } from './world/course';
import { zoneAt, WORLD } from './world/terrain';
import { RemotePlayers, packState } from './net/remote';
import type { NetClient } from './net/client';
import type { PlayerPublic, StatePacket } from '../../shared/protocol';

export type GameState = 'loading' | 'menu' | 'locker' | 'playing' | 'paused' | 'finished' | 'lift' | 'replay';
export type GameMode = 'solo' | 'multi';

export interface RunSummary {
  score: number;
  time: number;
  topSpeed: number;
  distance: number;
  tricks: TrickResult[];
  stats: Omit<RunStats, 'uniqueTricks'> & { uniqueTricks: number };
  replay: Replay | null;
  bestCombo: number;
  crashes: number;
  mode: GameMode;
  finished: boolean;
}

export interface HudSnapshot {
  speed: number;
  score: number;
  comboPot: number;
  comboCount: number;
  comboMult: number;
  comboTimer: number;
  charge: number;
  mode: string;
  airTime: number;
  liveSpin: number;
  liveInversions: number;
  liveGrab: string;
  railBalance: number;
  onRail: boolean;
  runTime: number;
  zone: string;
  progress: number;
  speedGuide: { name: string; lo: number; hi: number; predicted: number; dist: number } | null;
  liftProgress: number;
  fps: number;
  switchStance: boolean;
  butter: boolean;
  countdown: number;
}

type Listener = (payload: unknown) => void;

const _v = new THREE.Vector3();
const _side = new THREE.Vector3();
const _focus = new THREE.Vector3();

/** Where the camera follows: under the centre of mass, so flips and tumbles don't swing the view around. */
function cameraFocus(pos: THREE.Vector3, q: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
  out.copy(COM).applyQuaternion(q).add(pos);
  out.y -= COM.y;
  return out;
}

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  rig: CameraRig;
  env: Environment;
  input: Input;
  audio = new GameAudio();
  skier = new Skier();
  tracker = new TrickTracker();
  model: SkierModel;
  props!: Props;
  spray: SprayParticles;
  snow: Snowfall | null = null;
  tracks = new SkiTracks();
  recorder = new ReplayRecorder();
  remotes: RemotePlayers | null = null;

  state: GameState = 'loading';
  mode: GameMode = 'solo';
  settings: Settings;
  gfx: GraphicsProfile;
  riderName = 'Rider';
  outfit: Outfit = { ...DEFAULT_OUTFIT };

  hud: HudSnapshot = {
    speed: 0, score: 0, comboPot: 0, comboCount: 0, comboMult: 1, comboTimer: 0, charge: 0, mode: 'ground', airTime: 0,
    liveSpin: 0, liveInversions: 0, liveGrab: '', railBalance: 0, onRail: false, runTime: 0, zone: '', progress: 0,
    speedGuide: null, liftProgress: 0, fps: 60, switchStance: false, butter: false, countdown: 0,
  };
  /** seconds before the rider is released (duels / synced starts) */
  countdown = 0;
  net: NetClient | null = null;
  private netAcc = 0;
  private shownPos = new THREE.Vector3();
  private shownQ = new THREE.Quaternion();
  lastReplay: Replay | null = null;
  runTricks: TrickResult[] = [];

  private listeners = new Map<string, Set<Listener>>();
  private worldGroup = new THREE.Group();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private inp: SkierInput = emptyInput();
  private pose: PoseState = emptyPose();
  private disposed = false;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private wasGrounded = true;
  private sprayAcc = 0;
  private liftT = 0;
  private liftShot = -1;
  private replay: Replay | null = null;
  replayTime = 0;
  /** simulation speed multiplier (debug / automated tests) */
  timeScale = 1;
  private realDt = 0;
  replaySpeed = 1;
  replayPlaying = true;
  replayCam: CamMode = 'follow';
  private replayPos = new THREE.Vector3();
  private replayQ = new THREE.Quaternion();
  private replayPose = emptyPose();
  private replayModel: SkierModel | null = null;
  private camModes: CamMode[] = ['follow', 'far'];
  private camIndex = 0;

  constructor(private canvas: HTMLCanvasElement, settings: Settings) {
    this.settings = { ...settings };
    this.gfx = graphicsProfile(settings.quality);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.gfx.antialias, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.setPixelRatio(this.gfx.pixelRatio);
    this.rig = new CameraRig(1);
    this.env = new Environment(this.scene);
    this.input = new Input(window);
    this.model = new SkierModel(this.outfit, true);
    this.spray = new SprayParticles(this.gfx.particles);
    this.scene.add(this.worldGroup, this.model.root, this.spray.points, this.tracks.mesh);
    this.skier.observer = this.tracker;
    this.tracker.listeners.push((e) => this.onTrickEvent(e));
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  // ------------------------------------------------------------------ events
  on(ev: string, fn: Listener): () => void {
    let s = this.listeners.get(ev);
    if (!s) this.listeners.set(ev, (s = new Set()));
    s.add(fn);
    return () => s!.delete(fn);
  }

  emit(ev: string, payload?: unknown) {
    this.listeners.get(ev)?.forEach((fn) => fn(payload));
  }

  private setState(s: GameState) {
    if (this.state === s) return;
    if (this.state === 'lift') this.props?.placeRiderChair(null);
    this.state = s;
    this.input.clearActions();
    this.emit('state', s);
  }

  // ------------------------------------------------------------------ setup
  /** Build the world. Split into steps so the loading screen can update. */
  async load(onProgress?: (p: number, label: string) => void) {
    const step = async (p: number, label: string, fn: () => void) => {
      onProgress?.(p, label);
      await new Promise((r) => setTimeout(r, 16));
      fn();
    };
    await step(0.1, 'Shaping the mountain', () => this.buildWorld());
    await step(0.85, 'Waxing skis', () => this.applySettings(this.settings));
    await step(0.95, 'Compiling shaders', () => {
      this.rig.mode = 'menu';
      this.rig.update(0.016, null);
      this.renderer.compile(this.scene, this.rig.camera);
    });
    this.skier.reset();
    this.model.root.visible = false;
    this.setState('menu');
    onProgress?.(1, 'Ready');
  }

  private buildWorld() {
    this.worldGroup.clear();
    this.worldGroup.add(buildTerrain(this.gfx.terrainDetail));
    this.worldGroup.add(buildFeatures());
    this.props = new Props({ treeFraction: this.gfx.treeFraction, treeShadows: this.gfx.treeShadows });
    this.worldGroup.add(this.props.group);
  }

  applySettings(s: Settings) {
    const prevQuality = this.settings.quality;
    this.settings = { ...s };
    const gfx = graphicsProfile(s.quality);
    const rebuild = prevQuality !== s.quality && this.state !== 'loading';
    this.gfx = gfx;
    this.renderer.setPixelRatio(gfx.pixelRatio);
    this.env.setShadows(this.renderer, gfx.shadowMapSize);
    this.env.setFogFar(gfx.farPlane);
    this.rig.camera.far = gfx.farPlane + 400;
    this.rig.baseFov = s.fov;
    this.rig.distanceScale = s.cameraDistance;
    this.rig.shakeEnabled = s.cameraShake;
    this.audio.setVolumes(s.masterVolume, s.sfxVolume, s.musicVolume);
    if (this.snow) {
      this.scene.remove(this.snow.points);
      this.snow = null;
    }
    if (s.snowfall && gfx.snowflakes > 0) {
      this.snow = new Snowfall(gfx.snowflakes);
      this.scene.add(this.snow.points);
    }
    if (rebuild) {
      this.scene.remove(this.spray.points);
      this.spray = new SprayParticles(gfx.particles);
      this.scene.add(this.spray.points);
      this.buildWorld();
    }
    this.resize();
  }

  setLoadout(name: string, outfit: Outfit, stats: SkiStats = DEFAULT_STATS) {
    this.riderName = name;
    this.outfit = { ...outfit };
    this.model.setOutfit(outfit);
    this.skier.stats = { ...stats };
  }

  resize = () => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.rig.camera.aspect = w / h;
    this.rig.camera.updateProjectionMatrix();
    this.spray.setViewportHeight(h * this.renderer.getPixelRatio());
  };

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.input.dispose();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------------ flow
  startRun(mode: GameMode = this.mode, countdown = 0) {
    if ((this.state === 'playing' || this.state === 'paused') && this.skier.time > 4) this.emit('runAbort', this.buildSummary(null, false));
    this.mode = mode;
    this.countdown = countdown;
    this.skier.newRun();
    if (mode === 'multi') {
      // spread riders out across the start so they don't spawn inside each other
      const sp = spawnPoint();
      const x = sp.x + (Math.random() * 2 - 1) * 7;
      this.skier.reset({ ...sp, x, y: groundHeight(x, sp.z) });
    }
    this.tracker.resetRun();
    this.runTricks = [];
    this.tracks.clear();
    this.recorder.start();
    this.model.root.visible = true;
    this.hideReplayModel();
    this.rig.mode = this.camModes[this.camIndex];
    this.rig.snapTo({ pos: this.skier.pos, vel: _v.set(0, 0, 1), airborne: false, crashed: false });
    this.setState('playing');
    this.emit('runStart', mode);
  }

  pause() {
    if (this.state === 'playing') this.setState('paused');
  }

  resume() {
    if (this.state === 'paused') {
      this.last = performance.now();
      this.setState('playing');
    }
  }

  quitToMenu() {
    if ((this.state === 'playing' || this.state === 'paused') && this.skier.time > 4) this.emit('runAbort', this.buildSummary(null, false));
    this.recorder.recording = false;
    this.hideReplayModel();
    this.model.root.visible = false;
    this.rig.mode = 'menu';
    this.setState('menu');
  }

  showLocker() {
    this.hideReplayModel();
    const sp = spawnPoint();
    this.skier.reset(sp);
    this.skier.freeze();
    this.model.root.visible = true;
    this.rig.mode = 'orbit';
    this.rig.orbitRadius = 3.6;
    this.rig.orbitPitch = 0.18;
    this.rig.orbitAngle = 0.4;
    this.rig.orbitShift = window.innerWidth > 1000 ? 1.2 : 0;
    this.setState('locker');
  }

  rideLift() {
    this.liftT = 0;
    this.liftShot = -1;
    this.model.root.visible = true;
    this.rig.mode = 'lift';
    this.setState('lift');
  }

  skipLift() {
    if (this.state === 'lift') this.startRun();
  }

  private finishRun() {
    this.tracker.combo.bank();
    const st = this.tracker.stats;
    const replay = this.recorder.finish({
      name: `${this.riderName} — ${new Date().toLocaleString()}`,
      score: this.tracker.combo.banked,
      rider: this.riderName,
      outfit: { ...this.outfit },
      bestTrick: st.bestTrickName,
    });
    this.lastReplay = replay;
    const summary = this.buildSummary(replay, true);
    this.setState('finished');
    this.emit('runEnd', summary);
  }

  private buildSummary(replay: Replay | null, finished: boolean): RunSummary {
    const st = this.tracker.stats;
    const bestCombo = Math.max(st.bestCombo, this.tracker.combo.bestCombo);
    return {
      score: this.tracker.combo.banked,
      time: this.skier.time,
      topSpeed: this.skier.topSpeed,
      distance: this.skier.distance,
      tricks: this.runTricks.slice(),
      stats: { ...st, uniqueTricks: st.uniqueTricks.size, bestCombo },
      replay,
      bestCombo,
      crashes: st.crashes,
      mode: this.mode,
      finished,
    };
  }

  // ------------------------------------------------------------------ multiplayer
  connectNet(net: NetClient) {
    this.net = net;
    this.remotes ??= new RemotePlayers(this.scene);
    const r = this.remotes;
    net.on('joined', (res: { players?: PlayerPublic[] }) => {
      r.clear();
      res.players?.forEach((p) => r.add(p));
    });
    net.on('left', () => r.clear());
    net.on('player:join', (p: PlayerPublic) => r.add(p));
    net.on('player:leave', (sid: string) => r.remove(sid));
    net.on('player:update', (p: PlayerPublic) => r.updateInfo(p));
    net.on('state', (sid: string, s: StatePacket) => r.state(sid, s));
    net.on('trick', (sid: string, t: { name: string; total: number }) => r.trick(sid, t.name, t.total));
  }

  private sendNetState(dt: number, pose: PoseState, speed: number) {
    if (!this.net?.room) return;
    this.netAcc += dt;
    if (this.netAcc < 1 / 15) return;
    this.netAcc = 0;
    this.net.sendState(packState(performance.now(), this.shownPos, this.shownQ, pose, speed));
  }

  // ------------------------------------------------------------------ replays
  playReplay(r: Replay) {
    this.rig.orbitShift = 0;
    this.replay = r;
    this.replayTime = 0;
    this.replayPlaying = true;
    this.replaySpeed = 1;
    this.replayCam = 'follow';
    this.recorder.recording = false;
    this.model.root.visible = false;
    if (!this.replayModel) {
      this.replayModel = new SkierModel(r.outfit, true);
      this.scene.add(this.replayModel.root);
    } else this.replayModel.setOutfit(r.outfit);
    this.replayModel.root.visible = true;
    sampleReplay(r, 0, this.replayPos, this.replayQ, this.replayPose);
    this.rig.mode = 'follow';
    this.rig.snapTo({ pos: this.replayPos, vel: replayVelocity(r, 0.5, _v), airborne: false, crashed: false });
    this.setState('replay');
  }

  setReplayCamera(m: CamMode) {
    this.replayCam = m;
    this.rig.mode = m;
    if (this.replay) this.rig.snapTo({ pos: this.replayPos, vel: replayVelocity(this.replay, this.replayTime, _v), airborne: false, crashed: false });
  }

  seekReplay(t: number) {
    if (!this.replay) return;
    this.replayTime = Math.max(0, Math.min(this.replay.duration, t));
    sampleReplay(this.replay, this.replayTime, this.replayPos, this.replayQ, this.replayPose);
    if (this.rig.mode === 'follow' || this.rig.mode === 'far') this.rig.snapTo({ pos: this.replayPos, vel: replayVelocity(this.replay, this.replayTime, _v), airborne: false, crashed: false });
  }

  get currentReplay(): Replay | null {
    return this.replay;
  }

  stopReplay() {
    this.hideReplayModel();
    this.replay = null;
  }

  /** Leave the replay viewer, back to the finish area (after a run) or the menu. */
  exitReplay(to: 'finished' | 'menu') {
    this.stopReplay();
    if (to === 'finished') {
      this.model.root.visible = true;
      this.rig.mode = this.camModes[this.camIndex];
      this.rig.snapTo({ pos: this.skier.pos, vel: this.skier.vel, airborne: false, crashed: false });
      this.setState('finished');
    } else {
      this.model.root.visible = false;
      this.rig.mode = 'menu';
      this.setState('menu');
    }
  }

  private hideReplayModel() {
    if (this.replayModel) this.replayModel.root.visible = false;
  }

  cycleCamera() {
    this.camIndex = (this.camIndex + 1) % this.camModes.length;
    this.rig.mode = this.camModes[this.camIndex];
    this.emit('toast', this.rig.mode === 'far' ? 'Camera: Wide' : 'Camera: Close');
  }

  // ------------------------------------------------------------------ events from the trick system
  private onTrickEvent(e: TrickEvent) {
    switch (e.type) {
      case 'trick':
        this.runTricks.push(e.trick);
        this.net?.sendTrick(e.trick.name, e.trick.score, this.tracker.combo.banked + this.tracker.combo.comboValue);
        this.recorder.event({ text: e.trick.name, score: e.trick.score, kind: 'trick' });
        this.audio.trick(e.trick.score);
        break;
      case 'bank':
        this.recorder.event({ text: `Banked ${e.amount.toLocaleString()}`, score: e.amount, kind: 'bank' });
        this.audio.bank(e.amount);
        break;
      case 'crash':
        this.recorder.event({ text: e.reason, score: -e.penalty, kind: 'crash' });
        this.audio.crash();
        this.rig.addShake(0.9);
        this.spray.emit(this.skier.pos, _v.copy(this.skier.vel).multiplyScalar(0.3), 4, 50, 0.5);
        break;
      case 'land':
        if (!e.small) {
          this.audio.land(e.impact, e.quality);
          this.rig.addShake(Math.min(0.6, e.impact / 18));
          this.spray.emit(this.skier.pos, _v.copy(this.skier.vel).multiplyScalar(0.25), 3 + e.impact * 0.2, Math.round(14 + e.impact * 3), 0.45);
        }
        break;
      case 'pop':
        this.audio.pop(e.perfect);
        break;
      case 'finish':
        break;
    }
    this.emit('trickEvent', e);
  }

  // ------------------------------------------------------------------ main loop
  private frame(now: number) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    this.realDt = Math.min(1, Math.max(0, dt));
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) dt = 0.001;
    dt *= this.timeScale;
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.hud.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    const inp = this.input;
    if (inp.consume('pause')) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      else this.emit('escape');
    }
    if (inp.consume('restart') && (this.state === 'playing' || this.state === 'paused' || this.state === 'finished' || this.state === 'lift')) this.startRun();
    if (inp.consume('skipLift')) {
      if (this.state === 'lift') this.skipLift();
      else if (this.state === 'finished') this.emit('requestLift');
    }
    if (inp.consume('camera') && this.state === 'playing') this.cycleCamera();
    if (inp.consume('chat')) this.emit('chatKey');

    switch (this.state) {
      case 'playing':
      case 'finished':
        this.updatePlaying(dt);
        break;
      case 'lift':
        this.updateLift(dt);
        break;
      case 'replay':
        this.updateReplay(dt);
        break;
      case 'locker':
        this.rig.orbitAngle += dt * 0.25;
        poseFromSkier(this.skier, this.pose);
        this.model.update(dt, this.pose, this.skier.pos, this.skier.q);
        this.rig.update(dt, { pos: this.skier.pos, vel: this.skier.vel, airborne: false, crashed: false });
        break;
      case 'menu':
        this.rig.update(dt, null);
        break;
      case 'paused':
        break;
    }

    this.props?.update(dt);
    this.props?.updateLod(this.rig.camera.position);
    this.spray.update(dt);
    this.tracks.update(dt);
    this.remotes?.update(dt, this.rig.camera);
    const focus = this.state === 'replay' ? this.replayPos : this.state === 'menu' ? this.rig.camera.position.clone().add(new THREE.Vector3(0, -20, 60)) : this.skier.pos;
    this.env.follow(focus, this.rig.camera);
    this.snow?.update(dt, this.rig.camera.position);
    const menuish = this.state === 'menu' || this.state === 'locker' || this.state === 'paused' || this.state === 'replay';
    this.audio.updateContinuous(
      this.state === 'replay' ? this.replayPose.speed : this.skier.speed,
      this.skier.mode === 'ground',
      this.skier.edge,
      this.skier.skid,
      this.skier.mode === 'rail',
      menuish || this.state === 'lift',
    );
    this.renderer.render(this.scene, this.rig.camera);
  }

  private updatePlaying(dt: number) {
    const sk = this.skier;
    const finished = this.state === 'finished';
    const input = finished ? emptyInput() : this.input.read(this.inp);
    if (finished && sk.mode === 'ground') input.pitch = sk.speed > 2 ? -1 : 0;
    if (this.countdown > 0) {
      // wall-clock based so synced starts (duels) stay in sync even when frames are slow
      this.countdown = Math.max(0, this.countdown - this.realDt);
      this.acc = 0;
      input.steer = input.pitch = input.roll = input.lean = 0;
      input.jump = false;
      input.grab = null;
    } else this.acc += dt;
    let steps = 0;
    while (this.acc >= PHYS_DT && steps < 24) {
      sk.step(input, PHYS_DT);
      this.tracker.update(PHYS_DT, sk);
      this.acc -= PHYS_DT;
      steps++;
    }
    if (steps >= 24) this.acc = 0;
    if (!finished && sk.finished) this.finishRun();

    poseFromSkier(sk, this.pose);
    this.model.update(dt, this.pose, sk.pos, sk.q);
    if (!finished && this.countdown <= 0) this.recorder.record(dt, sk.pos, sk.q, this.pose);
    this.shownPos.copy(sk.pos);
    this.shownQ.copy(sk.q);
    this.sendNetState(dt, this.pose, sk.speed);

    // effects
    const grounded = sk.mode === 'ground';
    _side.set(1, 0, 0).applyQuaternion(sk.q);
    if (grounded) {
      for (let i = 0; i < 2; i++) {
        const p = _v.copy(sk.pos).addScaledVector(_side, i === 0 ? 0.12 : -0.12);
        this.tracks.add(i, p, _side);
      }
      const sp = sk.speed;
      const amount = sk.skid * 1.2 + (sk.edge > 0.45 ? (sk.edge - 0.45) * 0.8 : 0) + (sk.butterActive ? 0.3 : 0);
      this.sprayAcc += dt * amount * Math.min(1, sp / 8) * 60;
      if (this.sprayAcc >= 1 && sp > 3) {
        const n = Math.floor(this.sprayAcc);
        this.sprayAcc -= n;
        const tail = _v.copy(sk.pos).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(sk.q), sk.switchStance ? 0.6 : -0.6);
        const out = new THREE.Vector3().copy(sk.vel).multiplyScalar(0.35);
        out.addScaledVector(_side, Math.sign(sk.lean || 1) * -2.2 * (0.4 + sk.skid));
        out.y += 1.4;
        this.spray.emit(tail, out, 1.6, Math.min(n, 6), 0.3);
      }
    } else {
      this.tracks.add(0, null, _side);
      this.tracks.add(1, null, _side);
    }
    if (!this.wasGrounded && grounded) this.sprayAcc = 0;
    this.wasGrounded = grounded;

    this.rig.update(dt, { pos: cameraFocus(sk.pos, sk.q, _focus), vel: sk.vel, airborne: sk.mode === 'air', crashed: sk.mode === 'crashed' });
    this.updateHud();
  }

  private updateHud() {
    const sk = this.skier;
    const h = this.hud;
    const c = this.tracker.combo;
    h.speed = sk.speed;
    h.score = c.banked;
    h.comboPot = c.pot;
    h.comboCount = c.count;
    h.comboMult = c.multiplier;
    h.comboTimer = c.timer;
    h.charge = sk.charging ? sk.charge : 0;
    h.mode = sk.mode;
    h.airTime = sk.mode === 'air' ? sk.airTime : 0;
    h.liveSpin = this.tracker.live.spinDeg;
    h.liveInversions = this.tracker.live.inversions;
    h.liveGrab = this.tracker.live.grab;
    h.railBalance = sk.railBalance;
    h.onRail = sk.mode === 'rail';
    h.runTime = sk.time;
    h.zone = zoneAt(sk.pos.z).name;
    h.progress = Math.max(0, Math.min(1, (sk.pos.z - WORLD.spawnZ) / (WORLD.finishZ - WORLD.spawnZ)));
    h.switchStance = sk.switchStance;
    h.butter = sk.butterActive;
    h.countdown = this.countdown;
    const ja = sk.mode === 'ground' && this.settings.showSpeedGuide ? jumpAhead(sk.pos.x, sk.pos.z, 55) : null;
    if (ja) {
      const predicted = Math.sqrt(Math.max(0, sk.speed * sk.speed - 2 * 9.81 * ja.ramp.H * 1.08));
      h.speedGuide = { name: ja.ramp.name, lo: ja.ramp.speedLo, hi: ja.ramp.speedHi, predicted, dist: ja.dist };
    } else h.speedGuide = null;
  }

  private updateLift(dt: number) {
    const shotLen = 6;
    const shots = [0.02, 0.5, 0.985];
    this.liftT += dt;
    const shot = Math.min(2, Math.floor(this.liftT / shotLen));
    if (shot !== this.liftShot) {
      this.liftShot = shot;
      this.emit('liftCut', shot);
    }
    const L = this.props.liftLength;
    const within = (this.liftT - shot * shotLen) * 4.5;
    const d = Math.min(L - 1, shots[shot] * L + within - (shot === 2 ? 30 : 0));
    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    this.props.liftPoint(d, pos, dir);
    this.props.placeRiderChair(pos, dir);
    const seat = pos.clone().add(new THREE.Vector3(0, -2.47, 0)).addScaledVector(dir, 0.2);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(dir.x, dir.z));
    this.pose = emptyPose();
    this.pose.mode = 'sit';
    this.model.update(dt, this.pose, seat, q);
    this.shownPos.copy(seat);
    this.shownQ.copy(q);
    this.sendNetState(dt, this.pose, 4.5);
    this.rig.update(dt, null, { liftPos: pos, liftDir: dir, liftShot: shot });
    this.hud.liftProgress = Math.min(1, this.liftT / (shotLen * 3));
    if (this.liftT >= shotLen * 3) this.startRun();
  }

  private updateReplay(dt: number) {
    const r = this.replay;
    if (!r || !this.replayModel) return;
    if (this.replayPlaying) {
      this.replayTime += dt * this.replaySpeed;
      if (this.replayTime >= r.duration) {
        this.replayTime = r.duration;
        this.replayPlaying = false;
      }
    }
    sampleReplay(r, this.replayTime, this.replayPos, this.replayQ, this.replayPose);
    this.replayModel.update(dt, this.replayPose, this.replayPos, this.replayQ);
    const vel = replayVelocity(r, this.replayTime, _v);
    if (this.rig.mode === 'orbit') this.rig.orbitAngle += dt * 0.3 * (this.replayPlaying ? 1 : 0.3);
    this.rig.update(dt, { pos: cameraFocus(this.replayPos, this.replayQ, _focus), vel, airborne: this.replayPose.mode === 'air', crashed: this.replayPose.mode === 'crashed' });
  }
}
