import { useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { ITEMS, SLOT_LABELS, isUnlocked, resolveLoadout, type Item, type Slot } from '../state/catalog';
import { profile as store } from '../state/profile';
import { levelFromXp } from '../state/progression';
import type { SkiStats } from '../game/physics/skier';
import { ScreenHead, useProfile } from './common';

const SLOTS: Slot[] = ['skis', 'topsheet', 'jacket', 'pants', 'helmet', 'goggles', 'gloves'];
const STAT_LABELS: [keyof SkiStats, string][] = [
  ['speed', 'Speed'],
  ['pop', 'Pop'],
  ['spin', 'Spin'],
  ['flip', 'Flip'],
  ['rail', 'Rails'],
  ['landing', 'Landing'],
];

function swatch(it: Item, skiBase: string, skiAccent: string): React.CSSProperties {
  if (it.slot === 'skis') return { background: `linear-gradient(100deg, ${it.color} 0 62%, ${it.accent} 62% 72%, ${it.color} 72%)` };
  if (it.slot === 'topsheet') {
    const b = skiBase;
    const a = skiAccent;
    switch (it.pattern) {
      case 'stripes':
        return { background: `repeating-linear-gradient(90deg, ${b} 0 14px, ${a} 14px 20px)` };
      case 'split':
        return { background: `linear-gradient(90deg, ${b} 50%, ${a} 50%)` };
      case 'dots':
        return { background: `radial-gradient(circle, ${a} 4px, transparent 5px) 0 0 / 16px 16px, ${b}` };
      case 'chevron':
        return { background: `repeating-linear-gradient(135deg, ${b} 0 8px, ${a} 8px 12px)` };
      case 'flame':
        return { background: `linear-gradient(0deg, #ff3d00, #ffb000 45%, ${b} 75%)` };
      default:
        return { background: b };
    }
  }
  if (it.slot === 'jacket') return { background: `linear-gradient(180deg, ${it.color} 0 55%, ${it.accent} 55% 68%, ${it.color} 68%)` };
  return { background: it.color };
}

export function Locker({ game, onBack }: { game: Game; onBack: () => void }) {
  const p = useProfile();
  const [slot, setSlot] = useState<Slot>('skis');
  const [hover, setHover] = useState<Item | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const level = levelFromXp(p.xp).level;
  const current = resolveLoadout(p.loadout);
  const items = ITEMS.filter((i) => i.slot === slot);
  const focusItem = hover ?? items.find((i) => i.id === p.loadout[slot]) ?? items[0];

  const preview = (it: Item | null) => {
    setHover(it);
    const l = it ? { ...p.loadout, [it.slot]: it.id } : p.loadout;
    game.model.setOutfit(resolveLoadout(l).outfit);
  };

  const pick = (it: Item) => {
    if (!isUnlocked(it, level, p.unlocked)) return;
    store.equip(it.id);
  };

  const skiStats = focusItem.slot === 'skis' ? focusItem.stats! : current.stats;
  return (
    <div
      className="screen clear"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        game.rig.orbitAngle -= (e.clientX - drag.current.x) * 0.008;
        game.rig.orbitPitch = Math.max(-0.1, Math.min(1.1, game.rig.orbitPitch + (e.clientY - drag.current.y) * 0.004));
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
      onWheel={(e) => (game.rig.orbitRadius = Math.max(2.2, Math.min(7, game.rig.orbitRadius + e.deltaY * 0.003)))}
    >
      <ScreenHead title="Locker" onBack={onBack}>
        <span className="tag">Level {level}</span>
      </ScreenHead>
      <div className="screen-body" style={{ pointerEvents: 'none' }}>
        <div className="locker" style={{ pointerEvents: 'auto' }}>
          <div className="slot-tabs">
            {SLOTS.map((s) => (
              <button key={s} className={s === slot ? 'on' : ''} onClick={() => setSlot(s)}>
                {SLOT_LABELS[s]}
              </button>
            ))}
          </div>
          <div className="panel col" style={{ padding: 14, minHeight: 0 }}>
            <div className="items scroll" style={{ maxHeight: '46vh' }}>
              {items.map((it) => {
                const unlocked = isUnlocked(it, level, p.unlocked);
                const on = p.loadout[slot] === it.id;
                return (
                  <button
                    key={it.id}
                    className={`item ${on ? 'on' : ''} ${unlocked ? '' : 'locked'}`}
                    onClick={() => pick(it)}
                    onMouseEnter={() => preview(it)}
                    onMouseLeave={() => preview(null)}
                  >
                    <div className="swatch" style={swatch(it, current.outfit.skiBase, current.outfit.skiAccent)} />
                    <div className="nm">{it.name}</div>
                    {!unlocked && <span className="lk">{it.exclusive === 'season' ? 'SEASON' : it.exclusive === 'challenge' ? 'DAILY ×3' : `LV ${it.level}`}</span>}
                  </button>
                );
              })}
            </div>
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>{focusItem.name}</b>
                <span className="muted" style={{ fontSize: 12 }}>
                  {isUnlocked(focusItem, level, p.unlocked)
                    ? p.loadout[slot] === focusItem.id
                      ? 'Equipped'
                      : 'Click to equip'
                    : focusItem.exclusive === 'season'
                      ? 'Unlock in the Season Pass'
                      : focusItem.exclusive === 'challenge'
                        ? 'Complete all 3 daily challenges in a day'
                        : `Unlocks at level ${focusItem.level}`}
                </span>
              </div>
              {focusItem.blurb && <div className="muted" style={{ fontSize: 13, margin: '6px 0 4px' }}>{focusItem.blurb}</div>}
              {(slot === 'skis' || focusItem.slot === 'skis') && (
                <div className="col" style={{ gap: 6, marginTop: 8 }}>
                  {STAT_LABELS.map(([k, l]) => {
                    const v = skiStats[k];
                    const base = current.stats[k];
                    const diff = Math.round((v - 1) * 100);
                    return (
                      <div className="stat-row" key={k}>
                        <span className="muted">{l}</span>
                        <div className="bar">
                          <i style={{ width: `${Math.max(5, Math.min(100, 50 + (v - 1) * 220))}%`, background: v > base + 0.001 ? 'var(--mint)' : v < base - 0.001 ? '#ff8f8f' : undefined }} />
                        </div>
                        <span className={diff > 0 ? 'up' : diff < 0 ? 'down' : 'muted'}>{diff > 0 ? `+${diff}%` : diff < 0 ? `${diff}%` : '—'}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="orbit-hint">Drag to rotate · scroll to zoom</div>
    </div>
  );
}
