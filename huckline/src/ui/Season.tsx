import { useState } from 'react';
import { profile as store } from '../state/profile';
import { SEASON, SEASON_REWARDS, seasonInfo, seasonTier, dailyChallenges, levelFromXp, xpForLevel } from '../state/progression';
import { ITEM_BY_ID } from '../state/catalog';
import { Bar, ScreenHead, fmt, useProfile } from './common';

export function SeasonScreen({ onBack, toast }: { onBack: () => void; toast: (s: string) => void }) {
  const p = useProfile();
  const info = seasonInfo();
  const t = seasonTier(p.season.xp);
  return (
    <div className="screen">
      <ScreenHead title={`Season ${info.number}`} onBack={onBack}>
        <span className="tag">{info.daysLeft} days left</span>
      </ScreenHead>
      <div className="screen-body col">
        <div className="panel card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <div className="sub">{SEASON.name.replace('Season 1', `Season ${info.number}`)}</div>
              <div className="h-display" style={{ fontSize: 40 }}>
                Tier {t.tier} <span className="muted" style={{ fontSize: 18 }}>/ {SEASON.tiers}</span>
              </div>
            </div>
            <div style={{ width: 340 }}>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>
                {t.tier >= SEASON.tiers ? 'Season pass complete!' : `${fmt(p.season.xp % SEASON.tierXp)} / ${fmt(SEASON.tierXp)} XP to tier ${t.tier + 1}`}
              </div>
              <Bar frac={t.frac} kind="coral" />
            </div>
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>
            Every XP you earn — runs, tricks, challenges and duels — also fills the season pass. Item rewards are exclusive to the season.
          </div>
        </div>
        <div className="season-track">
          {SEASON_REWARDS.map((r) => {
            const reached = r.tier <= t.tier;
            const claimed = p.season.claimed.includes(r.tier);
            const item = r.itemId ? ITEM_BY_ID.get(r.itemId) : undefined;
            return (
              <div key={r.tier} className={`tier ${reached ? 'reached' : ''} ${r.kind === 'item' ? 'item' : ''}`}>
                <div className="num">{r.tier}</div>
                {item ? (
                  <div style={{ width: 54, height: 54, borderRadius: 12, background: item.color ?? 'linear-gradient(0deg,#ff3d00,#ffb000)', border: '2px solid rgba(255,255,255,0.3)' }} />
                ) : (
                  <div style={{ width: 54, height: 54, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'rgba(255,204,51,0.15)', color: 'var(--gold)', fontWeight: 900 }}>XP</div>
                )}
                <div className="rw">{r.label}</div>
                {claimed ? (
                  <span className="tag" style={{ color: 'var(--mint)' }}>Claimed</span>
                ) : reached ? (
                  <button
                    className="btn small primary"
                    onClick={() => {
                      const got = store.claimTier(r.tier);
                      if (got) toast(`Season reward: ${got}`);
                    }}
                  >
                    Claim
                  </button>
                ) : (
                  <span className="tag muted">Locked</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ChallengesScreen({ onBack }: { onBack: () => void }) {
  const p = useProfile();
  const list = dailyChallenges(p.daily.day);
  const [now] = useState(() => new Date());
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const hrs = Math.max(0, (midnight.getTime() - now.getTime()) / 3600000);
  const lv = levelFromXp(p.xp);
  return (
    <div className="screen">
      <ScreenHead title="Daily Challenges" onBack={onBack}>
        <span className="tag">New challenges in {Math.floor(hrs)}h {Math.round((hrs % 1) * 60)}m</span>
      </ScreenHead>
      <div className="screen-body col">
        {list.map((c) => {
          const done = p.daily.completed.includes(c.key);
          const v = p.daily.progress[c.key] ?? 0;
          const shown = c.unit === 's' ? v.toFixed(1) : c.unit === 'm' || c.unit === 'km/h' ? Math.round(v) : fmt(v);
          return (
            <div key={c.key} className="panel card" style={{ borderColor: done ? 'rgba(89,227,181,0.6)' : undefined }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {done ? '✓ ' : ''}
                  {c.text}
                </div>
                <span className="tag" style={{ color: 'var(--gold)' }}>+{c.xp} XP</span>
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <div className="grow">
                  <Bar frac={Math.min(1, v / c.target)} kind={done ? '' : 'gold'} />
                </div>
                <span className="muted" style={{ fontSize: 13, width: 140, textAlign: 'right' }}>
                  {done ? 'Complete' : `${shown}${c.unit && c.unit !== 'km/h' ? c.unit : ''} / ${c.target.toLocaleString()}${c.unit ?? ''}`}
                  {c.mode === 'best' && !done ? ' (one run)' : ''}
                </span>
              </div>
            </div>
          );
        })}
        <div className="panel card muted" style={{ fontSize: 13 }}>
          Complete all three in one day to unlock the <b style={{ color: 'var(--gold)' }}>Podium Gold</b> jacket. Challenges are the same for every rider and reset at midnight.
          <br />
          Level {lv.level} — {fmt(p.xp)} XP total · next level at {fmt(xpForLevel(lv.level + 1))} XP.
        </div>
      </div>
    </div>
  );
}
