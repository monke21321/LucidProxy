'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { dayNumberFor } from '@/lib/game/daily';
import { useHydration, useStore } from '@/lib/store';

/** Re-renders every `interval` ms with the current time. Null until mounted. */
export function useNow(interval = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, interval);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [interval]);
  return now;
}

/** Today's daily set number for the player's local date (null before mount). */
export function useToday(): number | null {
  const now = useNow(30_000);
  return now === null ? null : dayNumberFor(new Date(now));
}

export function useHydrated(): boolean {
  return useHydration((s) => s.hydrated);
}

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener('change', cb);
    return () => mql.removeEventListener('change', cb);
  };
}

export function useMediaQuery(query: string, serverValue = false): boolean {
  return useSyncExternalStore(
    subscribeMedia(query),
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

function subscribeHostTheme(cb: () => void) {
  const observer = new MutationObserver(cb);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function hostTheme(): 'light' | 'dark' | null {
  const t = document.documentElement.dataset.theme;
  return t === 'light' || t === 'dark' ? t : null;
}

/** Resolved theme after applying the "system" preference. A host page (the artifact viewer) may set data-theme. */
export function useResolvedTheme(): 'light' | 'dark' {
  const pref = useStore((s) => s.settings.theme);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const host = useSyncExternalStore(subscribeHostTheme, hostTheme, () => null);
  if (pref === 'system') return host ?? (systemDark ? 'dark' : 'light');
  return pref;
}

export function useReducedMotionPref(): boolean {
  const pref = useStore((s) => s.settings.motion);
  const systemReduce = useMediaQuery('(prefers-reduced-motion: reduce)');
  if (pref === 'system') return systemReduce;
  return pref === 'reduce';
}
