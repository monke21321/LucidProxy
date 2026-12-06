/**
 * Hash routing for the artifact build. The artifact viewer only passes a plain
 * #name between its URL and the page, so app paths map to names like #daily
 * and #archive-12. "settings" is reserved by the viewer, hence #prefs.
 */
const HASH_BY_PATH: Record<string, string> = {
  '/': '',
  '/daily': 'daily',
  '/play': 'play',
  '/party': 'party',
  '/archive': 'archive',
  '/collection': 'collection',
  '/stats': 'stats',
  '/settings': 'prefs',
  '/how-to-play': 'how-to-play',
};

const PATH_BY_HASH: Record<string, string> = Object.fromEntries(
  Object.entries(HASH_BY_PATH).map(([path, hash]) => [hash, path]),
);

export function hashFor(path: string): string {
  const clean = path.split(/[?#]/)[0] || '/';
  const named = HASH_BY_PATH[clean];
  if (named !== undefined) return named;
  const day = /^\/archive\/(\d{1,5})$/.exec(clean);
  if (day) return `archive-${day[1]}`;
  return clean.replace(/^\/+/, '').replace(/[^A-Za-z0-9-]/g, '-');
}

export function hrefFor(path: string): string {
  const hash = hashFor(path);
  return hash ? `#${hash}` : '#';
}

export function pathFor(hash: string): string {
  const name = hash.replace(/^#/, '');
  const named = PATH_BY_HASH[name];
  if (named !== undefined) return named;
  const day = /^archive-(\d{1,5})$/.exec(name);
  if (day) return `/archive/${day[1]}`;
  return `/${name}`;
}

export function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function currentPath(): string {
  return pathFor(window.location.hash);
}

export function navigate(path: string, opts: { replace?: boolean } = {}): void {
  const href = hrefFor(path);
  if (opts.replace) window.location.replace(href);
  else window.location.hash = href.slice(1);
}
