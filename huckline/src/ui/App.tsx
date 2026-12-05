import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, type GameState, type RunSummary } from '../game/Game';
import { net, type NetStatus } from '../game/net/client';
import { profile as store, type RunReward } from '../state/profile';
import { resolveLoadout } from '../state/catalog';
import { levelFromXp, type RunFacts } from '../state/progression';
import { isTouchDevice, type Settings } from '../state/settings';
import { saveReplay, setFavorite } from '../state/replayStore';
import type { DuelResult, DuelStart, Hello, RoomSummary } from '../../shared/protocol';
import { MainMenu, type Screen } from './MainMenu';
import { Hud, type DuelHud } from './Hud';
import { Locker } from './Locker';
import { SettingsScreen } from './Settings';
import { ChallengesScreen, SeasonScreen } from './Season';
import { Leaderboards } from './Leaderboards';
import { ReplayList, ReplayViewer } from './Replays';
import { Chat, FriendsScreen, Lobby, type FriendRequest } from './Multiplayer';
import { PauseMenu, Summary, type DuelOutcome } from './Summary';
import { TouchControls } from './Touch';
import { Kbd, fmt, useProfile } from './common';

interface Toast {
  id: number;
  text: string;
  actions?: [string, () => void][];
  until: number;
}

function factsFrom(s: RunSummary, duelWon?: boolean): RunFacts {
  const st = s.stats;
  return {
    score: s.score,
    finished: s.finished,
    time: s.time,
    topSpeed: s.topSpeed,
    tricks: st.tricks,
    bestTrick: st.bestTrick,
    bestTrickName: st.bestTrickName,
    maxSpin: st.maxSpin,
    maxInversions: st.maxInversions,
    corks: st.corks,
    flips: st.flips,
    longestAir: st.longestAir,
    railDistance: st.railDistance,
    butterTime: st.butterTime,
    grabTime: st.grabTime,
    perfectLandings: st.perfectLandings,
    crashes: s.crashes,
    uniqueTricks: st.uniqueTricks,
    bestCombo: s.bestCombo,
    mode: s.mode,
    duelWon,
  };
}

function helloFrom(): Hello {
  const p = store.get();
  return { profileId: p.id, name: p.name, tagColor: p.tagColor, level: levelFromXp(p.xp).level, outfit: resolveLoadout(p.loadout).outfit };
}

let toastId = 1;

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [loading, setLoading] = useState<{ p: number; label: string; error?: string }>({ p: 0, label: 'Starting' });
  const [state, setState] = useState<GameState>('loading');
  const [screen, setScreen] = useState<Screen | null>(null);
  const [pauseSettings, setPauseSettings] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [reward, setReward] = useState<RunReward | null>(null);
  const [ranks, setRanks] = useState<{ daily: number; all: number; trick: number } | null>(null);
  const [replayFrom, setReplayFrom] = useState<'finished' | 'replays'>('replays');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [netStatus, setNetStatus] = useState<NetStatus>('offline');
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [friendReqs, setFriendReqs] = useState<FriendRequest[]>([]);
  const [duel, setDuel] = useState<(DuelHud & { id: string; startedRun: boolean; sentFinal: boolean; myFinal: number | null }) | null>(null);
  const [duelOutcome, setDuelOutcome] = useState<DuelOutcome | null>(null);
  const p = useProfile();

  const toast = useCallback((text: string, ms = 3500, actions?: [string, () => void][]) => {
    const t: Toast = { id: toastId++, text, actions, until: performance.now() + ms };
    setToasts((l) => [...l.slice(-4), t]);
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== t.id)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  useEffect(() => {
    const canvas = canvasRef.current!;
    let g: Game;
    try {
      g = new Game(canvas, store.get().settings);
    } catch (e) {
      console.error(e);
      setLoading({
        p: 0,
        label: '',
        error: 'HUCKLINE needs 3D graphics (WebGL), and this browser could not start them. Turn on hardware acceleration in your browser settings, update your graphics drivers, or try another browser.',
      });
      return;
    }
    (window as unknown as { game: Game }).game = g;
    const offState = g.on('state', (s) => setState(s as GameState));
    let cancelled = false;
    void g
      .load((pr, label) => !cancelled && setLoading({ p: pr, label }))
      .then(() => {
        if (cancelled) return;
        const lo = resolveLoadout(store.get().loadout);
        g.setLoadout(store.get().name, lo.outfit, lo.stats);
        g.connectNet(net);
        g.start();
        setGame(g);
        setState(g.state);
      });
    const unlock = () => g.audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      cancelled = true;
      offState();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      g.dispose();
    };
  }, []);

  // keep the rider in sync with the profile
  useEffect(() => {
    if (!game) return;
    const lo = resolveLoadout(p.loadout);
    game.setLoadout(p.name, lo.outfit, lo.stats);
    net.updateHello(helloFrom());
  }, [game, p.loadout, p.name, p.tagColor, p.xp]);

  // ---------------------------------------------------------------- networking
  useEffect(() => {
    const offs = [
      net.on('status', (s: NetStatus) => setNetStatus(s)),
      net.on('joined', (r: { room?: RoomSummary }) => {
        setRoom(r.room ?? null);
        if (r.room) toast(`Joined ${r.room.name}`);
      }),
      net.on('left', () => setRoom(null)),
      net.on('friend:request', (r: FriendRequest) => {
        setFriendReqs((l) => (l.some((x) => x.profileId === r.profileId) ? l : [...l, r]));
        toast(`${r.name} sent you a friend request`, 8000, [
          ['Accept', () => respondFriend(r, true)],
          ['Ignore', () => respondFriend(r, false)],
        ]);
      }),
      net.on('friend:response', (r: { profileId: string; name: string; accept: boolean }) => {
        if (r.accept) {
          store.addFriend({ id: r.profileId, name: r.name, since: Date.now() });
          toast(`${r.name} accepted your friend request`);
        } else toast(`${r.name} declined your friend request`);
      }),
      net.on('duel:invite', (d: { duelId: string; from: { name: string } }) => {
        toast(`${d.from.name} challenges you to a 1v1 score duel!`, 15000, [
          ['Accept', () => net.respondDuel(d.duelId, true)],
          ['Decline', () => net.respondDuel(d.duelId, false)],
        ]);
      }),
      net.on('duel:pending', (d: { to: { name: string } }) => toast(`Duel challenge sent to ${d.to.name}…`)),
      net.on('duel:declined', (d: { name: string }) => toast(`${d.name} declined the duel`)),
      net.on('duel:cancelled', () => toast('Duel invite expired')),
      net.on('duel:error', (m: string) => toast(m)),
    ];
    void net.connect(helloFrom());
    return () => offs.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const respondFriend = (r: FriendRequest, accept: boolean) => {
    net.friendRespond(r.profileId, accept);
    if (accept) store.addFriend({ id: r.profileId, name: r.name, since: Date.now() });
    setFriendReqs((l) => l.filter((x) => x.profileId !== r.profileId));
  };

  // duels need the game instance
  useEffect(() => {
    if (!game) return;
    const offs = [
      net.on('duel:start', (d: DuelStart) => {
        const countdown = Math.max(1, (d.startAt - net.serverNow()) / 1000);
        setScreen(null);
        setSummary(null);
        setDuelOutcome(null);
        if (game.state === 'replay') game.stopReplay();
        game.startRun('multi', countdown);
        setDuel({ id: d.duelId, opponent: d.opponent.name, oppScore: 0, oppFinished: false, endsAt: performance.now() + (countdown + d.duration) * 1000, startedRun: true, sentFinal: false, myFinal: null });
        toast(`Duel vs ${d.opponent.name}: best run score wins. Drop in!`, 5000);
      }),
      net.on('duel:opp', (o: { score: number; finished: boolean }) => setDuel((d) => (d ? { ...d, oppScore: o.score, oppFinished: o.finished } : d))),
      net.on('duel:result', (r: DuelResult) => {
        const me = net.sid;
        const oppSid = Object.keys(r.scores).find((k) => k !== me) ?? '';
        const won = r.winner === null ? null : r.winner === me;
        setDuelOutcome({ won, myScore: r.scores[me] ?? 0, oppScore: r.scores[oppSid] ?? 0, opponent: r.names[oppSid] ?? 'Opponent', reason: r.reason });
        setDuel(null);
        store.update((pp) => {
          pp.pbs.duelsPlayed++;
          if (won) {
            pp.pbs.duelsWon++;
            pp.xp += 250;
            pp.season.xp += 250;
          }
        });
        toast(won ? `You won the duel! +250 XP (${r.reason})` : won === null ? `Duel ended in a draw (${r.reason})` : `Duel lost (${r.reason})`, 6000);
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [game, toast]);

  // stream duel score + enforce the time limit
  useEffect(() => {
    if (!game || !duel) return;
    const iv = setInterval(() => {
      if (duel.sentFinal) return;
      const timeUp = performance.now() > duel.endsAt;
      if (timeUp) {
        net.duelScore(duel.id, game.hud.score, true);
        setDuel((d) => (d ? { ...d, sentFinal: true } : d));
      } else if (game.state === 'playing') net.duelScore(duel.id, game.hud.score, false);
    }, 1000);
    return () => clearInterval(iv);
  }, [game, duel]);

  // ---------------------------------------------------------------- game events
  useEffect(() => {
    if (!game) return;
    const offs = [
      game.on('runEnd', (raw) => {
        const s = raw as RunSummary;
        setSummary(s);
        setRanks(null);
        const r = store.applyRun(factsFrom(s));
        setReward(r);
        if (r.levelAfter > r.levelBefore) toast(`Level up! You're now level ${r.levelAfter}`, 5000);
        if (s.replay) void saveReplay(s.replay).catch(() => undefined);
        if (net.connected && s.score > 0) {
          void net.submitRun({ score: s.score, bestTrick: s.stats.bestTrickName, bestTrickScore: s.stats.bestTrick, time: s.time }).then((res) => res && setRanks(res));
        }
        setDuel((d) => {
          if (d && !d.sentFinal) {
            net.duelScore(d.id, s.score, true);
            return { ...d, sentFinal: true, myFinal: s.score };
          }
          return d;
        });
      }),
      game.on('runAbort', (raw) => {
        const s = raw as RunSummary;
        const r = store.applyRun(factsFrom(s));
        if (r.xp > 0) toast(`+${fmt(r.xp)} XP from that run`);
        for (const c of r.challengesDone) toast(`Challenge complete: ${c.text}`, 5000);
      }),
      game.on('runStart', () => {
        setSummary(null);
        setReward(null);
      }),
      game.on('requestLift', () => game.rideLift()),
      game.on('chatKey', () => net.room && (game.state === 'playing' || game.state === 'lift' || game.state === 'finished') && setChatOpen(true)),
      game.on('toast', (t) => toast(String(t), 1500)),
      game.on('trickEvent', (e) => {
        const ev = e as { type: string; trick?: { score: number } };
        if (ev.type === 'trick' && duel && !duel.sentFinal) net.duelScore(duel.id, game.hud.score, false);
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [game, toast, duel]);

  // Esc outside of a run: back out of whatever is open
  useEffect(() => {
    if (!game) return;
    return game.on('escape', () => {
      if (chatOpen) return setChatOpen(false);
      if (game.state === 'replay') return exitReplay();
      if (game.state === 'finished') return toMenu();
      if (game.state === 'lift') return toMenu();
      if (screen) closeScreen();
    });
  });

  // ---------------------------------------------------------------- navigation
  const openScreen = (s: Screen) => {
    if (!game) return;
    if (s === 'locker') game.showLocker();
    setScreen(s);
  };
  const closeScreen = () => {
    if (game && game.state === 'locker') {
      game.quitToMenu();
      const lo = resolveLoadout(store.get().loadout);
      game.setLoadout(store.get().name, lo.outfit, lo.stats);
    }
    setScreen(null);
  };
  const ride = (mode: 'solo' | 'multi') => {
    if (!game) return;
    game.audio.unlock();
    setScreen(null);
    setDuelOutcome(null);
    if (mode === 'solo' && net.room) net.leave();
    game.startRun(mode);
  };
  const toMenu = () => {
    if (!game) return;
    setSummary(null);
    setChatOpen(false);
    game.quitToMenu();
  };
  const exitReplay = () => {
    if (!game) return;
    if (replayFrom === 'finished' && summary) game.exitReplay('finished');
    else {
      game.exitReplay('menu');
      setScreen('replays');
    }
  };
  const applySettings = (s: Settings) => game?.applySettings(s);

  const showTouch = p.settings.touchControls === 'on' || (p.settings.touchControls === 'auto' && isTouchDevice());
  const inRun = state === 'playing' || state === 'paused' || state === 'finished';
  const duelHud = useMemo(() => (duel ? { opponent: duel.opponent, oppScore: duel.oppScore, oppFinished: duel.oppFinished, endsAt: duel.endsAt } : null), [duel]);

  return (
    <>
      <canvas ref={canvasRef} className="game" tabIndex={-1} />
      <div className="ui-root">
        {game && inRun && <Hud game={game} settings={p.settings} duel={duelHud} myName={p.name} />}
        {game && room && (inRun || state === 'lift') && <Chat game={game} open={chatOpen} setOpen={setChatOpen} />}
        {game && showTouch && state === 'playing' && <TouchControls game={game} />}

        {game && state === 'menu' && !screen && <MainMenu onRide={ride} onOpen={openScreen} netStatus={netStatus} room={room} pendingFriendRequests={friendReqs.length} />}
        {game && screen === 'locker' && <Locker game={game} onBack={closeScreen} />}
        {screen === 'settings' && <SettingsScreen onBack={closeScreen} onChange={applySettings} />}
        {screen === 'season' && <SeasonScreen onBack={closeScreen} toast={toast} />}
        {screen === 'challenges' && <ChallengesScreen onBack={closeScreen} />}
        {screen === 'leaderboards' && <Leaderboards onBack={closeScreen} />}
        {game && screen === 'replays' && state !== 'replay' && (
          <ReplayList
            game={game}
            onBack={closeScreen}
            onPlay={() => {
              setReplayFrom('replays');
              setScreen(null);
            }}
          />
        )}
        {screen === 'multiplayer' && (
          <Lobby
            status={netStatus}
            room={room}
            onBack={closeScreen}
            onRide={() => ride('multi')}
            onConnect={() => void net.connect(helloFrom())}
          />
        )}
        {screen === 'friends' && <FriendsScreen onBack={closeScreen} requests={friendReqs} onRespond={respondFriend} status={netStatus} />}

        {game && state === 'paused' && !pauseSettings && (
          <PauseMenu onResume={() => game.resume()} onRestart={() => game.startRun()} onSettings={() => setPauseSettings(true)} onMenu={toMenu} multi={!!room} />
        )}
        {state === 'paused' && pauseSettings && <SettingsScreen onBack={() => setPauseSettings(false)} onChange={applySettings} />}

        {game && state === 'finished' && summary && (
          <Summary
            summary={summary}
            reward={reward}
            ranks={ranks}
            duel={duelOutcome}
            waitingDuel={!!duel && duel.sentFinal && !duelOutcome}
            onLift={() => game.rideLift()}
            onAgain={() => game.startRun()}
            onReplay={() => {
              if (!summary.replay) return;
              setReplayFrom('finished');
              game.playReplay(summary.replay);
            }}
            onMenu={toMenu}
          />
        )}

        {game && state === 'lift' && (
          <div className="passthrough" style={{ position: 'fixed', left: '50%', bottom: 40, transform: 'translateX(-50%)' }}>
            <div className="panel card" style={{ textAlign: 'center', minWidth: 300 }}>
              <div className="sub">Riding the lift</div>
              <div style={{ margin: '8px 0', fontWeight: 700 }}>
                Press <Kbd>F</Kbd> to skip to the top
              </div>
              <div className="bar">
                <i style={{ width: `${game.hud.liftProgress * 100}%`, transition: 'none' }} />
              </div>
            </div>
          </div>
        )}

        {game && state === 'replay' && (
          <ReplayViewer
            game={game}
            onExit={exitReplay}
            onFavorite={(id, fav) => void setFavorite(id, fav).catch(() => toast('Could not save the replay'))}
          />
        )}

        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className={`toast panel ${t.actions ? 'action' : ''}`}>
              {t.text}
              {t.actions && (
                <div className="row" style={{ marginTop: 8 }}>
                  {t.actions.map(([l, fn], i) => (
                    <button
                      key={l}
                      className={`btn small ${i === 0 ? 'primary' : ''}`}
                      onClick={() => {
                        fn();
                        setToasts((list) => list.filter((x) => x.id !== t.id));
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className={`loading ${game ? 'done' : ''}`}>
        <div className="inner">
          <div className="logo" style={{ fontSize: 64 }}>
            HUCKLINE
          </div>
          {loading.error ? (
            <div style={{ color: 'var(--coral)', marginTop: 20, maxWidth: 460, marginInline: 'auto', lineHeight: 1.45, padding: '0 16px' }}>{loading.error}</div>
          ) : (
            <>
              <div className="bar" style={{ marginTop: 26 }}>
                <i style={{ width: `${loading.p * 100}%` }} />
              </div>
              <div className="muted" style={{ marginTop: 10, fontSize: 13 }}>
                {loading.label}…
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
