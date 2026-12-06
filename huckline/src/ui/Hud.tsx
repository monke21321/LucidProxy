import { useRef, useState } from 'react';
import type { Game } from '../game/Game';
import type { TrickEvent } from '../game/tricks/tricks';
import { WORLD } from '../game/world/terrain';
import { fmt, fmtSpeed, fmtTime, useGameEvent, useTicker, Kbd } from './common';
import type { Settings } from '../state/settings';

interface Pop {
  id: number;
  kind: 'trick' | 'bank' | 'crash' | 'small';
  title: string;
  score?: string;
  quality?: string | null;
  details?: string;
  born: number;
  life: number;
}

let popId = 1;

export interface DuelHud {
  opponent: string;
  oppScore: number;
  oppFinished: boolean;
  endsAt: number; // performance.now() ms
}

export function Hud({ game, settings, duel, myName }: { game: Game; settings: Settings; duel: DuelHud | null; myName: string }) {
  useTicker(30);
  const [pops, setPops] = useState<Pop[]>([]);
  const comboNames = useRef<string[]>([]);
  const zoneRef = useRef({ name: '', since: 0 });
  const h = game.hud;
  const now = performance.now();

  const push = (p: Omit<Pop, 'id' | 'born'>) => {
    setPops((list) => [...list.filter((x) => now - x.born < x.life * 1000).slice(-3), { ...p, id: popId++, born: performance.now() }]);
  };

  useGameEvent<TrickEvent>(game, 'trickEvent', (e) => {
    switch (e.type) {
      case 'trick': {
        const t = e.trick;
        comboNames.current = [...comboNames.current, t.name].slice(-4);
        const small = t.score < 250;
        push({
          kind: small ? 'small' : 'trick',
          title: t.name,
          score: `+${fmt(t.score)}`,
          quality: t.quality,
          details: t.details.slice(0, 3).join(' · '),
          life: small ? 1.6 : 2.4,
        });
        break;
      }
      case 'bank':
        comboNames.current = [];
        if (e.amount > 0) push({ kind: 'bank', title: e.count > 1 ? `Combo banked ×${e.count}` : 'Banked', score: `+${fmt(e.amount)}`, life: 1.8 });
        break;
      case 'crash':
        comboNames.current = [];
        push({ kind: 'crash', title: 'Bail!', score: [e.penalty > 0 ? `−${fmt(e.penalty)}` : '', e.lost > 0 ? `lost ${fmt(e.lost)} combo` : ''].filter(Boolean).join('  ·  '), details: e.reason, life: 2.4 });
        break;
      case 'pop':
        if (e.perfect) push({ kind: 'small', title: 'Perfect pop', life: 1.0 });
        break;
      case 'respawn':
        comboNames.current = [];
        break;
    }
  });

  if (h.zone !== zoneRef.current.name) zoneRef.current = { name: h.zone, since: now };
  const showZone = now - zoneRef.current.since < 2800 && h.runTime > 0.5;

  const g = h.speedGuide;
  let verdict = '';
  let verdictColor = '#fff';
  if (g) {
    if (g.predicted < g.lo) {
      verdict = 'TOO SLOW — TUCK (W)';
      verdictColor = '#ffb347';
    } else if (g.predicted > g.hi) {
      verdict = 'TOO FAST — SCRUB SPEED (S)';
      verdictColor = '#ff7b7b';
    } else {
      verdict = 'SPEED GOOD';
      verdictColor = 'var(--mint)';
    }
  }
  const scaleMax = g ? g.hi * 1.35 : 1;
  const others = game.remotes ? Array.from(game.remotes.players.values()).filter((p) => p.hasState) : [];
  const toProgress = (z: number) => Math.max(0, Math.min(1, (z - WORLD.spawnZ) / (WORLD.finishZ - WORLD.spawnZ)));
  const playing = game.state === 'playing';
  const duelLeft = duel ? Math.max(0, (duel.endsAt - now) / 1000) : 0;

  return (
    <div className="hud">
      <div className="hud-score">
        <div className="l">SCORE</div>
        <div className="v">{fmt(h.score)}</div>
        <div className="hud-meta">
          <span>{fmtTime(h.runTime)}</span>
          {h.switchStance && <span style={{ color: 'var(--cyan)' }}>SWITCH</span>}
        </div>
      </div>

      {h.comboPot > 0 && (
        <div className="hud-combo">
          <div className="pot">
            {fmt(h.comboPot)}
            <span className="mult">×{h.comboMult}</span>
          </div>
          <div className="timer">
            <i style={{ width: `${(h.comboTimer / 3.2) * 100}%` }} />
          </div>
          <div className="names">{comboNames.current.join('  +  ')}</div>
        </div>
      )}

      {showZone && (
        <div className="zone-label" key={zoneRef.current.name}>
          {zoneRef.current.name}
        </div>
      )}

      {h.countdown > 0 && (
        <div className="countdown" key={Math.ceil(h.countdown)}>
          {Math.ceil(h.countdown)}
        </div>
      )}

      <div className="feed">
        {pops.map((p) => {
          const age = (now - p.born) / 1000;
          if (age > p.life) return null;
          return (
            <div key={p.id} className={`trick-pop ${p.kind} ${age > p.life - 0.45 ? 'out' : ''}`}>
              {p.quality && p.quality !== 'crash' && <div className={`q ${p.quality}`}>{p.quality}</div>}
              <div className="nm">{p.title}</div>
              {p.score && <div className="sc">{p.score}</div>}
              {p.details && <div className="dt">{p.details}</div>}
            </div>
          );
        })}
      </div>

      {h.mode === 'air' && h.airTime > 0.25 && (h.liveSpin > 0 || h.liveInversions > 0 || h.liveGrab) && (
        <div className="live-trick">
          {h.liveSpin > 0 && <span>{h.liveSpin}°</span>}
          {h.liveInversions > 0 && <span>{h.liveInversions === 1 ? 'INVERT' : `${h.liveInversions}× INVERT`}</span>}
          {h.liveGrab && <span className="g">{h.liveGrab.toUpperCase()}</span>}
        </div>
      )}

      <div className="hud-speed">
        <div>
          <span className="v">{fmtSpeed(h.speed, settings.speedUnits)}</span>
          <span className="u">{settings.speedUnits === 'mph' ? 'MPH' : 'KM/H'}</span>
        </div>
        {g && (
          <div className="guide">
            <div className="t">
              <span>{g.name.toUpperCase()}</span>
              <span>{Math.round(g.dist)} m</span>
            </div>
            <div className="track">
              <div className="zone" style={{ left: `${(g.lo / scaleMax) * 100}%`, width: `${((g.hi - g.lo) / scaleMax) * 100}%` }} />
              <div className="mark" style={{ left: `${Math.min(1, g.predicted / scaleMax) * 100}%` }} />
            </div>
            <div className="verdict" style={{ color: verdictColor }}>
              {verdict}
            </div>
          </div>
        )}
      </div>

      {h.charge > 0.02 && h.mode !== 'rail' && (
        <div className="meter">
          <div className="lbl">{h.charge > 0.98 ? 'FULL POP' : 'CHARGING'}</div>
          <div className="track">
            <div className="fill" style={{ width: `${h.charge * 100}%` }} />
          </div>
        </div>
      )}
      {h.onRail && (
        <div className="meter">
          <div className="lbl">
            BALANCE <Kbd>A</Kbd> <Kbd>D</Kbd>
          </div>
          <div className="track">
            <div className="safe" />
            <div className="needle" style={{ left: `${50 + Math.max(-1, Math.min(1, h.railBalance)) * 50}%`, background: Math.abs(h.railBalance) > 0.7 ? 'var(--coral)' : '#fff' }} />
          </div>
        </div>
      )}
      {h.butter && !h.onRail && h.mode === 'ground' && <div className="meter"><div className="lbl" style={{ color: 'var(--gold)' }}>BUTTER</div></div>}

      <div className="progress">
        <i style={{ height: `${h.progress * 100}%` }} />
        {others.map((p) => (
          <div key={p.info.sid} className="other" style={{ top: `${toProgress(p.pos.z) * 100}%`, background: p.info.tagColor }} title={p.info.name} />
        ))}
        <div className="me" style={{ top: `${h.progress * 100}%` }} />
      </div>

      {game.net?.room && (
        <div className="session-board panel">
          <div className="sub" style={{ marginBottom: 6 }}>
            {game.net.room.name}
          </div>
          {[{ name: myName, score: h.score + h.comboPot, color: '#fff', me: true }, ...others.map((p) => ({ name: p.info.name, score: p.score, color: p.info.tagColor, me: false }))]
            .sort((a, b) => b.score - a.score)
            .slice(0, 8)
            .map((r, i) => (
              <div className="r" key={i} style={{ fontWeight: r.me ? 800 : 500 }}>
                <span style={{ color: r.color, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                <span>{fmt(r.score)}</span>
              </div>
            ))}
        </div>
      )}

      {duel && (
        <div className="duel-bar panel">
          <span>{fmt(h.score)}</span>
          <span className="vs">VS</span>
          <span>
            {duel.opponent} {fmt(duel.oppScore)}
            {duel.oppFinished ? ' ✓' : ''}
          </span>
          <span className="muted">{fmtTime(duelLeft)}</span>
        </div>
      )}

      {settings.showControlsHint && playing && h.runTime < 25 && (
        <div className="hint-box panel">
          <b>W</b> tuck · <b>S</b> brake · <b>A/D</b> carve
          <br />
          Hold <b>Space</b> to crouch, release to pop
          <br />
          While crouched, wind up: <b>A/D</b> spin · <b>W/S</b> flip · <b>←/→</b> cork
          <br />
          Air: same keys nudge it · grab or hold into it to spin faster, against it to slow
          <br />
          Grabs: <b>Shift</b> tail · <b>Q</b> japan · <b>E</b> mute
          <br />
          Rails: <b>A/D</b> balance · <b>←/→</b> switch-up · Ground: <b>↑/↓</b> butter
          <br />
          <b>R</b> restart · <b>Esc</b> pause
        </div>
      )}

      {settings.showFps && <div className="fps">{h.fps} FPS</div>}
    </div>
  );
}
