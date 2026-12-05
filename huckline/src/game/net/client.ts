// Socket.io client: session membership, state streaming, chat, leaderboards, friends and duels.
import { io, type Socket } from 'socket.io-client';
import type {
  Board,
  ChatMessage,
  DuelResult,
  DuelStart,
  Hello,
  JoinResult,
  LeaderEntry,
  PlayerPublic,
  RoomSummary,
  RunSubmit,
  StatePacket,
} from '../../../shared/protocol';

export type NetStatus = 'offline' | 'connecting' | 'online';

/** Built with VITE_STANDALONE=1 (a static copy with no game server behind it): never open a socket. */
export const STANDALONE = import.meta.env.VITE_STANDALONE === '1';

export interface OnlinePlayer extends Omit<PlayerPublic, 'outfit'> {
  roomName: string | null;
}

type Handler = (...args: any[]) => void; // eslint-disable-line @typescript-eslint/no-explicit-any

export class NetClient {
  socket: Socket | null = null;
  status: NetStatus = 'offline';
  room: RoomSummary | null = null;
  sid = '';
  serverOffset = 0;
  private hello: Hello | null = null;
  private handlers = new Map<string, Set<Handler>>();

  on(ev: string, fn: Handler): () => void {
    let s = this.handlers.get(ev);
    if (!s) this.handlers.set(ev, (s = new Set()));
    s.add(fn);
    return () => s!.delete(fn);
  }

  private emitLocal(ev: string, ...args: unknown[]) {
    this.handlers.get(ev)?.forEach((f) => f(...args));
  }

  private setStatus(s: NetStatus) {
    this.status = s;
    this.emitLocal('status', s);
  }

  connect(hello: Hello): Promise<boolean> {
    this.hello = hello;
    if (STANDALONE) {
      this.setStatus('offline');
      return Promise.resolve(false);
    }
    if (this.socket?.connected) {
      this.socket.emit('hello', hello);
      return Promise.resolve(true);
    }
    if (this.socket) {
      this.socket.connect();
    } else {
      this.setStatus('connecting');
      const s = io({ transports: ['websocket', 'polling'], reconnectionDelay: 800, reconnectionAttempts: 8, timeout: 6000 });
      this.socket = s;
      s.on('connect', () => {
        this.sid = s.id ?? '';
        s.emit('hello', this.hello);
        this.syncClock();
        this.setStatus('online');
        // rejoin the previous session after a reconnect
        if (this.room) void this.join(this.room.isPrivate ? { code: this.room.id.replace('prv-', '') } : { id: this.room.id });
      });
      s.on('disconnect', () => this.setStatus('connecting'));
      s.on('connect_error', () => this.setStatus('offline'));
      for (const ev of ['state', 'trick', 'chat', 'player:join', 'player:leave', 'player:update', 'friend:request', 'friend:response', 'duel:invite', 'duel:pending', 'duel:start', 'duel:opp', 'duel:result', 'duel:declined', 'duel:cancelled', 'duel:error', 'lb:changed']) {
        s.on(ev, (...args: unknown[]) => this.emitLocal(ev, ...args));
      }
    }
    return new Promise((resolve) => {
      const done = (ok: boolean) => {
        clearTimeout(timer);
        this.socket?.off('connect', onOk);
        resolve(ok);
      };
      const onOk = () => done(true);
      const timer = setTimeout(() => done(!!this.socket?.connected), 6000);
      if (this.socket?.connected) done(true);
      else this.socket?.once('connect', onOk);
    });
  }

  updateHello(h: Hello) {
    this.hello = h;
    if (this.socket?.connected) this.socket.emit('hello', h);
  }

  get connected() {
    return !!this.socket?.connected;
  }

  private syncClock() {
    const t0 = Date.now();
    this.socket?.emit('time', (server: number) => {
      const t1 = Date.now();
      this.serverOffset = server - (t0 + t1) / 2;
    });
  }

  serverNow() {
    return Date.now() + this.serverOffset;
  }

  private call<T>(ev: string, ...args: unknown[]): Promise<T | null> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) return resolve(null);
      const timer = setTimeout(() => resolve(null), 6000);
      this.socket.emit(ev, ...args, (res: T) => {
        clearTimeout(timer);
        resolve(res);
      });
    });
  }

  listRooms() {
    return this.call<RoomSummary[]>('room:list');
  }

  async join(req: { id?: string; code?: string; create?: boolean }): Promise<JoinResult> {
    const res = await this.call<JoinResult>('room:join', req);
    if (!res) return { ok: false, error: 'Could not reach the server' };
    if (res.ok && res.room) {
      this.room = res.room;
      this.emitLocal('joined', res);
    }
    return res;
  }

  leave() {
    this.socket?.emit('room:leave');
    this.room = null;
    this.emitLocal('left');
  }

  sendState(s: StatePacket) {
    if (this.room && this.socket?.connected) this.socket.volatile.emit('state', s);
  }

  sendTrick(name: string, score: number, total: number) {
    if (this.room) this.socket?.emit('trick', { name, score, total });
  }

  chat(text: string) {
    this.socket?.emit('chat', text);
  }

  submitRun(r: RunSubmit) {
    return this.call<{ daily: number; all: number; trick: number }>('run:submit', r);
  }

  leaderboard(board: Board) {
    return this.call<LeaderEntry[]>('lb:get', board);
  }

  presence() {
    return this.call<OnlinePlayer[]>('presence:get');
  }

  friendRequest(profileId: string) {
    this.socket?.emit('friend:request', profileId);
  }

  friendRespond(profileId: string, accept: boolean) {
    this.socket?.emit('friend:respond', { toProfile: profileId, accept });
  }

  challenge(sid: string) {
    this.socket?.emit('duel:challenge', sid);
  }

  respondDuel(duelId: string, accept: boolean) {
    this.socket?.emit('duel:respond', { duelId, accept });
  }

  duelScore(duelId: string, score: number, finished: boolean) {
    this.socket?.emit('duel:score', { duelId, score, finished });
  }
}

export type { ChatMessage, DuelResult, DuelStart, LeaderEntry, PlayerPublic, RoomSummary };

export const net = new NetClient();
