// Ember Circuit GP — entry point: the loop, the screens, input, sound and the
// ?shot= scenes the screenshot tool drives. The game runs offline from static
// files; the only network it ever touches is none.
import { CONFIG } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, createWorld, startRun, updateWorld } from './world.js';
import { SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE, render } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput();
const audio = createAudio();
input.attach(window);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7);

let world = createWorld(seed);
let screen = SCREEN_TITLE;
let paused = false;
let frames = 0;
let view = { scale: 1, ox: 0, oy: 0 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view = {
    scale: Math.min(w / CONFIG.worldWidth, h / CONFIG.worldHeight),
    ox: (w - CONFIG.worldWidth * Math.min(w / CONFIG.worldWidth, h / CONFIG.worldHeight)) / 2,
    oy: (h - CONFIG.worldHeight * Math.min(w / CONFIG.worldWidth, h / CONFIG.worldHeight)) / 2,
  };
}
window.addEventListener('resize', resize);
resize();

function toWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return { x: (x - view.ox) / view.scale, y: (y - view.oy) / view.scale };
}

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  const p = toWorld(e.clientX, e.clientY);
  input.setPointer({ x: p.x, y: p.y, down: true });
  if (world.phase === PHASE_TITLE) beginRace();
});
canvas.addEventListener('pointermove', (e) => {
  const p = toWorld(e.clientX, e.clientY);
  const cur = input.pointer;
  input.setPointer({ x: p.x, y: p.y, down: cur.down });
});
canvas.addEventListener('pointerup', () => {
  const cur = input.pointer;
  input.setPointer({ x: cur.x, y: cur.y, down: false });
});
window.addEventListener('keydown', () => audio.unlock(), { once: false });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.phase === PHASE_RACING) paused = true;
});
window.addEventListener('blur', () => {
  if (world.phase === PHASE_RACING) paused = true;
});

function beginRace() {
  audio.unlock();
  startRun(world);
  screen = SCREEN_PLAY;
  paused = false;
  statusEl.textContent = 'Race started. Three laps.';
}

function currentInput() {
  // Pointer steering: hold to drive toward the pointer.
  if (input.pointer.down && world.phase === PHASE_RACING) {
    const p = world.player;
    const want = Math.atan2(input.pointer.y - p.y, input.pointer.x - p.x);
    let d = want - p.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return {
      up: true,
      down: false,
      left: d < -0.08,
      right: d > 0.08,
    };
  }
  return input;
}

function drainEvents() {
  for (const ev of world.events) {
    if (ev.type === 'count') audio.countBeep(ev.n === 0);
    if (ev.type === 'go') audio.countBeep(true);
    if (ev.type === 'lap' && ev.car.isPlayer) audio.lapBeep();
    if (ev.type === 'overtake') audio.overtake();
    if (ev.type === 'playerFinish') {
      screen = SCREEN_FINISH;
      audio.finish();
      const pos = world.results.find((r) => r.isPlayer)?.position ?? '?';
      statusEl.textContent = `Race over. You finished P${pos}.`;
    }
  }
}

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  acc += dt;

  if (input.takeMute()) {
    const m = audio.toggleMute();
    statusEl.textContent = m ? 'Sound off.' : 'Sound on.';
  }
  if (input.takeRestart() && world.phase !== PHASE_TITLE) {
    beginRace();
  }
  if (input.takePause() && (world.phase === PHASE_RACING || world.phase === PHASE_COUNTDOWN)) {
    paused = !paused;
  }
  if (input.takeConfirm() && world.phase === PHASE_TITLE) beginRace();
  if (input.takeConfirm() && world.phase === PHASE_FINISHED) beginRace();

  if (!shotName && !paused) {
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      updateWorld(world, STEP, currentInput());
      drainEvents();
      acc -= STEP;
      steps += 1;
    }
    if (steps === 5) acc = 0;
  }

  const cw = window.innerWidth;
  const ch = window.innerHeight;
  const showScreen = world.phase === PHASE_FINISHED ? SCREEN_FINISH : world.phase === PHASE_TITLE ? SCREEN_TITLE : SCREEN_PLAY;
  if (world.phase !== PHASE_TITLE) screen = showScreen;
  render(ctx, world, screen, cw, ch, paused);
  const p = world.player;
  audio.update(
    Math.abs(p.speed) / CONFIG.car.maxForward,
    p.skidding && world.phase === PHASE_RACING,
    world.phase === PHASE_RACING && !paused,
  );

  frames += 1;
  if (shotName && frames === 2) {
    window.__shotReady = true;
  }
}

// Screenshot scenes: stage the world, then let the normal loop draw it.
if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged;
  if (staged === SCREEN_FINISH) world.phase = PHASE_FINISHED;
  else if (staged === SCREEN_TITLE) world.phase = PHASE_TITLE;
  else world.phase = PHASE_RACING;
}
requestAnimationFrame(frame);
