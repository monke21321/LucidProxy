import type { RunSummary } from '../game/Game';
import type { RunReward } from '../state/profile';
import { levelFromXp } from '../state/progression';
import { Bar, Kbd, fmt, fmtTime, useProfile } from './common';
import { ControlsTable } from './Settings';

export interface DuelOutcome {
  won: boolean | null;
  myScore: number;
  oppScore: number;
  opponent: string;
  reason: string;
}

interface Props {
  summary: RunSummary;
  reward: RunReward | null;
  ranks: { daily: number; all: number; trick: number } | null;
  duel: DuelOutcome | null;
  waitingDuel: boolean;
  onLift: () => void;
  onAgain: () => void;
  onReplay: () => void;
  onMenu: () => void;
}

export function Summary({ summary: s, reward, ranks, duel, waitingDuel, onLift, onAgain, onReplay, onMenu }: Props) {
  const p = useProfile();
  const lv = levelFromXp(p.xp);
  const top = [...s.tricks].sort((a, b) => b.score - a.score).slice(0, 8);
  return (
    <div className="modal-wrap">
      <div className="modal wide panel" style={{ overflow: 'hidden' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="sub">Run complete · {fmtTime(s.time)}</div>
            <div className="big-score">{fmt(s.score)}</div>
            {reward?.newPbs.includes('Best run score') && <div className="tag" style={{ color: 'var(--gold)', marginTop: 6 }}>★ New personal best</div>}
          </div>
          <div className="col" style={{ alignItems: 'flex-end', gap: 6 }}>
            {ranks && (
              <div className="row" style={{ gap: 6 }}>
                {ranks.daily > 0 && <span className="tag">#{ranks.daily} today</span>}
                {ranks.all > 0 && <span className="tag">#{ranks.all} all-time</span>}
                {ranks.trick > 0 && <span className="tag">#{ranks.trick} best trick</span>}
              </div>
            )}
            {duel && (
              <div className="tag" style={{ fontSize: 15, padding: '6px 12px', color: duel.won ? 'var(--mint)' : duel.won === null ? 'var(--gold)' : 'var(--coral)' }}>
                {duel.won ? 'Duel won' : duel.won === null ? 'Duel draw' : 'Duel lost'} — {fmt(duel.myScore)} vs {duel.opponent} {fmt(duel.oppScore)}
              </div>
            )}
            {waitingDuel && <div className="tag" style={{ animation: 'pulse 1.2s infinite' }}>Waiting for your opponent to finish…</div>}
          </div>
        </div>

        <div className="summary scroll" style={{ marginTop: 8 }}>
          <div className="col">
            <div className="stat-grid">
              <Stat l="Tricks" v={String(s.stats.tricks)} />
              <Stat l="Best trick" v={s.stats.bestTrickName || '—'} />
              <Stat l="Best combo" v={fmt(s.bestCombo)} />
              <Stat l="Top speed" v={`${Math.round(s.topSpeed * 3.6)} km/h`} />
              <Stat l="Longest air" v={`${s.stats.longestAir.toFixed(2)} s`} />
              <Stat l="Perfect landings" v={String(s.stats.perfectLandings)} />
              <Stat l="Rail distance" v={`${Math.round(s.stats.railDistance)} m`} />
              <Stat l="Unique tricks" v={String(s.stats.uniqueTricks)} />
              <Stat l="Bails" v={String(s.crashes)} />
            </div>
            <div className="sub" style={{ marginTop: 6 }}>Top tricks</div>
            <div className="trick-list">
              {top.length === 0 && <div className="muted">No tricks landed this run — hit the jumps in the park!</div>}
              {top.map((t, i) => (
                <div className="t" key={i}>
                  <span>
                    {t.name}
                    {t.quality === 'perfect' && <span style={{ color: 'var(--mint)', fontSize: 11, marginLeft: 6 }}>PERFECT</span>}
                  </span>
                  <b>{fmt(t.score)}</b>
                </div>
              ))}
            </div>
          </div>
          <div className="col">
            {reward && (
              <>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="sub">Experience</span>
                  <b style={{ color: 'var(--gold)' }}>+{fmt(reward.xp)} XP</b>
                </div>
                <div>
                  {reward.xpParts.map(([k, v]) => (
                    <div className="xp-line" key={k}>
                      <span className="muted">{k}</span>
                      <span>+{fmt(v)}</span>
                    </div>
                  ))}
                </div>
                <div className="row">
                  <div className="level-badge" style={{ width: 40, height: 40, fontSize: 16 }}>
                    {lv.level}
                  </div>
                  <div className="grow">
                    <Bar frac={lv.frac} />
                    <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                      {reward.levelAfter > reward.levelBefore ? `Level up! ${reward.levelBefore} → ${reward.levelAfter}` : `${fmt(lv.into)} / ${fmt(lv.need)} XP`}
                    </div>
                  </div>
                </div>
                {reward.seasonTierAfter > reward.seasonTierBefore && <div className="unlock">★ Season tier {reward.seasonTierAfter} reached — claim rewards in the Season Pass</div>}
                {reward.challengesDone.map((c) => (
                  <div className="unlock" key={c.key} style={{ background: 'linear-gradient(90deg, rgba(255,204,51,0.25), rgba(255,255,255,0.03))' }}>
                    ✓ Challenge complete: {c.text}
                  </div>
                ))}
                {reward.newUnlocks.map((it) => (
                  <div className="unlock" key={it.id}>
                    🔓 Unlocked: {it.name} <span className="muted" style={{ fontWeight: 600 }}>({it.slot})</span>
                  </div>
                ))}
                {reward.newPbs.filter((x) => x !== 'Best run score').length > 0 && (
                  <div className="muted" style={{ fontSize: 13 }}>New personal bests: {reward.newPbs.filter((x) => x !== 'Best run score').join(', ')}</div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={onLift} data-testid="lift">
            Ride the lift <Kbd>F</Kbd>
          </button>
          <button className="btn" onClick={onAgain}>
            Drop in again <Kbd>R</Kbd>
          </button>
          {s.replay && (
            <button className="btn" onClick={onReplay}>
              ▶ Watch replay
            </button>
          )}
          <div className="grow" />
          <button className="btn ghost" onClick={onMenu}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ l, v }: { l: string; v: string }) {
  return (
    <div className="stat">
      <div className="v">{v}</div>
      <div className="l">{l}</div>
    </div>
  );
}

export function PauseMenu({ onResume, onRestart, onSettings, onMenu, multi }: { onResume: () => void; onRestart: () => void; onSettings: () => void; onMenu: () => void; multi: boolean }) {
  return (
    <div className="modal-wrap">
      <div className="modal panel">
        <div className="section-title" style={{ marginBottom: 6 }}>
          Paused
        </div>
        {multi && <div className="muted" style={{ fontSize: 13 }}>The session keeps going while you're paused.</div>}
        <button className="btn primary" onClick={onResume} autoFocus>
          Resume
        </button>
        <button className="btn" onClick={onRestart}>
          Restart run <span className="kbd">R</span>
        </button>
        <button className="btn" onClick={onSettings}>
          Settings
        </button>
        <details>
          <summary className="btn ghost" style={{ listStyle: 'none', width: '100%' }}>
            Controls
          </summary>
          <div className="scroll" style={{ maxHeight: 300, marginTop: 8 }}>
            <ControlsTable />
          </div>
        </details>
        <button className="btn ghost" onClick={onMenu}>
          Quit to menu
        </button>
      </div>
    </div>
  );
}
