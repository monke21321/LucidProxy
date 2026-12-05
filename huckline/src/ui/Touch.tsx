import { useRef, useState } from 'react';
import type { Game } from '../game/Game';

/** On-screen controls for phones and tablets. Writes into the shared Input touch state. */
export function TouchControls({ game }: { game: Game }) {
  const t = game.input.touch;
  const stick = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState<Record<string, boolean>>({});
  const pid = useRef<number | null>(null);

  const moveStick = (cx: number, cy: number) => {
    const el = stick.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let dx = (cx - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (cy - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    t.stickX = Math.abs(dx) < 0.12 ? 0 : dx;
    t.stickY = Math.abs(dy) < 0.12 ? 0 : -dy;
    setKnob({ x: dx * 45, y: dy * 45 });
  };
  const release = () => {
    pid.current = null;
    t.stickX = 0;
    t.stickY = 0;
    setKnob({ x: 0, y: 0 });
  };

  const btn = (key: 'jump' | 'grab' | 'grab2' | 'rollL' | 'rollR' | 'pressF' | 'pressB', label: string, style: React.CSSProperties, cls = '') => {
    const set = (v: boolean) => {
      if (key === 'pressF') t.press = v ? 1 : 0;
      else if (key === 'pressB') t.press = v ? -1 : 0;
      else t[key] = v;
      setHeld((h) => ({ ...h, [key]: v }));
    };
    return (
      <div
        className={`tb ${cls} ${held[key] ? 'on' : ''}`}
        style={style}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          set(true);
        }}
        onPointerUp={() => set(false)}
        onPointerCancel={() => set(false)}
      >
        {label}
      </div>
    );
  };

  return (
    <div className="touch">
      <div
        className="stick"
        ref={stick}
        onPointerDown={(e) => {
          pid.current = e.pointerId;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          moveStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => pid.current === e.pointerId && moveStick(e.clientX, e.clientY)}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      {btn('jump', 'JUMP', {}, 'jump')}
      {btn('grab', 'GRAB', { right: 'calc(5vw + 108px)', bottom: 'calc(7vh - 6px)' })}
      {btn('grab2', 'MUTE', { right: 'calc(5vw + 6px)', bottom: 'calc(7vh + 108px)' })}
      {btn('rollL', '⟲', { right: 'calc(5vw + 196px)', bottom: 'calc(7vh + 4px)', width: 58, height: 58, fontSize: 20 })}
      {btn('rollR', '⟳', { right: 'calc(5vw + 104px)', bottom: 'calc(7vh + 92px)', width: 58, height: 58, fontSize: 20 })}
      {btn('pressF', 'NOSE', { left: 'calc(4vw + 166px)', bottom: 'calc(6vh + 78px)', width: 58, height: 58, fontSize: 11 })}
      {btn('pressB', 'TAIL', { left: 'calc(4vw + 166px)', bottom: '6vh', width: 58, height: 58, fontSize: 11 })}
      <div className="tb pause" onPointerDown={() => game.pause()}>
        ❚❚
      </div>
    </div>
  );
}
