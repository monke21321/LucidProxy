import { useState } from 'react';
import { profile as store } from '../state/profile';
import { levelFromXp, seasonInfo, seasonTier, SEASON } from '../state/progression';
import { TAG_COLORS, resolveLoadout } from '../state/catalog';
import { Bar, fmt, useProfile } from './common';
import type { NetStatus } from '../game/net/client';
import type { RoomSummary } from '../../shared/protocol';

export type Screen = 'locker' | 'settings' | 'season' | 'challenges' | 'leaderboards' | 'replays' | 'multiplayer' | 'friends';

interface Props {
  onRide: (mode: 'solo' | 'multi') => void;
  onOpen: (s: Screen) => void;
  netStatus: NetStatus;
  room: RoomSummary | null;
  pendingFriendRequests: number;
}

export function MainMenu({ onRide, onOpen, netStatus, room, pendingFriendRequests }: Props) {
  const p = useProfile();
  const [mode, setMode] = useState<'solo' | 'multi'>(room ? 'multi' : 'solo');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const lv = levelFromXp(p.xp);
  const season = seasonInfo();
  const tier = seasonTier(p.season.xp);
  const challenges = store.todaysChallenges();
  const unclaimed = Array.from({ length: tier.tier }, (_, i) => i + 1).filter((t) => !p.season.claimed.includes(t)).length;
  const ski = resolveLoadout(p.loadout).skiName;

  const saveName = () => {
    const n = name.replace(/[^\w .\-]/g, '').trim().slice(0, 18);
    if (n.length >= 2) store.update((d) => void (d.name = n));
    else setName(p.name);
    setEditing(false);
  };

  const ride = () => {
    if (mode === 'multi' && !room) onOpen('multiplayer');
    else onRide(mode);
  };

  return (
    <div className="menu">
      <div className="menu-left">
        <div className="logo">
          HUCKLINE
          <span className="logo-mark" />
        </div>
        <div className="menu-tagline">Freeski park sessions. Spin it, stomp it, bank it.</div>

        <div className="mode-toggle">
          <button className={mode === 'solo' ? 'on' : ''} onClick={() => setMode('solo')}>
            Solo
          </button>
          <button className={mode === 'multi' ? 'on' : ''} onClick={() => setMode('multi')}>
            Multiplayer {room ? '●' : ''}
          </button>
        </div>
        <button className="ride-btn" onClick={ride} data-testid="ride">
          <span>Ride</span>
          <small>{mode === 'solo' ? 'SOLO RUN' : room ? room.name.toUpperCase() : 'FIND A SESSION'}</small>
        </button>

        <div className="menu-nav" style={{ marginTop: 14 }}>
          <NavBtn ico="🎿" label="Locker" onClick={() => onOpen('locker')} />
          <NavBtn ico="🌐" label="Multiplayer" onClick={() => onOpen('multiplayer')} badge={netStatus === 'online' ? (room ? 'IN SESSION' : 'ONLINE') : undefined} />
          <NavBtn ico="★" label="Season Pass" onClick={() => onOpen('season')} badge={unclaimed ? `${unclaimed} REWARD${unclaimed > 1 ? 'S' : ''}` : undefined} />
          <NavBtn ico="◎" label="Daily Challenges" onClick={() => onOpen('challenges')} badge={`${p.daily.completed.length}/3`} />
          <NavBtn ico="▲" label="Leaderboards" onClick={() => onOpen('leaderboards')} />
          <NavBtn ico="▶" label="Replays" onClick={() => onOpen('replays')} />
          <NavBtn ico="☺" label="Friends" onClick={() => onOpen('friends')} badge={pendingFriendRequests ? `${pendingFriendRequests} NEW` : undefined} />
          <NavBtn ico="⚙" label="Settings" onClick={() => onOpen('settings')} />
        </div>
        <div className="menu-footer">
          <span>
            <span className="kbd">Space</span> jump · <span className="kbd">WASD</span> ride &amp; trick · <span className="kbd">←→</span> roll · <span className="kbd">Shift Q E</span> grab
          </span>
          <span>Gamepad supported</span>
        </div>
      </div>

      <div />

      <div className="menu-right">
        <div className="panel card profile-card">
          <div className="row">
            <div className="level-badge">{lv.level}</div>
            <div className="grow" style={{ minWidth: 0 }}>
              {editing ? (
                <input className="text" autoFocus value={name} maxLength={18} onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === 'Enter' && saveName()} style={{ width: '100%' }} />
              ) : (
                <div className="name" style={{ color: p.tagColor, cursor: 'pointer' }} onClick={() => setEditing(true)} title="Click to rename">
                  {p.name} <span style={{ fontSize: 13, opacity: 0.6 }}>✎</span>
                </div>
              )}
              <div className="muted" style={{ fontSize: 12 }}>
                {fmt(lv.into)} / {fmt(lv.need)} XP · riding {ski}
              </div>
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            <Bar frac={lv.frac} />
          </div>
          <div className="row" style={{ marginTop: 10, gap: 6 }}>
            {TAG_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => store.update((d) => void (d.tagColor = c))}
                style={{ width: 20, height: 20, borderRadius: 6, border: c === p.tagColor ? '2px solid #fff' : '2px solid transparent', background: c, cursor: 'pointer', padding: 0 }}
                title="Name tag colour"
              />
            ))}
          </div>
          <div className="row" style={{ marginTop: 12, fontSize: 12, justifyContent: 'space-between' }}>
            <span className="muted">Best run</span>
            <b>{fmt(p.pbs.bestRun)}</b>
          </div>
          <div className="row" style={{ fontSize: 12, justifyContent: 'space-between' }}>
            <span className="muted">Best trick</span>
            <b>{p.pbs.bestTrickName || '—'}</b>
          </div>
        </div>

        <div className="panel card" onClick={() => onOpen('challenges')} style={{ cursor: 'pointer' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="sub">Daily challenges</span>
            <span className="tag">{p.daily.completed.length}/3</span>
          </div>
          {challenges.map((c) => {
            const done = p.daily.completed.includes(c.key);
            const prog = Math.min(c.target, p.daily.progress[c.key] ?? 0);
            return (
              <div key={c.key} className={`challenge-mini ${done ? 'done' : ''}`}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span>{done ? '✓ ' : ''}{c.text}</span>
                  <span className="muted" style={{ fontSize: 11 }}>+{c.xp}</span>
                </div>
                <Bar frac={prog / c.target} kind={done ? '' : 'gold'} />
              </div>
            );
          })}
        </div>

        <div className="panel card" onClick={() => onOpen('season')} style={{ cursor: 'pointer' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="sub">{SEASON.name.replace('Season 1', `Season ${season.number}`)}</span>
            <span className="muted" style={{ fontSize: 12 }}>{season.daysLeft}d left</span>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <div className="h-display" style={{ fontSize: 28 }}>
              Tier {tier.tier}
            </div>
            <div className="grow">
              <Bar frac={tier.frac} kind="coral" />
            </div>
          </div>
        </div>

        {netStatus !== 'offline' && (
          <div className="panel card" style={{ fontSize: 13 }}>
            <span className="dot" style={{ background: netStatus === 'online' ? 'var(--mint)' : 'var(--gold)', marginRight: 8 }} />
            {netStatus === 'online' ? (room ? `In session: ${room.name} (${room.count}/${room.max})` : 'Connected to the HUCKLINE server') : 'Connecting…'}
          </div>
        )}
      </div>
    </div>
  );
}

function NavBtn({ ico, label, onClick, badge }: { ico: string; label: string; onClick: () => void; badge?: string }) {
  return (
    <button className="nav-btn" onClick={onClick}>
      <span className="ico">{ico}</span>
      {label}
      {badge && <span className="badge">{badge}</span>}
    </button>
  );
}
