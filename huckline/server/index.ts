// HUCKLINE multiplayer + leaderboard server.
// In production it also serves the built client from ../dist.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { Leaderboards } from './leaderboard';
import { Rooms } from './rooms';
import { Duels } from './duels';
import {
  ROOM_MAX,
  STATE_LEN,
  type Board,
  type ChatMessage,
  type Hello,
  type JoinResult,
  type PlayerPublic,
  type RunSubmit,
} from '../shared/protocol';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? process.env.HUCKLINE_SERVER_PORT ?? 3001);
const DIST = join(here, '..', 'dist');
const DATA = process.env.HUCKLINE_DATA_DIR ?? join(here, 'data');
const PROD = process.env.NODE_ENV === 'production';

const boards = new Leaderboards(join(DATA, 'leaderboard.json'));
await boards.load();

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function handleHttp(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/api/health') return json(res, 200, { ok: true, players: presence.size, rooms: rooms.list().length });
  if (url.pathname === '/api/leaderboard') {
    const board = (url.searchParams.get('board') ?? 'all') as Board;
    return json(res, 200, { board, entries: boards.get(board) });
  }
  if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });
  if (!PROD) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('HUCKLINE server running. Open the Vite dev server (port 5173) to play.');
  }
  // static files
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^([.][.][/\\])+/, '');
  if (p === '/' || p === '\\') p = '/index.html';
  let file = join(DIST, p);
  if (file !== DIST && !file.startsWith(DIST + sep)) return json(res, 403, { error: 'forbidden' });
  try {
    const s = await stat(file);
    if (s.isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(DIST, 'index.html'); // SPA fallback
  }
  try {
    const body = await readFile(file);
    const ext = extname(file);
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': file.includes(`${'/'}assets${'/'}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(body);
  } catch {
    json(res, 404, { error: 'not found' });
  }
}

const http = createServer((req, res) => {
  handleHttp(req, res).catch((e) => {
    console.error(e);
    json(res, 500, { error: 'server error' });
  });
});

const io = new Server(http, { cors: { origin: true }, maxHttpBufferSize: 64 * 1024 });

/** Everybody connected, keyed by socket id. */
const presence = new Map<string, PlayerPublic>();
const rooms = new Rooms();
const duels = new Duels(io, presence);
let chatId = 1;

function clean(s: unknown, max: number): string {
  return String(s ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, max);
}

function socketByProfile(profileId: string): Socket | undefined {
  for (const [sid, p] of presence) if (p.profileId === profileId) return io.sockets.sockets.get(sid);
  return undefined;
}

function systemChat(room: string, text: string) {
  const msg: ChatMessage = { id: chatId++, sid: '', name: '', color: '#9fb3c8', text, t: Date.now(), system: true };
  rooms.pushChat(room, msg);
  io.to(room).emit('chat', msg);
}

function leaveRoom(socket: Socket) {
  const me = presence.get(socket.id);
  if (!me || !me.room) return;
  const room = me.room;
  socket.leave(room);
  rooms.remove(room, socket.id);
  me.room = null;
  socket.to(room).emit('player:leave', socket.id);
  systemChat(room, `${me.name} left`);
  duels.forfeit(socket.id, 'left the session');
}

io.on('connection', (socket) => {
  let lastState = 0;
  let chatBudget = 5;
  const chatRefill = setInterval(() => (chatBudget = Math.min(5, chatBudget + 1)), 2000);

  socket.on('time', (ack: (t: number) => void) => typeof ack === 'function' && ack(Date.now()));

  socket.on('hello', (h: Hello, ack?: (ok: boolean) => void) => {
    if (!h || typeof h !== 'object') return;
    const p: PlayerPublic = {
      sid: socket.id,
      profileId: clean(h.profileId, 40) || socket.id,
      name: clean(h.name, 18) || 'Rider',
      tagColor: /^#[0-9a-f]{6}$/i.test(h.tagColor) ? h.tagColor : '#ffffff',
      level: Math.max(1, Math.min(99, Number(h.level) || 1)),
      outfit: h.outfit,
      room: presence.get(socket.id)?.room ?? null,
      score: 0,
    };
    presence.set(socket.id, p);
    if (p.room) socket.to(p.room).emit('player:update', p);
    ack?.(true);
  });

  socket.on('room:list', (ack: (r: unknown) => void) => typeof ack === 'function' && ack(rooms.list()));

  socket.on('room:join', (req: { id?: string; code?: string; create?: boolean }, ack: (r: JoinResult) => void) => {
    const me = presence.get(socket.id);
    if (!me || typeof ack !== 'function') return;
    let roomId: string | null = null;
    if (req?.create) roomId = rooms.createPrivate();
    else if (req?.code) roomId = rooms.byCode(clean(req.code, 8).toUpperCase());
    else if (req?.id) roomId = rooms.has(req.id) ? req.id : null;
    else roomId = rooms.quickJoin();
    if (!roomId) return ack({ ok: false, error: 'Session not found' });
    if (rooms.count(roomId) >= ROOM_MAX && me.room !== roomId) return ack({ ok: false, error: 'Session is full' });
    if (me.room !== roomId) {
      leaveRoom(socket);
      socket.join(roomId);
      rooms.add(roomId, socket.id);
      me.room = roomId;
      me.score = 0;
      socket.to(roomId).emit('player:join', me);
      systemChat(roomId, `${me.name} joined`);
    }
    const players = rooms.members(roomId).map((sid) => presence.get(sid)).filter((p): p is PlayerPublic => !!p && p.sid !== socket.id);
    ack({ ok: true, room: rooms.summary(roomId), players, chat: rooms.chat(roomId) });
  });

  socket.on('room:leave', () => leaveRoom(socket));

  socket.on('state', (s: unknown) => {
    const me = presence.get(socket.id);
    if (!me?.room || !Array.isArray(s) || s.length !== STATE_LEN) return;
    const now = Date.now();
    if (now - lastState < 40) return; // max 25 Hz
    lastState = now;
    for (let i = 0; i < STATE_LEN; i++) if (typeof s[i] !== 'number' || !Number.isFinite(s[i])) return;
    socket.volatile.to(me.room).emit('state', socket.id, s);
  });

  socket.on('trick', (t: { name: string; score: number; total: number }) => {
    const me = presence.get(socket.id);
    if (!me?.room || !t) return;
    me.score = Math.max(0, Math.min(5_000_000, Number(t.total) || 0));
    socket.to(me.room).emit('trick', socket.id, { name: clean(t.name, 60), score: Math.round(Number(t.score) || 0), total: me.score });
  });

  socket.on('chat', (text: string) => {
    const me = presence.get(socket.id);
    if (!me?.room) return;
    const t = clean(text, 160);
    if (!t || chatBudget <= 0) return;
    chatBudget--;
    const msg: ChatMessage = { id: chatId++, sid: socket.id, name: me.name, color: me.tagColor, text: t, t: Date.now() };
    rooms.pushChat(me.room, msg);
    io.to(me.room).emit('chat', msg);
  });

  socket.on('run:submit', async (r: RunSubmit, ack?: (res: { daily: number; all: number; trick: number }) => void) => {
    const me = presence.get(socket.id);
    if (!me || !r) return;
    const res = await boards.submit(me, r);
    ack?.(res);
    io.emit('lb:changed');
  });

  socket.on('lb:get', (board: Board, ack: (e: unknown) => void) => typeof ack === 'function' && ack(boards.get(board)));

  socket.on('presence:get', (ack: (e: unknown) => void) => {
    if (typeof ack !== 'function') return;
    ack(Array.from(presence.values()).map(({ outfit: _o, ...p }) => ({ ...p, roomName: p.room ? rooms.summary(p.room)?.name ?? null : null })));
  });

  // ---- friends (identified by persistent profile id; the server only relays)
  socket.on('friend:request', (toProfile: string) => {
    const me = presence.get(socket.id);
    const target = socketByProfile(clean(toProfile, 40));
    if (!me || !target || target.id === socket.id) return;
    target.emit('friend:request', { profileId: me.profileId, name: me.name });
  });
  socket.on('friend:respond', (r: { toProfile: string; accept: boolean }) => {
    const me = presence.get(socket.id);
    const target = socketByProfile(clean(r?.toProfile, 40));
    if (!me || !target) return;
    target.emit('friend:response', { profileId: me.profileId, name: me.name, accept: !!r.accept });
  });

  // ---- 1v1 duels
  socket.on('duel:challenge', (toSid: string) => duels.challenge(socket, String(toSid)));
  socket.on('duel:respond', (r: { duelId: string; accept: boolean }) => duels.respond(socket, r));
  socket.on('duel:score', (r: { duelId: string; score: number; finished: boolean }) => duels.score(socket, r));

  socket.on('disconnect', () => {
    clearInterval(chatRefill);
    leaveRoom(socket);
    duels.forfeit(socket.id, 'disconnected');
    presence.delete(socket.id);
  });
});

setInterval(() => duels.tick(), 1000);

http.listen(PORT, () => {
  console.log(`HUCKLINE server listening on http://localhost:${PORT}${PROD ? '' : ' (API + multiplayer; client on Vite)'}`);
});
