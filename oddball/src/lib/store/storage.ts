import type { StateStorage } from 'zustand/middleware';

/**
 * localStorage that never throws. Private browsing modes and full quotas make
 * localStorage fail; we fall back to memory and remember that it happened so
 * the UI can warn that progress won't survive a reload.
 */
const memory = new Map<string, string>();
let failed = false;
const listeners = new Set<(failed: boolean) => void>();

function markFailed() {
  if (failed) return;
  failed = true;
  listeners.forEach((l) => l(true));
}

export const safeStorage: StateStorage = {
  getItem(name) {
    try {
      const v = window.localStorage.getItem(name);
      return v ?? memory.get(name) ?? null;
    } catch {
      markFailed();
      return memory.get(name) ?? null;
    }
  },
  setItem(name, value) {
    memory.set(name, value);
    try {
      window.localStorage.setItem(name, value);
    } catch {
      markFailed();
    }
  },
  removeItem(name) {
    memory.delete(name);
    try {
      window.localStorage.removeItem(name);
    } catch {
      markFailed();
    }
  },
};

export function storageFailed(): boolean {
  return failed;
}

export function onStorageFailure(listener: (failed: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
