// Replays persisted in IndexedDB. Keeps every favourite plus the most recent non-favourites.
import { packReplay, unpackReplay, type Replay } from '../game/replay/replay';

const DB = 'huckline';
const STORE = 'replays';
const KEEP_RECENT = 12;

export type ReplayMeta = Omit<Replay, 'frames' | 'events'> & { events: number };

let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(STORE, mode);
        const r = fn(t.objectStore(STORE));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

export async function saveReplay(r: Replay): Promise<void> {
  await tx('readwrite', (s) => s.put(packReplay(r)));
  await prune();
}

export async function listReplays(): Promise<ReplayMeta[]> {
  const all = (await tx('readonly', (s) => s.getAll())) as ReturnType<typeof packReplay>[];
  return all
    .map(({ frames: _f, events, ...rest }) => ({ ...rest, events: events.length }))
    .sort((a, b) => b.date - a.date);
}

export async function loadReplay(id: string): Promise<Replay | null> {
  const o = (await tx('readonly', (s) => s.get(id))) as ReturnType<typeof packReplay> | undefined;
  return o ? unpackReplay(o) : null;
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  const o = (await tx('readonly', (s) => s.get(id))) as ReturnType<typeof packReplay> | undefined;
  if (!o) return;
  o.favorite = favorite;
  await tx('readwrite', (s) => s.put(o));
}

export async function renameReplay(id: string, name: string): Promise<void> {
  const o = (await tx('readonly', (s) => s.get(id))) as ReturnType<typeof packReplay> | undefined;
  if (!o) return;
  o.name = name;
  await tx('readwrite', (s) => s.put(o));
}

export async function deleteReplay(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

async function prune() {
  const list = await listReplays();
  const recent = list.filter((r) => !r.favorite);
  for (const r of recent.slice(KEEP_RECENT)) await deleteReplay(r.id);
}
