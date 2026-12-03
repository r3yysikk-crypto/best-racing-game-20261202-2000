// Headless tests for the race logic: the world runs under node:test with no
// DOM and no canvas, driven by scripted input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../game/src/config.js';
import { buildTrack } from '../game/src/track.js';
import { PHASE_FINISHED, PHASE_RACING, createWorld, startRun, updateWorld } from '../game/src/world.js';

const STEP = 1 / 60;

function autopilot(world) {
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

function drive(world, seconds, inputFn = autopilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    updateWorld(world, STEP, inputFn(world));
    if (world.phase === PHASE_FINISHED) break;
  }
}

test('track is a closed loop with a positive length', () => {
  const track = buildTrack();
  assert.ok(track.length > 3000, `length ${track.length}`);
  const a = track.pointAt(0);
  const b = track.pointAt(1);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, 'pointAt wraps');
  assert.equal(track.points.length, CONFIG.trackSamples);
});

test('locate() progress grows along the centreline', () => {
  const track = buildTrack();
  let prev = 0;
  let wraps = 0;
  const indices = [];
  for (let i = 0; i < track.points.length; i += 7) indices.push(i);
  indices.push(track.points.length - 1, 0);
  for (const i of indices) {
    const [x, y] = track.points[i];
    const loc = track.locate(x, y);
    assert.ok(loc.dist < 2, `on-line dist ${loc.dist}`);
    if (loc.progress < prev - 0.5) wraps += 1;
    if (loc.progress > prev + 0.5) assert.fail('progress jumped forward');
    prev = loc.progress;
  }
  assert.equal(wraps, 1, 'exactly one wrap around the loop');
});

test('startRun resets the race to the countdown', () => {
  const world = createWorld(7);
  startRun(world);
  assert.equal(world.phase, 'countdown');
  assert.equal(world.player.lap, 0);
  assert.ok(world.player.total < 0, 'grid sits behind the line');
  assert.equal(world.raceTime, 0);
  assert.equal(world.cars.length, 4);
});

test('6000 frames of autopilot: no NaN, cars in bounds, player finishes', () => {
  const world = createWorld(7);
  startRun(world);
  world.phase = PHASE_RACING;
  drive(world, 240);
  assert.equal(world.phase, PHASE_FINISHED, 'player finished 3 laps');
  assert.ok(world.player.finishTime > 30 && world.player.finishTime < 240, `finish ${world.player.finishTime}`);
  for (const car of world.cars) {
    for (const v of [car.x, car.y, car.vx, car.vy, car.speed, car.total]) {
      assert.ok(Number.isFinite(v), `${car.name} has a non-finite value`);
    }
    assert.ok(car.x > -50 && car.x < CONFIG.worldWidth + 50, `${car.name} x in bounds`);
    assert.ok(car.y > -50 && car.y < CONFIG.worldHeight + 50, `${car.name} y in bounds`);
  }
  const positions = world.positions.map((c) => c.name).sort();
  assert.deepEqual(positions, ['NOVA', 'ORIN', 'VEX', 'YOU']);
  assert.ok(world.player.lapTimes.length === 3, `3 lap times, got ${world.player.lapTimes.length}`);
  assert.ok(world.player.bestLap > 0, 'best lap recorded');
});

test('same seed + same inputs is deterministic', () => {
  const a = createWorld(7);
  const b = createWorld(7);
  startRun(a);
  startRun(b);
  a.phase = PHASE_RACING;
  b.phase = PHASE_RACING;
  for (let i = 0; i < 3600; i += 1) {
    updateWorld(a, STEP, autopilot(a));
    updateWorld(b, STEP, autopilot(b));
  }
  for (let i = 0; i < a.cars.length; i += 1) {
    assert.equal(a.cars[i].x, b.cars[i].x, `car ${i} x`);
    assert.equal(a.cars[i].y, b.cars[i].y, `car ${i} y`);
    assert.equal(a.cars[i].total, b.cars[i].total, `car ${i} total`);
  }
});

test('off-track cars are slow and flagged', () => {
  const world = createWorld(7);
  startRun(world);
  world.phase = PHASE_RACING;
  const p = world.player;
  // Park the player in the middle of the infield, far from the road.
  p.x = 800;
  p.y = 650;
  p.vx = 200;
  p.vy = 0;
  p.angle = 0;
  const loc = world.track.locate(p.x, p.y);
  assert.ok(loc.dist > world.track.halfWidth, 'infield is off track');
  for (let i = 0; i < 240; i += 1) {
    updateWorld(world, STEP, { up: true, down: false, left: false, right: false });
  }
  assert.equal(p.offTrack, true);
  assert.ok(Math.abs(p.speed) < CONFIG.car.maxForward * 0.6, `off-track speed capped: ${p.speed}`);
});

test('an idle car never moves before the green light', () => {
  const world = createWorld(7);
  startRun(world);
  const x0 = world.player.x;
  const y0 = world.player.y;
  for (let i = 0; i < 180; i += 1) {
    updateWorld(world, STEP, { up: true, down: false, left: false, right: false });
  }
  assert.equal(world.player.x, x0);
  assert.equal(world.player.y, y0);
});
