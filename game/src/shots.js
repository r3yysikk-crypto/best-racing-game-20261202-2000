// Deterministic scene staging for screenshots (?shot=start|play|action|end).
// Each scene is built by the game's own world code (startRun + real updates),
// with an autopilot steering the player along the racing line, so the score,
// lap and position on screen are earned by play, not typed in. main.js renders
// the staged world and then sets window.__shotReady so the screenshot tool
// knows the frame is ready.
import { CONFIG } from './config.js';
import { PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, startRun, updateWorld } from './world.js';
import { SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;

/** Steer the player like a good driver: aim at the line ahead, brake for corners. */
function autopilotInput(world) {
  const p = world.player;
  const ahead = world.track.pointAt(p.progress + 130 / world.track.length, 0);
  const want = Math.atan2(ahead.y - p.y, ahead.x - p.x);
  let d = want - p.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const turn = Math.abs(world.track.turnAhead(p.progress, 170));
  const target = CONFIG.car.maxForward * (1 - Math.min(turn * 1.5, 0.55));
  return {
    up: p.speed < target,
    down: p.speed > target * 1.15,
    left: d < -0.06,
    right: d > 0.06,
  };
}

function drive(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    updateWorld(world, STEP, autopilotInput(world));
    if (world.phase === PHASE_FINISHED) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the grid + title. play: lap 1, mid-race. action: lap 2, dicing with
 * rivals. end: the results after the player finishes.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'action' && name !== 'end') {
    world.phase = PHASE_TITLE;
    return SCREEN_TITLE;
  }
  startRun(world);
  // Skip the countdown: drive straight into the race.
  world.phase = PHASE_RACING;
  world.countdown = 0;
  if (name === 'play') {
    drive(world, 14);
    return SCREEN_PLAY;
  }
  if (name === 'action') {
    drive(world, 38);
    return SCREEN_PLAY;
  }
  // end: drive until the player finishes (3 laps), with a generous cap.
  drive(world, 240);
  if (world.phase !== PHASE_FINISHED) {
    // The autopilot should always finish; if it somehow did not, fall back
    // to a mid-race frame rather than a wrong screen.
    return SCREEN_PLAY;
  }
  return SCREEN_FINISH;
}
