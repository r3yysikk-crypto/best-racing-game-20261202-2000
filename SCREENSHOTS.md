# Screenshots — Ember Circuit GP (best-racing-game-20261202-2000)

Taken with headless Chromium via `~/workspace/makefun/screenshot-tool/shot.js`
(`node shot.js <url> <out.jpg> 1280 720 shotReady 85`), from the game running
on `node serve.ts --port 8080`. All shots use `?shot=<scene>&seed=7`; scenes
are staged deterministically by `game/src/shots.js` (an autopilot drives the
player along the racing line, so the lap, position and speed on screen are
earned by play). `window.__shotReady` is set after the scene renders twice.
No image is edited or composited — all are direct renders of the game's code.

| File | URL | Contents (verified visually) |
|---|---|---|
| `1-start.jpg` (64,7 KiB) | `http://localhost:8080/?shot=start&seed=7` | Title "EMBER CIRCUIT GP", tagline, controls, "PRESS ENTER OR CLICK TO RACE", full circuit with the four cars on the grid at the checkered start line |
| `2-play.jpg` (67,1 KiB) | `http://localhost:8080/?shot=play&seed=7` | Lap 1/3, 0:14.000, P2 2nd/4, speed 117 km/h, minimap with car dots, player dicing with rivals through the esses |
| `3-action.jpg` (68,6 KiB) | `http://localhost:8080/?shot=action&seed=7` | Lap 2/3, 0:38.000, P2 2nd/4, best lap 0:21.183, player side by side with a rival on the top sweeper |
| `4-end.jpg` (61,3 KiB) | `http://localhost:8080/?shot=end&seed=7` | "P2 — RACE OVER" results table (ORIN 1st 1:02.100, YOU ★ 2nd 1:02.567, VEX 3rd DNF, NOVA 4th DNF), best laps, "PRESS R TO RACE AGAIN" |

All files JPEG 1280x720, each < 256 KiB (gate: long side ≤1280,
short side ≥480). Cover = `1-start.jpg` (first by name).
