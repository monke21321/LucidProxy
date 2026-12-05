import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { profile, type Profile } from '../state/profile';
import type { Game } from '../game/Game';

export function useProfile(): Profile {
  return useSyncExternalStore(profile.subscribe, profile.getSnapshot);
}

/** Re-render at a fixed rate while mounted (HUD style polling). */
export function useTicker(hz = 30): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last >= 1000 / hz) {
        last = t;
        setN((x) => (x + 1) % 1e9);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hz]);
  return n;
}

export function useGameEvent<T = unknown>(game: Game, ev: string, fn: (p: T) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => game.on(ev, (p) => ref.current(p as T)), [game, ev]);
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
}

export function fmtSpeed(ms: number, units: 'kmh' | 'mph'): string {
  return units === 'mph' ? (ms * 2.23694).toFixed(0) : (ms * 3.6).toFixed(0);
}

export function timeAgo(t: number): string {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on} />;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function Bar({ frac, kind = '' }: { frac: number; kind?: string }) {
  return (
    <div className={`bar ${kind}`}>
      <i style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%` }} />
    </div>
  );
}

export function ScreenHead({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="screen-head">
      <button className="btn back-btn" onClick={onBack} title="Back (Esc)">
        ←
      </button>
      <h2 className="section-title">{title}</h2>
      <div className="grow" />
      {children}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <span className="kbd">{children}</span>;
}
