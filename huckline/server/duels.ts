// 1v1 score duels: both riders drop at the same moment; best run score wins.
import type { Server, Socket } from 'socket.io';
import { DUEL_SECONDS, MAX_SCORE, type DuelResult, type DuelStart, type PlayerPublic } from '../shared/protocol';

interface Duel {
  id: string;
  a: string;
  b: string;
  state: 'invited' | 'running' | 'done';
  created: number;
  startAt: number;
  scores: Record<string, number>;
  finished: Record<string, boolean>;
}

const COUNTDOWN_MS = 4000;
const INVITE_TTL = 20000;

export class Duels {
  private duels = new Map<string, Duel>();
  private seq = 1;

  constructor(
    private io: Server,
    private presence: Map<string, PlayerPublic>,
  ) {}

  private busy(sid: string): Duel | undefined {
    for (const d of this.duels.values()) if (d.state !== 'done' && (d.a === sid || d.b === sid)) return d;
    return undefined;
  }

  challenge(socket: Socket, to: string) {
    const me = this.presence.get(socket.id);
    const them = this.presence.get(to);
    if (!me || !them || to === socket.id) return;
    if (!me.room || me.room !== them.room) return void socket.emit('duel:error', 'You can only challenge riders in your session.');
    if (this.busy(socket.id) || this.busy(to)) return void socket.emit('duel:error', `${them.name} is already in a duel.`);
    const id = `d${this.seq++}`;
    this.duels.set(id, { id, a: socket.id, b: to, state: 'invited', created: Date.now(), startAt: 0, scores: {}, finished: {} });
    this.io.to(to).emit('duel:invite', { duelId: id, from: { sid: me.sid, name: me.name, color: me.tagColor } });
    socket.emit('duel:pending', { duelId: id, to: { sid: them.sid, name: them.name } });
  }

  respond(socket: Socket, r: { duelId: string; accept: boolean }) {
    const d = this.duels.get(String(r?.duelId));
    if (!d || d.state !== 'invited' || d.b !== socket.id) return;
    if (!r.accept) {
      d.state = 'done';
      this.io.to(d.a).emit('duel:declined', { duelId: d.id, name: this.presence.get(d.b)?.name ?? 'Rider' });
      this.duels.delete(d.id);
      return;
    }
    d.state = 'running';
    d.startAt = Date.now() + COUNTDOWN_MS;
    d.scores = { [d.a]: 0, [d.b]: 0 };
    d.finished = { [d.a]: false, [d.b]: false };
    const pa = this.presence.get(d.a)!;
    const pb = this.presence.get(d.b)!;
    const msg = (opp: PlayerPublic): DuelStart => ({ duelId: d.id, startAt: d.startAt, duration: DUEL_SECONDS, opponent: { sid: opp.sid, name: opp.name, color: opp.tagColor } });
    this.io.to(d.a).emit('duel:start', msg(pb));
    this.io.to(d.b).emit('duel:start', msg(pa));
  }

  score(socket: Socket, r: { duelId: string; score: number; finished: boolean }) {
    const d = this.duels.get(String(r?.duelId));
    if (!d || d.state !== 'running' || (d.a !== socket.id && d.b !== socket.id)) return;
    if (d.finished[socket.id]) return;
    d.scores[socket.id] = Math.round(Math.max(0, Math.min(MAX_SCORE, Number(r.score) || 0)));
    if (r.finished) d.finished[socket.id] = true;
    const opp = d.a === socket.id ? d.b : d.a;
    this.io.to(opp).emit('duel:opp', { duelId: d.id, score: d.scores[socket.id], finished: !!r.finished });
    if (d.finished[d.a] && d.finished[d.b]) this.end(d, 'Both riders finished');
  }

  forfeit(sid: string, why: string) {
    const d = this.busy(sid);
    if (!d) return;
    if (d.state === 'invited') {
      this.duels.delete(d.id);
      const other = d.a === sid ? d.b : d.a;
      this.io.to(other).emit('duel:cancelled', { duelId: d.id });
      return;
    }
    const name = this.presence.get(sid)?.name ?? 'Opponent';
    d.scores[sid] = -1;
    this.end(d, `${name} ${why}`);
  }

  tick() {
    const now = Date.now();
    for (const d of this.duels.values()) {
      if (d.state === 'invited' && now - d.created > INVITE_TTL) {
        this.duels.delete(d.id);
        this.io.to(d.a).emit('duel:cancelled', { duelId: d.id });
        this.io.to(d.b).emit('duel:cancelled', { duelId: d.id });
      } else if (d.state === 'running' && now > d.startAt + DUEL_SECONDS * 1000 + 3000) {
        this.end(d, 'Time is up');
      }
    }
  }

  private end(d: Duel, reason: string) {
    if (d.state === 'done') return;
    d.state = 'done';
    const sa = d.scores[d.a] ?? 0;
    const sb = d.scores[d.b] ?? 0;
    const winner = sa === sb ? null : sa > sb ? d.a : d.b;
    const names: Record<string, string> = {
      [d.a]: this.presence.get(d.a)?.name ?? 'Rider',
      [d.b]: this.presence.get(d.b)?.name ?? 'Rider',
    };
    const res: DuelResult = { duelId: d.id, scores: { [d.a]: Math.max(0, sa), [d.b]: Math.max(0, sb) }, names, winner, reason };
    this.io.to(d.a).emit('duel:result', res);
    this.io.to(d.b).emit('duel:result', res);
    this.duels.delete(d.id);
  }
}
