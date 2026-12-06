import { useState } from 'react';
import type { Settings as S } from '../state/settings';
import { profile as store } from '../state/profile';
import { Kbd, ScreenHead, Seg, Switch, useProfile } from './common';

export function SettingsScreen({ onBack, onChange }: { onBack: () => void; onChange: (s: S) => void }) {
  const p = useProfile();
  const s = p.settings;
  const [confirmReset, setConfirmReset] = useState(false);
  const set = <K extends keyof S>(k: K, v: S[K]) => {
    const next = { ...s, [k]: v };
    store.setSettings(next);
    onChange(next);
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className="screen">
      <ScreenHead title="Settings" onBack={onBack} />
      <div className="screen-body scroll">
        <div className="settings-grid">
          <div className="panel card">
            <div className="sub" style={{ marginBottom: 6 }}>Graphics</div>
            <Row label="Quality">
              <Seg value={s.quality} options={[['low', 'Low'], ['medium', 'Med'], ['high', 'High']]} onChange={(v) => set('quality', v)} />
            </Row>
            <Row label={`Field of view (${s.fov}°)`}>
              <input className="slider" type="range" min={50} max={90} value={s.fov} onChange={(e) => set('fov', Number(e.target.value))} />
            </Row>
            <Row label={`Camera distance (${pct(s.cameraDistance)})`}>
              <input className="slider" type="range" min={0.7} max={1.5} step={0.05} value={s.cameraDistance} onChange={(e) => set('cameraDistance', Number(e.target.value))} />
            </Row>
            <Row label="Camera shake">
              <Switch on={s.cameraShake} onChange={(v) => set('cameraShake', v)} />
            </Row>
            <Row label="Snowfall">
              <Switch on={s.snowfall} onChange={(v) => set('snowfall', v)} />
            </Row>
            <Row label="Show FPS">
              <Switch on={s.showFps} onChange={(v) => set('showFps', v)} />
            </Row>
          </div>

          <div className="panel card">
            <div className="sub" style={{ marginBottom: 6 }}>Audio</div>
            <Row label={`Master (${pct(s.masterVolume)})`}>
              <input className="slider" type="range" min={0} max={1} step={0.05} value={s.masterVolume} onChange={(e) => set('masterVolume', Number(e.target.value))} />
            </Row>
            <Row label={`Effects (${pct(s.sfxVolume)})`}>
              <input className="slider" type="range" min={0} max={1} step={0.05} value={s.sfxVolume} onChange={(e) => set('sfxVolume', Number(e.target.value))} />
            </Row>
            <Row label={`Music (${pct(s.musicVolume)})`}>
              <input className="slider" type="range" min={0} max={1} step={0.05} value={s.musicVolume} onChange={(e) => set('musicVolume', Number(e.target.value))} />
            </Row>
            <div className="sub" style={{ margin: '16px 0 6px' }}>Gameplay</div>
            <Row label="Speed units">
              <Seg value={s.speedUnits} options={[['kmh', 'km/h'], ['mph', 'mph']]} onChange={(v) => set('speedUnits', v)} />
            </Row>
            <Row label="Jump speed guide">
              <Switch on={s.showSpeedGuide} onChange={(v) => set('showSpeedGuide', v)} />
            </Row>
            <Row label="Controls hint at run start">
              <Switch on={s.showControlsHint} onChange={(v) => set('showControlsHint', v)} />
            </Row>
            <Row label="Touch controls">
              <Seg value={s.touchControls} options={[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]} onChange={(v) => set('touchControls', v)} />
            </Row>
          </div>

          <div className="panel card">
            <div className="sub" style={{ marginBottom: 6 }}>Controls</div>
            <ControlsTable />
          </div>

          <div className="panel card">
            <div className="sub" style={{ marginBottom: 6 }}>Profile data</div>
            <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
              Your rider, progress and replays are saved in this browser. Resetting wipes level, unlocks and personal bests.
            </div>
            {confirmReset ? (
              <div className="row">
                <button className="btn danger" onClick={() => (store.reset(), setConfirmReset(false), onChange(store.get().settings))}>
                  Yes, reset everything
                </button>
                <button className="btn" onClick={() => setConfirmReset(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button className="btn danger" onClick={() => setConfirmReset(true)}>
                Reset profile
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <span>{label}</span>
      <div className="ctl">{children}</div>
    </div>
  );
}

export function ControlsTable() {
  const rows: [string, React.ReactNode, string][] = [
    ['Steer / carve', <><Kbd>A</Kbd> <Kbd>D</Kbd></>, 'Left stick'],
    ['Tuck / brake', <><Kbd>W</Kbd> <Kbd>S</Kbd></>, 'Left stick ↑ ↓'],
    ['Crouch & pop (hold, release)', <Kbd>Space</Kbd>, 'A / ✕'],
    ['Wind up spin / flip / cork (while crouched) — this sets the rotation', <><Kbd>A</Kbd> <Kbd>D</Kbd> <Kbd>W</Kbd> <Kbd>S</Kbd> <Kbd>←</Kbd> <Kbd>→</Kbd></>, 'Both sticks'],
    ['Spin (air, a weak nudge)', <><Kbd>A</Kbd> <Kbd>D</Kbd></>, 'Left stick ← →'],
    ['Front / back flip (air, a weak nudge)', <><Kbd>W</Kbd> <Kbd>S</Kbd></>, 'Left stick ↑ ↓'],
    ['Roll — cork / bio / rodeo (air, a weak nudge)', <><Kbd>←</Kbd> <Kbd>→</Kbd></>, 'Right stick ← →'],
    ['Rotate faster / slower (air)', <>grab, or hold into / against the rotation</>, 'same'],
    ['Tail grab', <Kbd>Shift</Kbd>, 'X / □ or LT'],
    ['Japan / Mute', <><Kbd>Q</Kbd> <Kbd>E</Kbd></>, 'LB / RB'],
    ['Safety / Blunt / Truck', <><Kbd>Shift+Q</Kbd> <Kbd>Shift+E</Kbd> <Kbd>Q+E</Kbd></>, 'combos'],
    ['Nose / tail butter (ground)', <><Kbd>↑</Kbd> <Kbd>↓</Kbd></>, 'Right stick ↑ ↓'],
    ['Rail balance (lean back over the rail)', <><Kbd>A</Kbd> <Kbd>D</Kbd></>, 'Left stick'],
    ['Rail switch-up', <><Kbd>←</Kbd> <Kbd>→</Kbd></>, 'Right stick'],
    ['Restart run', <Kbd>R</Kbd>, 'View / Share'],
    ['Skip lift ride', <Kbd>F</Kbd>, 'Y / △'],
    ['Camera', <Kbd>C</Kbd>, 'D-pad ↑'],
    ['Chat (multiplayer)', <Kbd>T</Kbd>, '—'],
    ['Pause / menu', <Kbd>Esc</Kbd>, 'Menu / Options'],
  ];
  return (
    <table className="controls-table">
      <tbody>
        <tr>
          <td />
          <td className="sub">Keyboard</td>
          <td className="sub">Gamepad</td>
        </tr>
        {rows.map(([a, k, g]) => (
          <tr key={a}>
            <td>{a}</td>
            <td>{k}</td>
            <td className="muted">{g}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
