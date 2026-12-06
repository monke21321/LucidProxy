# HUCKLINE

A 3D freeski park game for the browser: physics-driven skiing, spins, flips and corks, rails, butters, combo scoring, progression, replays and live multiplayer sessions.

Built with Three.js, React + TypeScript, Vite, and a Node.js + Socket.io server. All art, audio and UI are original and generated at runtime: procedural textures, synthesized sound, and no external assets.

## Run it

```bash
cd huckline
npm install
npm run dev        # client on http://localhost:5173 + multiplayer server on :3001
```

Production:

```bash
npm run build      # type-check + bundle to dist/
npm start          # serves dist/ and the multiplayer server on $PORT (default 3001)
```

Solo-only static copy (no server, relative paths, can be hosted on any static file host):

```bash
npm run build:standalone   # bundle to dist-standalone/ with multiplayer switched off
```

Other scripts: `npm test` (physics / tricks / progression tests), `npm run typecheck`.

Solo play, progression and replays work without the server. Multiplayer, global leaderboards, friends and duels need it.

## Controls

| Action | Keyboard | Gamepad (Xbox / PlayStation) |
| --- | --- | --- |
| Carve / steer | A / D | Left stick |
| Tuck / brake (scrub speed) | W / S | Left stick ↑ / ↓ |
| Crouch, then release to pop | Space (hold) | A / ✕ |
| Wind up the rotation while crouched (this is where spins and flips come from) | WASD, ← / → (W or S already held for tuck or brake: let go and press it again) | Both sticks |
| Spin (air, a weak nudge) | A / D | Left stick |
| Front / back flip (air, a weak nudge) | W / S | Left stick ↑ / ↓ |
| Roll: cork / bio / rodeo (air, a weak nudge) | ← / → | Right stick |
| Rotate faster / slower (air) | Grab, or hold a key into / against the rotation | same |
| Tail grab | Shift | X / □, LT |
| Japan / Mute | Q / E | LB / RB |
| Safety / Blunt / Truck | Shift+Q / Shift+E / Q+E | combinations |
| Nose / tail butter (ground) | ↑ / ↓ | Right stick ↑ / ↓ |
| Rail balance / switch-ups | A / D, ← / → | Sticks |
| Restart run | R | View / Share |
| Skip lift ride | F | Y / △ |
| Camera | C | D-pad ↑ |
| Chat (multiplayer) | T | — |
| Pause / menus | Esc | Menu / Options |

Phones and tablets get an on-screen stick and buttons, plus the low graphics profile.

## How it plays

- **Physics** (`src/game/physics/skier.ts`) runs at a fixed 120 Hz:
  - Velocity lives in the ground's tangent plane.
  - Carving rotates velocity toward the skis, limited by edge grip; anything left over becomes skid and snow spray.
  - Tuck and brake change drag.
  - You leave the ground at a lip, or by curvature: you get launched when the terrain falls away faster than gravity can follow.
- **Jumps:**
  - Holding Space builds pop. Releasing near the lip gives a *perfect pop*.
  - Steering while crouched winds up spin, flip and roll. That wind-up, plus how you were carving and the kicker's own curve, becomes your angular momentum at take-off.
  - In the air the rider is a rigid body (`src/game/physics/rigid.ts`). Angular momentum is conserved, so a spin keeps going at the same rate after you let go. Nothing stops it at a "nice" angle for you: you land wherever the rotation has got to.
  - Your body shape changes the moment of inertia. Grabbing or holding a key into the rotation tucks you and spins you faster; holding against it opens you up and slows you down. The keys can also nudge the rotation, but only weakly: a held spin with no wind-up gets you roughly a 360–540.
  - Flips and rolls are pushed about the direction you took off in, so W is still "forwards" halfway through a spin. Off-axis wind-ups precess into corks and rodeos.
  - With no tilt keys held, a balance reflex gently brings the body back upright, the way a rider spots a landing. It is torque-limited, so it can't rescue a big over-rotation.
  - W or S held from the approach (tuck or brake) does not wind up a flip. Let go and press it again while crouched to throw one.
  - Each jump has a designed speed window. The HUD speed guide predicts your lip speed.
- **Body collision:** the body is a set of collision spheres (head, chest, hips, knees, hands and the ski tips and tails), and they bend with your crouch. In the air, if your head, chest, hips or knees touch the snow, or a ski tip or tail digs in while you're well off the slope, you crash. A crash is a rigid-body tumble in which every sphere collides with friction and a little bounce, so the body rolls and slides over the snow instead of sinking into it.
- **Rails:** you lock on wherever your skis cross the rail, at whatever angle they were at, so you need to be lined up and come down on top (hitting the side clips you off). Balance is an inverted pendulum that starts from how off-centre and how fast sideways you came in. Lean against it with A / D. Lose it and you slip off sideways into the air rather than crashing automatically. Boxes are wider and more forgiving. Switch-ups take a moment, and you can spin off with a wind-up.
- **Landing** is judged on how far your body is from upright, how far your skis are from your direction of travel, how hard you hit, and whether you were still grabbing. The result is *perfect*, *clean*, *sketchy* or a crash.
- **Tricks** (`src/game/tricks/tricks.ts`) are classified from the rotation you actually did, not from button presses:
  - spins from 180 to 1440 and beyond
  - flips, with doubles counted
  - off-axis tricks (cork, bio, rodeo, misty, flatspin), plus barrel rolls
  - grabs, switch take-offs and switch landings
  - rail tricks: 50-50, slides, spin-ons and spin-offs, switch-ups
  - butters
- **Scoring:**
  - Points come from spin and flip size, scaled by off-axis, grab, switch, perfect-pop, big-air and landing multipliers.
  - Repeating tricks pays less; new tricks get a variety bonus.
  - Tricks chain into a combo pot with a multiplier (up to ×8) while the combo timer runs. Rails and butters keep the timer alive.
  - When the timer expires, the pot is banked into your score. A crash loses the pot and costs a penalty.
- **Course** (`src/game/world/`), from top to bottom:
  1. Summit
  2. Warmup Rollers
  3. Rail Garden: 12 rails and boxes
  4. Jump Line: S / M / L tables on terraced landings
  5. Ridge Run
  6. Pro Line: XL jumps, a mega down-rail and box
  7. Run Out, with butter boxes
  8. Base Village finish

  It's served by a chairlift with a skippable ride.

## Features

- **Progression**, saved in localStorage:
  - XP and levels (to 50)
  - Unlockable skis (each with its own stats), ski graphics and outfit pieces in the Locker
  - Three daily challenges, the same for everyone on a given date
  - A 30-tier season pass with exclusive items
  - Personal bests and a local top-runs list
- **Replays** are saved in IndexedDB: the 12 most recent plus any favourites.
  - Scrubber with trick markers
  - ¼× to 2× speed
  - Six cameras: chase, wide, trackside, orbit, side and drone
  - Rename, favourite and delete
- **Multiplayer:**
  - Public sessions with quick join, plus private sessions with invite codes
  - Live riders, interpolated, with name tags and trick call-outs
  - Session scoreboard and course-progress markers
  - Chat
  - Friends, with online status and joining a friend's session
  - Global leaderboards: all-time, today and best trick
  - 1v1 score duels: synced countdown, both riders drop together, best run wins

## Layout

```
huckline/
  src/game/        engine: world, physics, tricks, render, input, audio, replay, net
  src/state/       profile, catalog, progression rules, settings, replay storage
  src/ui/          React screens and HUD
  shared/          wire protocol shared by client and server
  server/          http + socket.io: rooms, chat, leaderboards, friends relay, duels
  tests/           node:test suites (physics, tricks, progression)
```

Leaderboards are stored in `server/data/leaderboard.json`. Set `HUCKLINE_DATA_DIR` to change the location.
