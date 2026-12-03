# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/r3yysikk-crypto/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/r3yysikk-crypto/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Ember Circuit GP** — an original top-down racing game: three laps around the
Ember Circuit against three AI rivals. The whole circuit fits one screen, so
every screenshot shows the track, the cars, the lap counter, the speed readout
and the finish line. Draft the rivals on the main straight, brake late into
the hairpin, and mind the grass — it eats your speed.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests, no dependencies — plain static files under `game/`, Canvas 2D, procedural art and sound.

## How to play

- **Arrows / WASD** — drive (up accelerates, down brakes, then reverses)
- **Hold mouse button** — steer toward the pointer
- **3 laps** — first across the line wins; the table at the end shows positions, best laps and total times
- **Off track** — grass slows you down hard and kills your grip; the curbs mark the fast line through corners
- **P** — pause, **M** — sound on/off, **Enter** — start / race again, **R** — instant restart

Lap counter and race time sit at the top centre, your position at the top
left, a live minimap at the top right, speed at the bottom right, best and
last lap at the bottom left. The countdown runs 3-2-1-GO; a wrong-way warning
shows if you turn around.

## Layout

- `game/index.html` — page + canvas
- `game/src/main.js` — boot and fixed-timestep loop
- `game/src/world.js` — the whole simulation (DOM-free, tested under Node)
- `game/src/track.js` — the circuit spline, progress and curvature
- `game/src/render.js` — all canvas drawing, HUD, minimap and screens
- `game/src/input.js` — keyboard + mouse state
- `game/src/audio.js` — procedural Web Audio effects
- `game/src/config.js` — every tuning number, including the track shape
- `game/src/random.js` — seeded PRNG for reproducible runs and screenshots
- `game/src/shots.js` — deterministic scene staging for `?shot=`
- `test/world.test.js` — headless simulation tests (`node --test test/world.test.js`)

## Known limits

- Desktop keyboard + mouse only; no touch controls.
- Sound starts only after your first key press or click (browsers require a gesture).
- Best lap lives in the session only; it is not saved between page loads.
- Rivals follow the racing line with a pace spread; they do not defend or block.
