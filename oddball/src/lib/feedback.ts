'use client';

import { useStore } from '@/lib/store';
import type { TierId } from '@/lib/game/types';

/**
 * Tiny synthesised sound effects (no audio files) and vibration patterns.
 * Both respect the player's settings and fail silently where unsupported.
 */

type Cue = 'tap' | 'invalid' | 'tick' | 'timeout' | 'complete' | TierId;

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(ac: AudioContext, freq: number, start: number, dur: number, volume: number, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + start);
  gain.gain.setValueAtTime(0.0001, ac.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), ac.currentTime + start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur + 0.02);
}

const SCALES: Record<TierId, number[]> = {
  obvious: [523.25],
  offbeat: [523.25, 659.25],
  obscure: [523.25, 659.25, 783.99],
  oddball: [523.25, 659.25, 783.99, 1046.5],
};

export function playCue(cue: Cue, opts?: { force?: boolean; volume?: number }) {
  const { sound, volume } = useStore.getState().settings;
  if (!sound && !opts?.force) return;
  const ac = audio();
  if (!ac) return;
  const v = 0.18 * (opts?.volume ?? volume);
  if (v <= 0) return;
  switch (cue) {
    case 'tap':
      tone(ac, 880, 0, 0.05, v * 0.5, 'triangle');
      break;
    case 'tick':
      tone(ac, 1200, 0, 0.04, v * 0.35, 'square');
      break;
    case 'invalid':
      tone(ac, 196, 0, 0.16, v, 'sawtooth');
      tone(ac, 147, 0.08, 0.18, v * 0.8, 'sawtooth');
      break;
    case 'timeout':
      tone(ac, 392, 0, 0.18, v, 'triangle');
      tone(ac, 294, 0.14, 0.26, v, 'triangle');
      break;
    case 'complete':
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, f, i * 0.07, 0.28, v * 0.8, 'triangle'));
      break;
    default:
      SCALES[cue].forEach((f, i) => tone(ac, f, i * 0.075, 0.22, v, 'triangle'));
  }
}

const VIBES: Partial<Record<Cue, number | number[]>> = {
  tap: 8,
  invalid: [30, 40, 30],
  timeout: [60, 40, 60],
  obvious: 15,
  offbeat: 20,
  obscure: [20, 30, 20],
  oddball: [25, 30, 25, 30, 60],
  complete: [20, 40, 20, 40, 80],
};

export function vibrate(cue: Cue) {
  if (!useStore.getState().settings.haptics) return;
  const pattern = VIBES[cue];
  if (!pattern) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}

export function feedback(cue: Cue) {
  playCue(cue);
  vibrate(cue);
}

export function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}
