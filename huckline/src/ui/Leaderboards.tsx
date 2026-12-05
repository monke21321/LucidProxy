import { useEffect, useState } from 'react';
import { net, STANDALONE } from '../game/net/client';
import type { Board, LeaderEntry } from '../../shared/protocol';
import { ScreenHead, Seg, fmt, fmtTime, timeAgo, useProfile } from './common';

type Tab = Board | 'personal';

export function Leaderboards({ onBack }: { onBack: () => void }) {
  const p = useProfile();
  const [tab, setTab] = useState<Tab>('all');
  const [entries, setEntries] = useState<LeaderEntry[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (tab === 'personal') return;
    let alive = true;
    setEntries(null);
    setError('');
    const load = async () => {
      let res: LeaderEntry[] | null = null;
      if (net.connected) res = await net.leaderboard(tab);
      if (!res && !STANDALONE) {
        try {
          const r = await fetch(`/api/leaderboard?board=${tab}`);
          if (r.ok) res = ((await r.json()) as { entries: LeaderEntry[] }).entries;
        } catch {
          /* offline */
        }
      }
      if (!alive) return;
      if (res) setEntries(res);
      else setError(STANDALONE ? 'Global leaderboards need the HUCKLINE game server, which this copy runs without. Your personal bests are on the Personal tab.' : 'The leaderboard server is unreachable. Personal bests are still tracked locally.');
    };
    void load();
    const off = net.on('lb:changed', () => void load());
    return () => {
      alive = false;
      off();
    };
  }, [tab]);

  return (
    <div className="screen">
      <ScreenHead title="Leaderboards" onBack={onBack}>
        <Seg<Tab>
          value={tab}
          options={[
            ['all', 'All-time'],
            ['daily', 'Today'],
            ['trick', 'Best trick'],
            ['personal', 'Personal'],
          ]}
          onChange={setTab}
        />
      </ScreenHead>
      <div className="screen-body">
        <div className="panel card scroll" style={{ flex: 2, minHeight: 0 }}>
          {tab === 'personal' ? (
            <table className="lb">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Run</th>
                  <th>Best trick</th>
                  <th>Time</th>
                  <th style={{ textAlign: 'right' }}>Score</th>
                </tr>
              </thead>
              <tbody>
                {p.topRuns.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Finish a run to set your first score.
                    </td>
                  </tr>
                )}
                {p.topRuns.map((r, i) => (
                  <tr key={r.date}>
                    <td className="rank">{i + 1}</td>
                    <td className="muted">{timeAgo(r.date)}</td>
                    <td>{r.bestTrick || '—'}</td>
                    <td>{fmtTime(r.time)}</td>
                    <td className="score">{fmt(r.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : error ? (
            <div className="muted">{error}</div>
          ) : !entries ? (
            <div className="muted">Loading…</div>
          ) : (
            <table className="lb">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Rider</th>
                  <th>{tab === 'trick' ? 'Trick' : 'Best trick'}</th>
                  <th>When</th>
                  <th style={{ textAlign: 'right' }}>{tab === 'trick' ? 'Points' : 'Score'}</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No scores yet — be the first. Runs are submitted when you finish while connected.
                    </td>
                  </tr>
                )}
                {entries.map((e, i) => (
                  <tr key={e.profileId} className={e.profileId === p.id ? 'me' : ''}>
                    <td className="rank">{i + 1}</td>
                    <td style={{ color: e.color, fontWeight: 700 }}>{e.name}</td>
                    <td>{e.bestTrick || '—'}</td>
                    <td className="muted">{timeAgo(e.date)}</td>
                    <td className="score">{fmt(e.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="panel card col" style={{ flex: 1, alignSelf: 'flex-start' }}>
          <div className="sub">Personal bests</div>
          <Pb l="Best run" v={fmt(p.pbs.bestRun)} />
          <Pb l="Best trick" v={p.pbs.bestTrick ? `${p.pbs.bestTrickName} (${fmt(p.pbs.bestTrick)})` : '—'} />
          <Pb l="Best combo" v={fmt(p.pbs.bestCombo)} />
          <Pb l="Biggest spin" v={p.pbs.maxSpin ? `${p.pbs.maxSpin}°` : '—'} />
          <Pb l="Longest air" v={p.pbs.longestAir ? `${p.pbs.longestAir.toFixed(2)} s` : '—'} />
          <Pb l="Top speed" v={p.pbs.topSpeed ? `${Math.round(p.pbs.topSpeed * 3.6)} km/h` : '—'} />
          <Pb l="Fastest finish" v={p.pbs.fastestFinish ? fmtTime(p.pbs.fastestFinish) : '—'} />
          <Pb l="Runs / tricks" v={`${p.pbs.totalRuns} / ${p.pbs.totalTricks}`} />
          <Pb l="Duels won" v={`${p.pbs.duelsWon} of ${p.pbs.duelsPlayed}`} />
        </div>
      </div>
    </div>
  );
}

function Pb({ l, v }: { l: string; v: string }) {
  return (
    <div className="row" style={{ justifyContent: 'space-between', fontSize: 14, borderBottom: '1px solid var(--line)', paddingBottom: 6 }}>
      <span className="muted">{l}</span>
      <b>{v}</b>
    </div>
  );
}
