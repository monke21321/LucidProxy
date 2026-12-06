// Trick detection, naming and scoring. Tricks are classified from the rotation
// the rider's body actually went through in the air (how far it turned, how many
// times it went upside down and about which axis) and the grabs actually held,
// then scored and fed into the combo system.

import type {
  Skier,
  SkierObserver,
  TakeoffInfo,
  LandingInfo,
  RailStartInfo,
  RailEndInfo,
  ButterInfo,
  GrabType,
  LandingQuality,
} from '../physics/skier';
import { GRAB_NAMES } from '../physics/skier';

export type OffAxis = 'cork' | 'bio' | 'rodeo' | 'misty' | 'flat' | null;
export type TrickKind = 'air' | 'rail' | 'butter';

export interface TrickResult {
  kind: TrickKind;
  name: string;
  /** name without direction/grab — used for variety tracking */
  base: string;
  score: number;
  details: string[];
  quality: LandingQuality | null;
  spinDeg: number;
  inversions: number;
  offAxis: OffAxis;
  grabs: GrabType[];
  grabTime: number;
  airTime: number;
  height: number;
  switchTakeoff: boolean;
  railDistance: number;
  butterTime: number;
  perfectPop: boolean;
}

export interface AirClassification {
  spinDeg: number;
  direction: 'Left' | 'Right' | '';
  flips: number;
  rolls: number;
  inversions: number;
  offAxis: OffAxis;
  base: string;
}

const DEG = 180 / Math.PI;

export function classifyAir(params: {
  totalYaw: number; // radians, signed (+ = left)
  totalPitch: number; // radians, signed (+ = forward)
  totalRoll: number; // radians
  maxTilt: number; // degrees, max body tilt from vertical while not inverted
  maxRollDelta: number; // degrees
  sideways: boolean;
}): AirClassification {
  const rawSpin = Math.abs(params.totalYaw) * DEG;
  let spinDeg: number;
  if (params.sideways) {
    // rail exits from a 90 degree slide: 270 / 450 / 630 ... "out"
    const k = Math.round((rawSpin - 90) / 180);
    spinDeg = rawSpin < 135 ? 0 : 90 + 180 * Math.max(1, k);
  } else {
    spinDeg = Math.round(rawSpin / 180) * 180;
  }
  const pitchDeg = params.totalPitch * DEG;
  const rollDeg = params.totalRoll * DEG;
  const flips = Math.abs(pitchDeg) > 260 ? Math.round(Math.abs(pitchDeg) / 360) : 0;
  const rolls = Math.abs(rollDeg) > 260 ? Math.round(Math.abs(rollDeg) / 360) : 0;
  const inversions = flips + rolls;
  const direction: 'Left' | 'Right' | '' = spinDeg >= 180 ? (params.totalYaw > 0 ? 'Left' : 'Right') : '';
  let offAxis: OffAxis = null;
  let base = '';
  const mult = ['', '', 'Double ', 'Triple ', 'Quad ', 'Quint ', 'Sext '][Math.min(inversions, 6)];
  if (inversions === 0) {
    if (spinDeg === 0) base = 'Straight Air';
    else if (params.maxTilt > 58 && spinDeg >= 360) {
      base = `Flatspin ${spinDeg}`;
      offAxis = 'flat';
    } else base = `${spinDeg}`;
  } else if (spinDeg < 270) {
    if (flips >= rolls) base = mult + (pitchDeg < 0 ? 'Backflip' : 'Frontflip');
    else base = mult + 'Barrel Roll';
    if (spinDeg === 180) base += ' 180';
  } else {
    let type: string;
    if (rolls >= flips) {
      type = 'Cork';
      offAxis = 'cork';
    } else if (pitchDeg < 0) {
      if (params.maxRollDelta > 55) {
        type = 'Bio';
        offAxis = 'bio';
      } else {
        type = 'Rodeo';
        offAxis = 'rodeo';
      }
    } else {
      type = 'Misty';
      offAxis = 'misty';
    }
    base = `${mult}${type} ${spinDeg}`;
  }
  return { spinDeg, direction, flips, rolls, inversions, offAxis, base };
}

/**
 * Classify a flight from what the body did: the spin it turned through (continuous yaw), how
 * many times it went upside down, and whether those inversions came from flipping (about the
 * take-off side axis, + = forwards) or rolling (about the take-off forward axis).
 */
export function classifyFlight(m: {
  totalYaw: number;
  inversions: number;
  flipAcc: number;
  rollAcc: number;
  maxTilt: number;
  sideways: boolean;
}): AirClassification {
  const inv = m.inversions;
  const flipDom = Math.abs(m.flipAcc) >= Math.abs(m.rollAcc);
  return classifyAir({
    totalYaw: m.totalYaw,
    totalPitch: inv > 0 && flipDom ? (m.flipAcc >= 0 ? 1 : -1) * inv * Math.PI * 2 : 0,
    totalRoll: inv > 0 && !flipDom ? (m.rollAcc >= 0 ? 1 : -1) * inv * Math.PI * 2 : 0,
    maxTilt: m.maxTilt,
    // a back flip thrown with a lot of roll in it goes over the shoulder: a bio
    maxRollDelta: inv > 0 && flipDom && Math.abs(m.rollAcc) > 0.45 * Math.abs(m.flipAcc) ? 90 : 0,
    sideways: m.sideways,
  });
}

function classifySkier(s: Skier, sideways: boolean): AirClassification {
  return classifyFlight({
    totalYaw: s.yaw - s.takeoffYaw,
    inversions: s.inversions,
    flipAcc: s.flipAcc,
    rollAcc: s.rollAcc,
    maxTilt: s.maxTilt,
    sideways,
  });
}

export function spinPoints(spinDeg: number): number {
  return spinDeg > 0 ? 100 * Math.pow(spinDeg / 180, 1.32) : 0;
}

export function flipPoints(inv: number): number {
  return inv > 0 ? 520 * Math.pow(inv, 1.45) : 0;
}

const OFF_AXIS_MULT: Record<string, number> = { cork: 1.25, bio: 1.35, rodeo: 1.25, misty: 1.3, flat: 1.12 };
const QUALITY_MULT: Record<LandingQuality, number> = { perfect: 1.25, clean: 1, sketchy: 0.5 };

interface GrabSeg {
  type: GrabType;
  time: number;
}

export interface RunStats {
  tricks: number;
  bestTrick: number;
  bestTrickName: string;
  maxSpin: number;
  maxInversions: number;
  longestAir: number;
  railDistance: number;
  butterTime: number;
  grabTime: number;
  perfectLandings: number;
  crashes: number;
  corks: number;
  flips: number;
  uniqueTricks: Set<string>;
  bestCombo: number;
}

export function newRunStats(): RunStats {
  return {
    tricks: 0,
    bestTrick: 0,
    bestTrickName: '',
    maxSpin: 0,
    maxInversions: 0,
    longestAir: 0,
    railDistance: 0,
    butterTime: 0,
    grabTime: 0,
    perfectLandings: 0,
    crashes: 0,
    corks: 0,
    flips: 0,
    uniqueTricks: new Set(),
    bestCombo: 0,
  };
}

export type TrickEvent =
  | { type: 'trick'; trick: TrickResult }
  | { type: 'combo'; pot: number; count: number; multiplier: number; timer: number }
  | { type: 'bank'; amount: number; count: number; total: number }
  | { type: 'crash'; reason: string; lost: number; penalty: number }
  | { type: 'land'; quality: LandingQuality; small: boolean; impact: number }
  | { type: 'pop'; perfect: boolean }
  | { type: 'rail'; active: boolean; name: string }
  | { type: 'butter'; active: boolean }
  | { type: 'takeoff' }
  | { type: 'respawn' }
  | { type: 'finish' };

export const COMBO_WINDOW = 3.2;
export const MAX_MULTIPLIER = 8;

/** Combo / banking: tricks add to a pot; the pot x multiplier is banked when the combo ends. */
export class ComboSystem {
  banked = 0;
  pot = 0;
  count = 0;
  timer = 0;
  bestCombo = 0;
  emit: (e: TrickEvent) => void = () => {};

  get multiplier(): number {
    return Math.min(MAX_MULTIPLIER, Math.max(1, this.count));
  }

  get comboValue(): number {
    return this.pot * this.multiplier;
  }

  get total(): number {
    return this.banked;
  }

  reset() {
    this.banked = 0;
    this.pot = 0;
    this.count = 0;
    this.timer = 0;
    this.bestCombo = 0;
  }

  add(score: number) {
    this.pot += score;
    this.count += 1;
    this.timer = COMBO_WINDOW;
    this.emitCombo();
  }

  /** keep the combo alive (butter / rail / air) */
  hold() {
    if (this.count > 0) this.timer = Math.max(this.timer, COMBO_WINDOW * 0.75);
  }

  update(dt: number, ticking: boolean) {
    if (this.count === 0) return;
    if (ticking) {
      this.timer -= dt;
      if (this.timer <= 0) this.bank();
    }
  }

  bank(): number {
    if (this.count === 0) return 0;
    const amount = Math.round(this.pot * this.multiplier);
    this.banked += amount;
    this.bestCombo = Math.max(this.bestCombo, amount);
    const count = this.count;
    this.pot = 0;
    this.count = 0;
    this.timer = 0;
    this.emit({ type: 'bank', amount, count, total: this.banked });
    this.emitCombo();
    return amount;
  }

  crash(reason: string) {
    const lost = Math.round(this.pot * this.multiplier);
    const penalty = Math.min(this.banked, 250 + Math.round(lost * 0.1));
    this.banked -= penalty;
    this.pot = 0;
    this.count = 0;
    this.timer = 0;
    this.emit({ type: 'crash', reason, lost, penalty });
    this.emitCombo();
  }

  emitCombo() {
    this.emit({ type: 'combo', pot: this.pot, count: this.count, multiplier: this.multiplier, timer: this.timer });
  }
}

/** Watches the skier and turns its motion into tricks. */
export class TrickTracker implements SkierObserver {
  combo = new ComboSystem();
  stats = newRunStats();
  listeners: ((e: TrickEvent) => void)[] = [];
  /** recent base names for the variety penalty */
  recent: string[] = [];

  // in-flight state
  private takeoff: TakeoffInfo | null = null;
  private grabs: GrabSeg[] = [];
  private curGrab: GrabSeg | null = null;
  airborne = false;
  private railActive = false;
  private butterActive = false;
  private railStart: RailStartInfo | null = null;
  live = { spinDeg: 0, inversions: 0, grab: '' as string, airTime: 0 };

  constructor() {
    this.combo.emit = (e) => this.emit(e);
  }

  emit(e: TrickEvent) {
    for (const l of this.listeners) l(e);
  }

  resetRun() {
    this.combo.reset();
    this.stats = newRunStats();
    this.recent = [];
    this.airborne = false;
    this.railActive = false;
    this.butterActive = false;
    this.combo.emitCombo();
  }

  update(dt: number, skier: Skier) {
    const ticking = skier.mode === 'ground' && !this.butterActive;
    if (this.butterActive || this.railActive) this.combo.hold();
    this.combo.update(dt, ticking);
  }

  // ---------------------------------------------------------------- air
  onTakeoff(s: Skier, info: TakeoffInfo) {
    this.takeoff = info;
    this.grabs = [];
    this.curGrab = null;
    this.airborne = true;
    this.live = { spinDeg: 0, inversions: 0, grab: '', airTime: 0 };
    void s;
    this.emit({ type: 'takeoff' });
  }

  onPop(_s: Skier, perfect: boolean) {
    this.emit({ type: 'pop', perfect });
  }

  onAirStep(s: Skier, dt: number) {
    if (!this.takeoff) return;
    // grabs
    if (s.grab) {
      if (!this.curGrab || this.curGrab.type !== s.grab) {
        this.closeGrab();
        this.curGrab = { type: s.grab, time: 0 };
      }
      this.curGrab.time += dt;
    } else this.closeGrab();
    const c = classifySkier(s, this.takeoff.sideways);
    this.live.spinDeg = Math.floor((Math.abs(s.yaw - s.takeoffYaw) * (180 / Math.PI)) / 180) * 180;
    this.live.inversions = c.inversions;
    this.live.grab = s.grab ? GRAB_NAMES[s.grab] : '';
    this.live.airTime = s.airTime;
  }

  private closeGrab() {
    if (this.curGrab) {
      if (this.curGrab.time >= 0.16) {
        const last = this.grabs[this.grabs.length - 1];
        if (last && last.type === this.curGrab.type) last.time += this.curGrab.time;
        else this.grabs.push(this.curGrab);
      }
      this.curGrab = null;
    }
  }

  onLand(s: Skier, info: LandingInfo) {
    this.airborne = false;
    this.closeGrab();
    const to = this.takeoff;
    this.takeoff = null;
    this.emit({ type: 'land', quality: info.quality, small: info.small, impact: info.impact });
    if (!to) return;
    const c = classifySkier(s, to.sideways);
    const grabTime = this.grabs.reduce((a, g) => a + g.time, 0);
    const isTrick = c.spinDeg >= 180 || c.inversions > 0 || this.grabs.length > 0 || info.airTime >= 1.0;
    if (!isTrick || (info.small && c.spinDeg < 180 && c.inversions === 0)) return;
    const trick = scoreAir({
      c,
      grabs: this.grabs,
      airTime: info.airTime,
      height: s.maxHeight,
      quality: info.quality,
      switchTakeoff: to.switchStance && !to.sideways,
      perfectPop: to.perfectPop,
      fromRail: to.fromRail,
      recent: this.recent,
      unique: this.stats.uniqueTricks,
    });
    trick.grabTime = grabTime;
    this.commit(trick);
  }

  onCrash(_s: Skier, reason: string) {
    this.airborne = false;
    this.takeoff = null;
    this.railActive = false;
    this.butterActive = false;
    this.stats.crashes++;
    this.combo.crash(reason);
  }

  onRespawn() {
    this.emit({ type: 'respawn' });
  }

  onFinish() {
    this.combo.bank();
    this.emit({ type: 'finish' });
  }

  // ---------------------------------------------------------------- rails
  onRailStart(_s: Skier, info: RailStartInfo) {
    this.railActive = true;
    this.railStart = info;
    this.airborne = false;
    this.takeoff = null;
    this.combo.hold();
    this.emit({ type: 'rail', active: true, name: info.rail.name });
  }

  onRailEnd(_s: Skier, info: RailEndInfo) {
    this.railActive = false;
    const st = this.railStart;
    this.railStart = null;
    this.emit({ type: 'rail', active: false, name: info.rail.name });
    if (!st || info.distance < 1.2) return;
    const trick = scoreRail(st, info, this.recent, this.stats.uniqueTricks);
    this.commit(trick);
  }

  // ---------------------------------------------------------------- butters
  onButterStart() {
    this.butterActive = true;
    this.emit({ type: 'butter', active: true });
  }

  onButterEnd(_s: Skier, info: ButterInfo) {
    this.butterActive = false;
    this.emit({ type: 'butter', active: false });
    if (info.time < 0.35) return;
    const trick = scoreButter(info, this.recent, this.stats.uniqueTricks);
    if (trick) this.commit(trick);
  }

  private commit(trick: TrickResult) {
    this.recent.push(trick.base);
    if (this.recent.length > 8) this.recent.shift();
    const st = this.stats;
    st.tricks++;
    st.uniqueTricks.add(trick.base);
    if (trick.score > st.bestTrick) {
      st.bestTrick = trick.score;
      st.bestTrickName = trick.name;
    }
    st.maxSpin = Math.max(st.maxSpin, trick.spinDeg);
    st.maxInversions = Math.max(st.maxInversions, trick.inversions);
    st.longestAir = Math.max(st.longestAir, trick.airTime);
    st.railDistance += trick.railDistance;
    st.butterTime += trick.butterTime;
    st.grabTime += trick.grabTime;
    if (trick.quality === 'perfect') st.perfectLandings++;
    if (trick.offAxis === 'cork') st.corks++;
    if (trick.inversions > 0) st.flips++;
    this.combo.add(trick.score);
    st.bestCombo = Math.max(st.bestCombo, this.combo.comboValue);
    this.emit({ type: 'trick', trick });
  }
}

function varietyMult(base: string, recent: string[], unique: Set<string>, details: string[]): number {
  const repeats = recent.filter((r) => r === base).length;
  if (repeats > 0) {
    const m = Math.max(0.3, Math.pow(0.7, repeats));
    details.push(`Repeat x${m.toFixed(2)}`);
    return m;
  }
  if (!unique.has(base)) {
    details.push('New trick x1.15');
    return 1.15;
  }
  return 1;
}

function round10(x: number): number {
  return Math.max(0, Math.round(x / 10) * 10);
}

export function scoreAir(p: {
  c: AirClassification;
  grabs: GrabSeg[];
  airTime: number;
  height: number;
  quality: LandingQuality;
  switchTakeoff: boolean;
  perfectPop: boolean;
  fromRail: boolean;
  recent: string[];
  unique: Set<string>;
}): TrickResult {
  const { c } = p;
  const details: string[] = [];
  let base = spinPoints(c.spinDeg) + flipPoints(c.inversions);
  if (c.offAxis) {
    base *= OFF_AXIS_MULT[c.offAxis];
    details.push(`Off-axis x${OFF_AXIS_MULT[c.offAxis]}`);
  }
  base += 60 * p.airTime;
  if (p.grabs.length) base += 120;
  let grabMult = 1;
  for (const g of p.grabs) grabMult += 0.2 + (0.45 * Math.min(g.time, 1.4)) / 1.4;
  grabMult = Math.min(2.4, grabMult);
  if (p.grabs.length) details.push(`Grab x${grabMult.toFixed(2)}`);
  let mult = grabMult;
  if (p.switchTakeoff) {
    mult *= 1.15;
    details.push('Switch x1.15');
  }
  if (p.perfectPop) {
    mult *= 1.1;
    details.push('Perfect pop x1.1');
  }
  if (p.height > 6) {
    mult *= 1.1;
    details.push('Big air x1.1');
  }
  mult *= QUALITY_MULT[p.quality];
  if (p.quality === 'perfect') details.push('Perfect landing x1.25');
  if (p.quality === 'sketchy') details.push('Sketchy x0.5');
  const grabNames: string[] = [];
  for (const g of p.grabs) {
    const n = GRAB_NAMES[g.type];
    if (grabNames[grabNames.length - 1] !== n) grabNames.push(n);
  }
  let baseName = c.base;
  if (p.fromRail && c.spinDeg > 0 && c.inversions === 0) baseName = `${c.spinDeg} Out`;
  const varietyKey = `${p.switchTakeoff ? 'Switch ' : ''}${baseName}`;
  mult *= varietyMult(varietyKey, p.recent, p.unique, details);

  const parts: string[] = [];
  if (p.switchTakeoff) parts.push('Switch');
  if (c.direction) parts.push(c.direction);
  const straightGrab = baseName === 'Straight Air' && grabNames.length > 0;
  if (!straightGrab) parts.push(baseName);
  if (grabNames.length) parts.push(grabNames.join(' to ') + (straightGrab && grabNames.length === 1 ? ' Grab' : ''));
  return {
    kind: 'air',
    name: parts.join(' '),
    base: varietyKey,
    score: round10(base * mult),
    details,
    quality: p.quality,
    spinDeg: c.spinDeg,
    inversions: c.inversions,
    offAxis: c.offAxis,
    grabs: p.grabs.map((g) => g.type),
    grabTime: 0,
    airTime: p.airTime,
    height: p.height,
    switchTakeoff: p.switchTakeoff,
    railDistance: 0,
    butterTime: 0,
    perfectPop: p.perfectPop,
  };
}

export function scoreRail(st: RailStartInfo, info: RailEndInfo, recent: string[], unique: Set<string>): TrickResult {
  const details: string[] = [];
  const isBox = info.rail.kind === 'box';
  let pts = (isBox ? 32 : 45) * info.distance + 60 * info.time;
  const spinOn = Math.round(Math.abs(st.spinOnDeg) / 90) * 90;
  if (spinOn >= 180) {
    pts += spinOn >= 450 ? 700 : spinOn >= 270 ? 350 : 150;
    details.push(`${spinOn} On`);
  }
  let mult = 1;
  if (info.sideways) {
    mult *= 1.2;
    details.push('Slide x1.2');
  }
  if (st.switchStance) {
    mult *= 1.1;
    details.push('Switch x1.1');
  }
  if (info.switchUps > 0) {
    pts += 180 * info.switchUps;
    details.push(`Switch-up x${info.switchUps}`);
  }
  if (info.maxBalance < 0.55 && !info.fell) {
    mult *= 1.15;
    details.push('Balanced x1.15');
  }
  if (info.fell) {
    mult *= 0.5;
    details.push('Slipped off x0.5');
  }
  const surface = isBox ? 'Box' : 'Rail';
  const style = info.sideways ? `${surface} Slide` : `50-50 ${surface}`;
  const base = `${spinOn >= 180 ? spinOn + ' On ' : ''}${style}`;
  mult *= varietyMult(base, recent, unique, details);
  const name = `${spinOn >= 180 ? spinOn + ' On ' : ''}${st.switchStance ? 'Switch ' : ''}${style}${info.switchUps ? ' Switch-up' : ''}`;
  return {
    kind: 'rail',
    name,
    base,
    score: round10(pts * mult),
    details,
    quality: info.fell ? 'sketchy' : 'clean',
    spinDeg: 0,
    inversions: 0,
    offAxis: null,
    grabs: [],
    grabTime: 0,
    airTime: 0,
    height: 0,
    switchTakeoff: st.switchStance,
    railDistance: info.distance,
    butterTime: 0,
    perfectPop: false,
  };
}

export function scoreButter(info: ButterInfo, recent: string[], unique: Set<string>): TrickResult | null {
  const details: string[] = [];
  const spin = info.aligned ? Math.round(Math.abs(info.spinDeg) / 180) * 180 : 0;
  if (!info.aligned) return null;
  let pts = 90 * Math.min(info.time, 4);
  if (spin > 0) pts += [0, 150, 420, 760, 1150, 1600][Math.min(5, spin / 180)];
  const press = info.press === 'nose' ? 'Nose' : 'Tail';
  const base = `${press} Butter${spin ? ' ' + spin : ''}`;
  const mult = varietyMult(base, recent, unique, details);
  return {
    kind: 'butter',
    name: base,
    base,
    score: round10(pts * mult),
    details,
    quality: 'clean',
    spinDeg: spin,
    inversions: 0,
    offAxis: null,
    grabs: [],
    grabTime: 0,
    airTime: 0,
    height: 0,
    switchTakeoff: false,
    railDistance: 0,
    butterTime: info.time,
    perfectPop: false,
  };
}
