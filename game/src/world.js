// The race itself: cars, arcade physics, lap counting, AI rivals, collisions,
// the countdown and the finish. Pure logic — no DOM, no canvas — so the tests
// can drive it headlessly for thousands of frames.
import { CONFIG } from './config.js';
import { buildTrack } from './track.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const NAMES = ['YOU', 'VEX', 'NOVA', 'ORIN'];

function makeCar(track, slot, total, isPlayer, pace, lateral, color, name) {
  const back = 0.004 + slot * 0.0045;
  const pose = track.pointAt(-back, slot % 2 === 0 ? -lateral : lateral);
  return {
    isPlayer,
    name,
    color,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    lateralSpeed: 0,
    steer: 0,
    throttle: 0,
    offTrack: false,
    skidding: false,
    total: -back,
    lap: 0,
    prevProgress: 1 - back,
    lapTimes: [],
    lapStart: 0,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    wrongWay: 0,
    pace,
    lane: slot % 2 === 0 ? -1 : 1,
    laneOffset: lateral,
    progress: 1 - back,
  };
}

export function createWorld(seed = 7) {
  const rng = mulberry32(seed);
  const track = buildTrack();
  const cars = [];
  const aiPace = [];
  for (let i = 0; i < CONFIG.race.aiCount; i += 1) {
    aiPace.push(range(rng, CONFIG.ai.paceMin, CONFIG.ai.paceMax));
  }
  // Grid: rivals ahead, player last — a comeback race.
  for (let i = 0; i < CONFIG.race.aiCount; i += 1) {
    cars.push(makeCar(track, i, 4, false, aiPace[i], 22, CONFIG.colors.rivals[i], NAMES[i + 1]));
  }
  cars.push(makeCar(track, CONFIG.race.aiCount, 4, true, 1, 22, CONFIG.colors.player, NAMES[0]));
  const player = cars[cars.length - 1];

  // Decorations, seeded: trees clear of the track, tyre stacks by the hairpin.
  const decor = { trees: [], stacks: [] };
  for (let i = 0; i < 90; i += 1) {
    const x = range(rng, 40, CONFIG.worldWidth - 40);
    const y = range(rng, 40, CONFIG.worldHeight - 40);
    const loc = track.locate(x, y);
    if (loc.dist > CONFIG.trackHalfWidth + 42) decor.trees.push({ x, y, r: range(rng, 9, 16) });
  }
  for (let i = 0; i < 10; i += 1) {
    const p = track.pointAt(0.24 + i * 0.004, CONFIG.trackHalfWidth + 26);
    decor.stacks.push({ x: p.x, y: p.y });
  }

  const world = {
    track,
    cars,
    player,
    decor,
    phase: PHASE_TITLE,
    countdown: 0,
    countShown: 4,
    raceTime: 0,
    events: [],
    positions: [player, ...cars.slice(0, 3)],
    results: null,
    skidMarks: [],
    seed,
  };
  rankCars(world);
  return world;
}

export function startRun(world) {
  const fresh = createWorld(world.seed);
  world.cars = fresh.cars;
  world.player = fresh.player;
  world.decor = fresh.decor;
  world.phase = PHASE_COUNTDOWN;
  world.countdown = CONFIG.race.countdownMs / 1000;
  world.countShown = 4;
  world.raceTime = 0;
  world.events = [];
  world.results = null;
  world.skidMarks = [];
  rankCars(world);
}

function rankCars(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  world.positions = order;
  return order;
}

function stepCar(world, car, dt, input) {
  const cfg = CONFIG.car;
  const loc = world.track.locate(car.x, car.y);
  car.offTrack = loc.dist > world.track.halfWidth;
  car.progress = loc.progress;

  // Lap / progress bookkeeping.
  let delta = loc.progress - car.prevProgress;
  if (delta < -0.5) delta += 1;
  if (delta > 0.5) delta -= 1;
  car.prevProgress = loc.progress;
  car.total += delta;
  if (delta < -0.004) car.wrongWay = Math.min(1.5, car.wrongWay + dt);
  else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);
  const lap = Math.floor(car.total + 0.000001);
  if (lap > car.lap) {
    car.lap = lap;
    const lapTime = world.raceTime - car.lapStart;
    car.lapStart = world.raceTime;
    if (lapTime > 0.5) {
      car.lapTimes.push(lapTime);
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      world.events.push({ type: 'lap', car, lap, time: lapTime });
    }
    if (lap >= CONFIG.race.laps && !car.finished) {
      car.finished = true;
      car.finishTime = world.raceTime;
      world.events.push({ type: 'finish', car, time: world.raceTime });
    }
  }

  // Steering + throttle.
  let steer = 0;
  let throttle = 0;
  let brake = false;
  if (car.isPlayer && input) {
    steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    throttle = input.up ? 1 : 0;
    brake = input.down;
  } else if (!car.isPlayer) {
    const ahead = world.track.pointAt(car.progress + CONFIG.ai.lookahead / world.track.length, car.laneOffset * car.lane);
    const want = Math.atan2(ahead.y - car.y, ahead.x - car.x);
    steer = clamp(angleDiff(want, car.angle) * 2.4, -1, 1);
    const turn = Math.abs(world.track.turnAhead(car.progress, 170));
    let target = cfg.maxForward * car.pace * (1 - Math.min(turn * 1.5, 0.55));
    if (car.total < world.player.total - 0.06) target *= 1 + CONFIG.ai.catchup;
    throttle = car.speed < target ? 1 : 0;
    brake = car.speed > target * 1.12;
  }
  car.steer = steer;
  car.throttle = throttle;

  // Physics: velocity split into forward / lateral, grip pulls it to the nose.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let fwd = car.vx * fx + car.vy * fy;
  let lat = car.vx * rx + car.vy * ry;
  const speedFactor = clamp(Math.abs(fwd) / 70, 0, 1);
  const steerAuthority = speedFactor * (1 - Math.min(Math.abs(fwd) / cfg.maxForward, 1) * 0.45);
  car.angle += steer * CONFIG.car.steerRate * steerAuthority * dt * (fwd < 0 ? -1 : 1);
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  fwd = car.vx * nfx + car.vy * nfy;
  lat = car.vx * nrx + car.vy * nry;
  if (throttle) fwd += cfg.accel * dt;
  if (brake) {
    if (fwd > 8) fwd -= cfg.brake * dt;
    else fwd -= cfg.reverseAccel * dt;
  }
  const drag = car.offTrack ? cfg.offTrackDrag : cfg.drag;
  fwd *= Math.exp(-drag * dt);
  const cap = car.offTrack ? cfg.maxForward * cfg.offTrackSpeedCap : cfg.maxForward;
  fwd = clamp(fwd, -cfg.maxReverse, cap);
  const grip = car.offTrack ? cfg.offTrackGrip : cfg.grip;
  lat *= Math.exp(-grip * dt);
  car.vx = nfx * fwd + nrx * lat;
  car.vy = nfy * fwd + nry * lat;
  car.speed = fwd;
  car.lateralSpeed = lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.skidding = Math.abs(lat) > 55 && Math.abs(fwd) > 110;
  if (car.skidding && car.isPlayer) {
    world.skidMarks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
    if (world.skidMarks.length > 240) world.skidMarks.splice(0, world.skidMarks.length - 240);
  }
}

function collide(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CONFIG.car.length * 0.82;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.5;
          a.vx -= nx * imp;
          a.vy -= ny * imp;
          b.vx += nx * imp;
          b.vy += ny * imp;
        }
      }
    }
  }
}

/** Advance the world by dt seconds. `input` drives the player; null coasts. */
export function updateWorld(world, dt, input) {
  world.events = [];
  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown -= dt;
    const shown = Math.ceil(world.countdown);
    if (shown < world.countShown && shown >= 0) {
      world.countShown = shown;
      world.events.push({ type: 'count', n: shown });
    }
    if (world.countdown <= 0) {
      world.phase = PHASE_RACING;
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
      world.events.push({ type: 'go' });
    }
    return;
  }
  if (world.phase !== PHASE_RACING) return;
  world.raceTime += dt;
  const before = world.positions.indexOf(world.player);
  for (const car of world.cars) {
    if (!car.finished) stepCar(world, car, dt, input);
  }
  collide(world);
  for (const mark of world.skidMarks) mark.life -= dt * 0.25;
  world.skidMarks = world.skidMarks.filter((m) => m.life > 0);
  const order = rankCars(world);
  const after = order.indexOf(world.player);
  if (after < before) world.events.push({ type: 'overtake', position: after + 1 });
  if (world.player.finished) {
    world.phase = PHASE_FINISHED;
    world.results = order.map((car, i) => ({
      position: i + 1,
      name: car.name,
      color: car.color,
      isPlayer: car.isPlayer,
      time: car.finished ? car.finishTime : null,
      bestLap: car.bestLap,
      laps: Math.min(car.lap, CONFIG.race.laps),
    }));
    world.events.push({ type: 'playerFinish', position: after + 1 });
  }
}

/** km/h readout for a car. */
export function kmh(car) {
  return Math.round(Math.abs(car.speed) * CONFIG.race.kmhPerPx);
}

/** Format seconds as M:SS.mmm. */
export function formatTime(t) {
  if (!t && t !== 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
