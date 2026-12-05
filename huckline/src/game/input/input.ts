// Unified input: keyboard + Gamepad API (Xbox / PlayStation standard mapping) + touch.
import type { GrabType, SkierInput } from '../physics/skier';

export type Action = 'pause' | 'restart' | 'skipLift' | 'camera' | 'chat' | 'confirm';

export interface TouchState {
  stickX: number;
  stickY: number;
  jump: boolean;
  grab: boolean;
  grab2: boolean;
  rollL: boolean;
  rollR: boolean;
  press: number;
}

const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<Action>();
  private padPrev: boolean[] = [];
  touch: TouchState = { stickX: 0, stickY: 0, jump: false, grab: false, grab2: false, rollL: false, rollR: false, press: 0 };
  gamepadName = '';
  lastDevice: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';
  enabled = true;

  constructor(private target: Window = window) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
  }

  dispose() {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
  }

  private typing(): boolean {
    const el = document.activeElement as HTMLElement | null;
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  private onDown = (e: KeyboardEvent) => {
    if (this.typing()) return;
    if (PREVENT.has(e.code)) e.preventDefault();
    this.lastDevice = 'keyboard';
    if (!e.repeat) {
      if (e.code === 'Escape') this.pressed.add('pause');
      if (e.code === 'KeyR') this.pressed.add('restart');
      if (e.code === 'KeyF') this.pressed.add('skipLift');
      if (e.code === 'KeyC') this.pressed.add('camera');
      if (e.code === 'KeyT' || e.code === 'Enter') this.pressed.add(e.code === 'Enter' ? 'confirm' : 'chat');
    }
    this.keys.add(e.code);
  };

  private onUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
  };

  /** Edge-triggered actions since last call. */
  consume(a: Action): boolean {
    const had = this.pressed.has(a);
    this.pressed.delete(a);
    return had;
  }

  clearActions() {
    this.pressed.clear();
  }

  private k(...codes: string[]): boolean {
    for (const c of codes) if (this.keys.has(c)) return true;
    return false;
  }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** Poll everything and build the skier input for this frame. */
  read(out: SkierInput): SkierInput {
    let steer = 0;
    let pitch = 0;
    let roll = 0;
    let lean = 0;
    let jump = false;
    let shift = false;
    let q = false;
    let e = false;
    if (this.enabled && !this.typing()) {
      steer = (this.k('KeyD') ? 1 : 0) - (this.k('KeyA') ? 1 : 0);
      pitch = (this.k('KeyW') ? 1 : 0) - (this.k('KeyS') ? 1 : 0);
      roll = (this.k('ArrowRight') ? 1 : 0) - (this.k('ArrowLeft') ? 1 : 0);
      lean = (this.k('ArrowUp') ? 1 : 0) - (this.k('ArrowDown') ? 1 : 0);
      jump = this.k('Space');
      shift = this.k('ShiftLeft', 'ShiftRight');
      q = this.k('KeyQ');
      e = this.k('KeyE');
    }

    const gp = this.pad();
    if (gp) {
      this.gamepadName = gp.id;
      const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
      const ax = gp.axes;
      const b = (i: number) => !!gp.buttons[i]?.pressed;
      const lx = dz(ax[0] ?? 0);
      const ly = dz(ax[1] ?? 0);
      const rx = dz(ax[2] ?? 0);
      const ry = dz(ax[3] ?? 0);
      const dpadX = (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
      const any = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) > 0 || gp.buttons.some((bt) => bt.pressed);
      if (any) this.lastDevice = 'gamepad';
      if (Math.abs(lx) > Math.abs(steer)) steer = lx;
      if (dpadX) steer = dpadX;
      if (Math.abs(ly) > Math.abs(pitch)) pitch = -ly;
      if (Math.abs(rx) > Math.abs(roll)) roll = rx;
      if (Math.abs(ry) > Math.abs(lean)) lean = -ry;
      jump = jump || b(0);
      shift = shift || b(2) || b(6);
      q = q || b(4);
      e = e || b(5) || b(7);
      const edge = (i: number, a: Action) => {
        const now = b(i);
        if (now && !this.padPrev[i]) this.pressed.add(a);
        this.padPrev[i] = now;
      };
      edge(9, 'pause');
      edge(8, 'restart');
      edge(3, 'skipLift');
      edge(12, 'camera');
      edge(1, 'confirm');
    }

    const t = this.touch;
    if (t.stickX || t.stickY || t.jump || t.grab || t.grab2 || t.rollL || t.rollR || t.press) {
      this.lastDevice = 'touch';
      if (Math.abs(t.stickX) > Math.abs(steer)) steer = t.stickX;
      if (Math.abs(t.stickY) > Math.abs(pitch)) pitch = t.stickY;
      if (t.rollL) roll = -1;
      if (t.rollR) roll = 1;
      if (t.press) lean = t.press;
      jump = jump || t.jump;
      shift = shift || t.grab;
      e = e || t.grab2;
    }

    let grab: GrabType | null = null;
    if (q && e) grab = 'truck';
    else if (shift && q) grab = 'safety';
    else if (shift && e) grab = 'blunt';
    else if (q) grab = 'japan';
    else if (e) grab = 'mute';
    else if (shift) grab = 'tail';

    out.steer = Math.max(-1, Math.min(1, steer));
    out.pitch = Math.max(-1, Math.min(1, pitch));
    out.roll = Math.max(-1, Math.min(1, roll));
    out.lean = Math.max(-1, Math.min(1, lean));
    out.jump = jump;
    out.grab = grab;
    return out;
  }

  hasGamepad(): boolean {
    return !!this.pad();
  }
}
