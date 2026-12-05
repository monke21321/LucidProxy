import { useEffect, useRef, useState } from 'react';
import { net, STANDALONE, type NetStatus, type OnlinePlayer } from '../game/net/client';
import type { ChatMessage, RoomSummary } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { profile as store } from '../state/profile';
import { ScreenHead, useProfile } from './common';

export function Lobby({ status, room, onBack, onRide, onConnect }: { status: NetStatus; room: RoomSummary | null; onBack: () => void; onRide: () => void; onConnect: () => void }) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [players, setPlayers] = useState<OnlinePlayer[]>([]);

  useEffect(() => {
    if (status !== 'online') return;
    let alive = true;
    const refresh = async () => {
      const [r, p] = await Promise.all([net.listRooms(), net.presence()]);
      if (!alive) return;
      if (r) setRooms(r);
      if (p) setPlayers(p);
    };
    void refresh();
    const iv = setInterval(refresh, 3000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [status, room?.id]);

  const join = async (req: { id?: string; code?: string; create?: boolean }) => {
    setBusy(true);
    setMsg('');
    const res = await net.join(req);
    setBusy(false);
    if (!res.ok) setMsg(res.error ?? 'Could not join');
  };

  const inRoom = room ? players.filter((p) => p.room === room.id && p.sid !== net.sid) : [];
  return (
    <div className="screen">
      <ScreenHead title="Multiplayer" onBack={onBack}>
        <span className="tag">
          <span className="dot" style={{ background: status === 'online' ? 'var(--mint)' : status === 'connecting' ? 'var(--gold)' : 'var(--coral)' }} />
          {status === 'online' ? `Online · ${players.length} rider${players.length === 1 ? '' : 's'}` : status === 'connecting' ? 'Connecting…' : 'Offline'}
        </span>
      </ScreenHead>
      {status !== 'online' ? (
        <div className="screen-body col">
          <div className="panel card col" style={{ maxWidth: 560 }}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{STANDALONE ? 'Solo-only copy' : status === 'connecting' ? 'Connecting to the HUCKLINE server…' : 'Not connected'}</div>
            <div className="muted" style={{ fontSize: 14 }}>
              {STANDALONE ? (
                <>
                  This copy of HUCKLINE runs without a game server, so sessions, chat, friends, duels and global leaderboards are off. Run the project with <code>npm run dev</code> to play online. Solo riding, progression and replays all work here.
                </>
              ) : (
                <>
                  Multiplayer needs the HUCKLINE Node server (<code>npm run dev</code> starts it alongside the client). Solo riding, progression and replays work offline.
                </>
              )}
            </div>
            {!STANDALONE && (
              <div className="row">
                <button className="btn cyan" onClick={onConnect} disabled={status === 'connecting'}>
                  Connect
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="screen-body">
          <div className="lobby">
            <div className="col" style={{ minHeight: 0 }}>
              {room && (
                <div className="panel card col">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <div className="sub">Current session</div>
                      <div style={{ fontSize: 22, fontWeight: 800 }}>{room.name}</div>
                      {room.isPrivate && <div className="muted" style={{ fontSize: 13 }}>Invite code: <b style={{ color: '#fff', letterSpacing: '0.15em' }}>{room.id.replace('prv-', '')}</b></div>}
                    </div>
                    <div className="row">
                      <button className="btn primary" onClick={onRide} style={{ fontSize: 18, padding: '12px 22px' }}>
                        Ride
                      </button>
                      <button className="btn" onClick={() => net.leave()}>
                        Leave
                      </button>
                    </div>
                  </div>
                  <div className="col" style={{ gap: 6 }}>
                    {inRoom.length === 0 && <div className="muted" style={{ fontSize: 13 }}>Nobody else here yet — share the session or wait for riders to drop in.</div>}
                    {inRoom.map((p) => (
                      <PlayerRow key={p.sid} p={p} canChallenge />
                    ))}
                  </div>
                </div>
              )}
              <div className="panel card col">
                <div className="sub">Public sessions</div>
                <button className="btn cyan" disabled={busy} onClick={() => void join({})}>
                  Quick join
                </button>
                {rooms.map((r) => (
                  <div key={r.id} className={`room ${room?.id === r.id ? 'on' : ''}`}>
                    <div className="grow">
                      <div style={{ fontWeight: 800 }}>{r.name}</div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {r.count}/{r.max} riders
                      </div>
                    </div>
                    {room?.id === r.id ? <span className="tag">Joined</span> : <button className="btn small" disabled={busy || r.count >= r.max} onClick={() => void join({ id: r.id })}>Join</button>}
                  </div>
                ))}
              </div>
              <div className="panel card col">
                <div className="sub">Private session</div>
                <div className="row">
                  <button className="btn" disabled={busy} onClick={() => void join({ create: true })}>
                    Create private session
                  </button>
                </div>
                <div className="row">
                  <input className="text grow" placeholder="Invite code" value={code} maxLength={5} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && code && void join({ code })} />
                  <button className="btn" disabled={!code || busy} onClick={() => void join({ code })}>
                    Join
                  </button>
                </div>
                {msg && <div style={{ color: 'var(--coral)', fontSize: 13 }}>{msg}</div>}
              </div>
            </div>
            <div className="panel card col scroll" style={{ minHeight: 0, alignSelf: 'flex-start', maxHeight: '100%' }}>
              <div className="sub">Riders online</div>
              {players.filter((p) => p.sid !== net.sid).length === 0 && <div className="muted" style={{ fontSize: 13 }}>Only you right now.</div>}
              {players
                .filter((p) => p.sid !== net.sid)
                .map((p) => (
                  <PlayerRow key={p.sid} p={p} canChallenge={!!room && p.room === room.id} />
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerRow({ p, canChallenge }: { p: OnlinePlayer; canChallenge?: boolean }) {
  const me = useProfile();
  const isFriend = me.friends.some((f) => f.id === p.profileId);
  const [sent, setSent] = useState(false);
  return (
    <div className="player-row">
      <span className="dot" style={{ background: p.tagColor }} />
      <b style={{ color: p.tagColor }}>{p.name}</b>
      <span className="muted" style={{ fontSize: 12 }}>
        Lv {p.level}
        {p.roomName ? ` · ${p.roomName}` : ''}
      </span>
      <div className="grow" />
      {!isFriend && (
        <button className="btn small" disabled={sent} onClick={() => (net.friendRequest(p.profileId), setSent(true))}>
          {sent ? 'Requested' : '+ Friend'}
        </button>
      )}
      {isFriend && <span className="tag" style={{ color: 'var(--mint)' }}>Friend</span>}
      {canChallenge && (
        <button className="btn small primary" onClick={() => net.challenge(p.sid)} title="1v1 score duel">
          Duel
        </button>
      )}
    </div>
  );
}

export interface FriendRequest {
  profileId: string;
  name: string;
}

export function FriendsScreen({ onBack, requests, onRespond, status }: { onBack: () => void; requests: FriendRequest[]; onRespond: (r: FriendRequest, accept: boolean) => void; status: NetStatus }) {
  const p = useProfile();
  const [online, setOnline] = useState<OnlinePlayer[]>([]);
  useEffect(() => {
    if (status !== 'online') return;
    let alive = true;
    const load = async () => {
      const r = await net.presence();
      if (alive && r) setOnline(r);
    };
    void load();
    const iv = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [status]);

  const join = async (roomId: string) => {
    await net.join({ id: roomId });
  };

  return (
    <div className="screen">
      <ScreenHead title="Friends" onBack={onBack}>
        <span className="tag">Your rider ID: {p.id.slice(0, 8)}</span>
      </ScreenHead>
      <div className="screen-body col scroll">
        {requests.length > 0 && (
          <div className="panel card col">
            <div className="sub">Friend requests</div>
            {requests.map((r) => (
              <div className="player-row" key={r.profileId}>
                <b>{r.name}</b>
                <span className="muted">wants to add you</span>
                <div className="grow" />
                <button className="btn small primary" onClick={() => onRespond(r, true)}>
                  Accept
                </button>
                <button className="btn small" onClick={() => onRespond(r, false)}>
                  Decline
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="panel card col">
          <div className="sub">Friends ({p.friends.length})</div>
          {p.friends.length === 0 && <div className="muted" style={{ fontSize: 14 }}>Add riders from the Multiplayer screen or from a session. Friends show up here with their online status.</div>}
          {p.friends.map((f) => {
            const on = online.find((o) => o.profileId === f.id);
            return (
              <div className="player-row" key={f.id}>
                <span className="dot" style={{ background: on ? 'var(--mint)' : '#556' }} />
                <b>{on?.name ?? f.name}</b>
                <span className="muted" style={{ fontSize: 12 }}>{on ? (on.roomName ? `Riding in ${on.roomName}` : 'Online') : 'Offline'}</span>
                <div className="grow" />
                {on?.room && !on.room.startsWith('prv-') && (
                  <button className="btn small cyan" onClick={() => void join(on.room!)}>
                    Join session
                  </button>
                )}
                <button className="btn small danger" onClick={() => store.removeFriend(f.id)}>
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Chat({ game, open, setOpen }: { game: Game; open: boolean; setOpen: (v: boolean) => void }) {
  const [lines, setLines] = useState<(ChatMessage & { seen: number })[]>([]);
  const [text, setText] = useState('');
  const [, force] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const add = (m: ChatMessage) => setLines((l) => [...l.slice(-30), { ...m, seen: performance.now() }]);
    const offChat = net.on('chat', add);
    const offJoin = net.on('joined', (res: { chat?: ChatMessage[] }) => setLines((res.chat ?? []).map((m) => ({ ...m, seen: performance.now() - 9000 }))));
    const iv = setInterval(() => force((x) => x + 1), 1000);
    return () => {
      offChat();
      offJoin();
      clearInterval(iv);
    };
  }, []);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);
  const now = performance.now();
  void game;
  return (
    <div className="chat" style={{ pointerEvents: open ? 'auto' : 'none' }}>
      <div className="lines">
        {lines.map((m) => (
          <div key={m.id} className={`ln ${m.system ? 'sys' : ''} ${!open && now - m.seen > 10000 ? 'fade' : ''}`}>
            {!m.system && <b style={{ color: m.color }}>{m.name}: </b>}
            {m.text}
          </div>
        ))}
      </div>
      {open && (
        <input
          ref={inputRef}
          className="text"
          placeholder="Say something… (Enter to send, Esc to close)"
          maxLength={160}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              if (text.trim()) net.chat(text.trim());
              setText('');
              setOpen(false);
              inputRef.current?.blur();
            }
            if (e.key === 'Escape') {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
        />
      )}
    </div>
  );
}
