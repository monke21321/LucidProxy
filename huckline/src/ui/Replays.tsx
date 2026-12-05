import { useEffect, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import type { CamMode } from '../game/render/camera';
import { deleteReplay, listReplays, loadReplay, renameReplay, setFavorite, type ReplayMeta } from '../state/replayStore';
import { ScreenHead, Seg, fmt, fmtTime, timeAgo, useTicker } from './common';

export function ReplayList({ game, onBack, onPlay }: { game: Game; onBack: () => void; onPlay: () => void }) {
  const [list, setList] = useState<ReplayMeta[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'fav'>('all');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const refresh = () =>
    listReplays()
      .then(setList)
      .catch(() => setError('Replays are unavailable in this browser (IndexedDB blocked).'));
  useEffect(() => void refresh(), []);

  const play = async (id: string) => {
    const r = await loadReplay(id);
    if (r) {
      game.playReplay(r);
      onPlay();
    }
  };

  const shown = (list ?? []).filter((r) => filter === 'all' || r.favorite);
  return (
    <div className="screen">
      <ScreenHead title="Replays" onBack={onBack}>
        <Seg
          value={filter}
          options={[
            ['all', 'Recent'],
            ['fav', '★ Favorites'],
          ]}
          onChange={setFilter}
        />
      </ScreenHead>
      <div className="screen-body col scroll">
        {error && <div className="muted">{error}</div>}
        {list && shown.length === 0 && (
          <div className="panel card muted">
            {filter === 'fav' ? 'Star a replay to keep it forever.' : 'Every run you finish is recorded here. The 12 most recent are kept, plus all favorites.'}
          </div>
        )}
        {shown.map((r) => (
          <div key={r.id} className="panel card row" style={{ gap: 14 }}>
            <button className="btn cyan" onClick={() => void play(r.id)} style={{ width: 48, height: 48, padding: 0, fontSize: 18 }} title="Watch">
              ▶
            </button>
            <div className="grow" style={{ minWidth: 0 }}>
              {editing === r.id ? (
                <input
                  className="text"
                  autoFocus
                  defaultValue={r.name}
                  maxLength={60}
                  style={{ width: '100%' }}
                  onBlur={(e) => void renameReplay(r.id, e.target.value || r.name).then(() => (setEditing(null), refresh()))}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
              ) : (
                <div style={{ fontWeight: 800, cursor: 'text' }} onClick={() => setEditing(r.id)} title="Click to rename">
                  {r.name}
                </div>
              )}
              <div className="muted" style={{ fontSize: 13 }}>
                {fmt(r.score)} pts · {fmtTime(r.duration)} · {r.events} tricks{r.bestTrick ? ` · best: ${r.bestTrick}` : ''} · {timeAgo(r.date)}
              </div>
            </div>
            <button className="btn small" onClick={() => void setFavorite(r.id, !r.favorite).then(refresh)} title="Favorite" style={{ color: r.favorite ? 'var(--gold)' : undefined, fontSize: 18 }}>
              {r.favorite ? '★' : '☆'}
            </button>
            <button className="btn small danger" onClick={() => void deleteReplay(r.id).then(refresh)} title="Delete">
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

const CAMS: [CamMode, string][] = [
  ['follow', 'Chase'],
  ['far', 'Wide'],
  ['trackside', 'Trackside'],
  ['orbit', 'Orbit'],
  ['side', 'Side'],
  ['drone', 'Drone'],
];

export function ReplayViewer({ game, onExit, onFavorite }: { game: Game; onExit: () => void; onFavorite: (id: string, fav: boolean) => void }) {
  useTicker(30);
  const r = game.currentReplay;
  const scrubRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [fav, setFav] = useState(r?.favorite ?? false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space') game.replayPlaying = !game.replayPlaying;
      if (e.code === 'ArrowLeft') game.seekReplay(game.replayTime - 3);
      if (e.code === 'ArrowRight') game.seekReplay(game.replayTime + 3);
      if (e.code === 'KeyC') {
        const i = CAMS.findIndex(([m]) => m === game.replayCam);
        game.setReplayCamera(CAMS[(i + 1) % CAMS.length][0]);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [game]);

  if (!r) return null;
  const seekFrom = (clientX: number) => {
    const el = scrubRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    game.seekReplay(((clientX - rect.left) / rect.width) * r.duration);
  };
  const frac = r.duration > 0 ? game.replayTime / r.duration : 0;
  const recent = r.events.filter((e) => e.t <= game.replayTime && game.replayTime - e.t < 2.2).slice(-2);

  return (
    <>
      <div className="replay-top">
        <div className="panel card" style={{ padding: '10px 14px' }}>
          <div className="sub">Replay</div>
          <div style={{ fontWeight: 800 }}>{r.name}</div>
          <div className="muted" style={{ fontSize: 12 }}>
            {r.rider} · {fmt(r.score)} pts
          </div>
        </div>
        <div className="row">
          <button
            className="btn panel"
            style={{ color: fav ? 'var(--gold)' : undefined }}
            onClick={() => {
              setFav(!fav);
              onFavorite(r.id, !fav);
            }}
          >
            {fav ? '★ Saved' : '☆ Save to favorites'}
          </button>
          <button className="btn panel" onClick={onExit}>
            Exit replay
          </button>
        </div>
      </div>
      <div className="replay-label feed" style={{ top: '26%' }}>
        {recent.map((e) => (
          <div key={e.t} className={`trick-pop ${e.kind === 'crash' ? 'crash' : e.kind === 'bank' ? 'bank' : ''}`}>
            <div className="nm">{e.kind === 'crash' ? 'Bail!' : e.text}</div>
            <div className="sc">{e.score >= 0 ? `+${fmt(e.score)}` : fmt(e.score)}</div>
          </div>
        ))}
      </div>
      <div className="replay-bar panel">
        <div
          className="scrub"
          ref={scrubRef}
          onPointerDown={(e) => {
            dragging.current = true;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            seekFrom(e.clientX);
          }}
          onPointerMove={(e) => dragging.current && seekFrom(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
        >
          <div className="rail" />
          <div className="done" style={{ width: `${frac * 100}%` }} />
          {r.events.map((e, i) => (
            <div
              key={i}
              className="ev"
              title={e.text}
              style={{ left: `${(e.t / r.duration) * 100}%`, background: e.kind === 'crash' ? 'var(--coral)' : e.kind === 'bank' ? 'var(--gold)' : 'var(--mint)' }}
            />
          ))}
          <div className="head" style={{ left: `${frac * 100}%` }} />
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn small" onClick={() => game.seekReplay(game.replayTime - 5)}>
            « 5s
          </button>
          <button
            className="btn small cyan"
            style={{ width: 70 }}
            onClick={() => {
              if (game.replayTime >= r.duration - 0.05) game.seekReplay(0);
              game.replayPlaying = !game.replayPlaying;
            }}
          >
            {game.replayPlaying ? '❚❚ Pause' : '▶ Play'}
          </button>
          <button className="btn small" onClick={() => game.seekReplay(game.replayTime + 5)}>
            5s »
          </button>
          <span className="muted" style={{ fontSize: 13, width: 110 }}>
            {fmtTime(game.replayTime)} / {fmtTime(r.duration)}
          </span>
          <Seg
            value={String(game.replaySpeed)}
            options={[
              ['0.25', '¼×'],
              ['0.5', '½×'],
              ['1', '1×'],
              ['2', '2×'],
            ]}
            onChange={(v) => (game.replaySpeed = Number(v))}
          />
          <div className="grow" />
          <Seg value={game.replayCam} options={CAMS} onChange={(m) => game.setReplayCamera(m)} />
        </div>
      </div>
    </>
  );
}
