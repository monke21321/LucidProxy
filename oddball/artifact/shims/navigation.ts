/** Stand-in for next/navigation in the artifact build, backed by hash routing. */
import { useSyncExternalStore } from 'react';
import { currentPath, navigate, subscribe } from '../routes';

const router = {
  push: (path: string) => navigate(path),
  replace: (path: string) => navigate(path, { replace: true }),
  back: () => window.history.back(),
  forward: () => window.history.forward(),
  refresh: () => undefined,
  prefetch: () => undefined,
};

export function useRouter() {
  return router;
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, currentPath, () => '/');
}

export function notFound(): never {
  throw new Error('Not found');
}
