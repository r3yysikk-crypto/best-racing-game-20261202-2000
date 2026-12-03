// Canvas 2D rendering: the circuit, the cars, the HUD, the minimap and every
// screen. The whole 1600x1000 world fits one view, so a single screenshot
// always shows the full track, every car and the race state.
import { CONFIG } from './config.js';
import { formatTime, kmh } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_FINISH = 'finish';

function pathFromPoints(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function offsetPoints(pts, dist) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    out.push([pts[i][0] + (-dy / len) * dist, pts[i][1] + (dx / len) * dist]);
  }
  return out;
}

function drawTrack(ctx, world) {
  const { track } = world;
  const pts = track.points;
  const hw = track.halfWidth;

  // Asphalt: dark border, then the road.
  pathFromPoints(ctx, pts);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#23262d';
  ctx.lineWidth = hw * 2 + 10;
  ctx.stroke();
  ctx.strokeStyle = '#454a55';
  ctx.lineWidth = hw * 2;
  ctx.stroke();

  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Edge lines.
  for (const side of [-1, 1]) {
    pathFromPoints(ctx, offsetPoints(pts, side * (hw - 4)));
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Red/white curbs on the corners: where the road turns hard, alternate
  // blocks along both edges.
  const n = pts.length;
  const curbL = offsetPoints(pts, -(hw + 2));
  const curbR = offsetPoints(pts, hw + 2);
  for (let i = 0; i < n; i += 1) {
    const a1 = Math.atan2(pts[(i + 1) % n][1] - pts[i][1], pts[(i + 1) % n][0] - pts[i][0]);
    const a0 = Math.atan2(pts[i][1] - pts[(i - 1 + n) % n][1], pts[i][0] - pts[(i - 1 + n) % n][0]);
    let turn = a1 - a0;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    if (Math.abs(turn) < 0.028) continue;
    const red = Math.floor(i / 3) % 2 === 0;
    for (const off of [curbL[i], curbR[i]]) {
      ctx.fillStyle = red ? '#e5484d' : '#f5f5f5';
      ctx.beginPath();
      ctx.arc(off[0], off[1], 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Start/finish: a checkered band across the road at progress 0.
  const start = track.pointAt(0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const rows = 2;
  const cols = 8;
  const cellW = (hw * 2) / cols;
  const cellH = 12;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-hw + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 17, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-15, -8, 30, 16, 5);
  ctx.fill();
  ctx.stroke();
  // Nose + spoiler.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(9, -8, 6, 16);
  ctx.fillStyle = car.color;
  ctx.fillRect(-17, -9, 4, 18);
  // Cockpit.
  ctx.fillStyle = '#1b2432';
  ctx.beginPath();
  ctx.roundRect(-4, -5, 9, 10, 3);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#111';
  for (const [wx, wy] of [[-9, -9], [8, -9], [-9, 8], [8, 8]]) {
    ctx.fillRect(wx - 2, wy - 1.5, 5, 3);
  }
  ctx.restore();
  if (isPlayer) {
    // Marker above the player's car so it is easy to spot.
    ctx.save();
    ctx.translate(car.x, car.y - 24);
    ctx.fillStyle = '#ffd60a';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-6, -3);
    ctx.lineTo(6, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawMinimap(ctx, world, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  const pts = world.track.points;
  const sx = w / CONFIG.worldWidth;
  const sy = h / CONFIG.worldHeight;
  ctx.beginPath();
  ctx.moveTo(x + pts[0][0] * sx, y + pts[0][1] * sy);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(x + pts[i][0] * sx, y + pts[i][1] * sy);
  ctx.closePath();
  ctx.strokeStyle = '#9aa3b2';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.color;
    ctx.strokeStyle = car.isPlayer ? '#fff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = car.isPlayer ? 2 : 1;
    ctx.beginPath();
    ctx.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,20,0.66)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function drawHUD(ctx, world, cw, ch, view) {
  const player = world.player;
  const pos = world.positions.indexOf(player) + 1;
  const lap = Math.min(player.lap + 1, CONFIG.race.laps);
  const suffix = pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th';

  // Top centre: lap + race time.
  panel(ctx, cw / 2 - 110, 14, 220, 64);
  text(ctx, `LAP ${lap}/${CONFIG.race.laps}`, cw / 2, 44, 26, '#fff', 'center');
  text(ctx, formatTime(world.raceTime), cw / 2, 68, 16, '#c8d0dc', 'center');

  // Top left: position.
  panel(ctx, 14, 14, 150, 64);
  text(ctx, `P${pos}`, 30, 52, 30, '#ffd60a', 'left');
  text(ctx, `${pos}${suffix} / ${world.cars.length}`, 84, 52, 18, '#fff', 'left');

  // Top right: minimap.
  drawMinimap(ctx, world, cw - 244, 14, 230, 144);

  // Bottom right: speed.
  panel(ctx, cw - 194, ch - 92, 180, 78);
  text(ctx, String(kmh(player)), cw - 104, ch - 34, 44, '#fff', 'center');
  text(ctx, 'km/h', cw - 104, ch - 16, 13, '#c8d0dc', 'center');

  // Bottom left: best lap.
  panel(ctx, 14, ch - 92, 210, 78);
  text(ctx, 'BEST LAP', 28, ch - 64, 13, '#c8d0dc', 'left');
  text(ctx, player.bestLap ? formatTime(player.bestLap) : '--:--.---', 28, ch - 34, 22, '#fff', 'left');
  if (player.lapTimes.length > 0) {
    text(ctx, `LAST ${formatTime(player.lapTimes[player.lapTimes.length - 1])}`, 28, ch - 16, 13, '#c8d0dc', 'left');
  }

  // Centre messages.
  if (world.phase === 'countdown') {
    const n = Math.ceil(world.countdown);
    text(ctx, n > 0 ? String(n) : 'GO!', cw / 2, ch / 2 + 40, 110, n > 0 ? '#ffd60a' : '#3ddc84', 'center');
  }
  if (player.wrongWay > 0.5 && world.phase === 'racing') {
    text(ctx, 'WRONG WAY', cw / 2, ch / 2 - 120, 44, '#ff5a5a', 'center');
  }
  if (player.lap === CONFIG.race.laps - 1 && world.phase === 'racing') {
    text(ctx, 'FINAL LAP', cw / 2, 108, 24, '#ffd60a', 'center');
  }
  void view;
}

function drawTitle(ctx, world, cw, ch) {
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(0, 0, cw, ch);
  text(ctx, 'EMBER CIRCUIT GP', cw / 2, ch / 2 - 110, 64, '#ffd60a', 'center');
  text(ctx, 'Three laps. Four cars. One sunset circuit.', cw / 2, ch / 2 - 70, 20, '#fff', 'center');
  text(ctx, 'Arrows / WASD — drive   •   Mouse — steer   •   P — pause   •   M — sound', cw / 2, ch / 2 - 30, 16, '#c8d0dc', 'center');
  text(ctx, 'PRESS ENTER OR CLICK TO RACE', cw / 2, ch / 2 + 20, 22, '#fff', 'center');
  text(ctx, `Best lap: ${world.player.bestLap ? formatTime(world.player.bestLap) : '--:--.---'}`, cw / 2, ch / 2 + 56, 15, '#c8d0dc', 'center');
}

function drawFinish(ctx, world, cw, ch) {
  ctx.fillStyle = 'rgba(8,12,18,0.68)';
  ctx.fillRect(0, 0, cw, ch);
  const results = world.results || [];
  const me = results.find((r) => r.isPlayer);
  text(ctx, me && me.position === 1 ? 'YOU WIN!' : `P${me ? me.position : '?'} — RACE OVER`, cw / 2, ch / 2 - 150, 52, '#ffd60a', 'center');
  const x = cw / 2 - 260;
  let y = ch / 2 - 96;
  panel(ctx, x, y - 34, 520, 40 + results.length * 34 + 16);
  text(ctx, 'POS', x + 24, y, 15, '#c8d0dc', 'left');
  text(ctx, 'DRIVER', x + 100, y, 15, '#c8d0dc', 'left');
  text(ctx, 'BEST LAP', x + 300, y, 15, '#c8d0dc', 'left');
  text(ctx, 'TIME', x + 420, y, 15, '#c8d0dc', 'left');
  y += 34;
  for (const r of results) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x + 24, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, String(r.position), x + 44, y, 18, '#fff', 'left');
    text(ctx, r.isPlayer ? `${r.name} ★` : r.name, x + 100, y, 18, r.isPlayer ? '#ffd60a' : '#fff', 'left');
    text(ctx, r.bestLap ? formatTime(r.bestLap) : '--:--.---', x + 300, y, 16, '#fff', 'left');
    text(ctx, r.time ? formatTime(r.time) : 'DNF', x + 420, y, 16, '#fff', 'left');
    y += 34;
  }
  text(ctx, 'PRESS R TO RACE AGAIN', cw / 2, y + 44, 20, '#fff', 'center');
}

function drawPaused(ctx, cw, ch) {
  ctx.fillStyle = 'rgba(8,12,18,0.6)';
  ctx.fillRect(0, 0, cw, ch);
  text(ctx, 'PAUSED', cw / 2, ch / 2, 56, '#fff', 'center');
  text(ctx, 'P / Esc — resume    R — restart', cw / 2, ch / 2 + 40, 18, '#c8d0dc', 'center');
}

/** Full frame: world in its view transform, then the HUD and the screen overlay. */
export function render(ctx, world, screen, cw, ch, paused) {
  const scale = Math.min(cw / CONFIG.worldWidth, ch / CONFIG.worldHeight);
  const ox = (cw - CONFIG.worldWidth * scale) / 2;
  const oy = (ch - CONFIG.worldHeight * scale) / 2;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#0b0f14';
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  // Grass with mow stripes.
  ctx.fillStyle = '#3f7a37';
  ctx.fillRect(0, 0, CONFIG.worldWidth, CONFIG.worldHeight);
  ctx.fillStyle = '#3a7034';
  for (let y = 0; y < CONFIG.worldHeight; y += 120) {
    ctx.fillRect(0, y, CONFIG.worldWidth, 60);
  }
  // Trees and tyre stacks.
  for (const t of world.decor.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(t.x + 3, t.y + 4, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c5d27';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3c7a35';
    ctx.beginPath();
    ctx.arc(t.x - 3, t.y - 3, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of world.decor.stacks) {
    ctx.fillStyle = '#15181d';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a6270';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  drawTrack(ctx, world);
  // Skid marks.
  ctx.strokeStyle = 'rgba(15,15,18,0.4)';
  ctx.lineWidth = 4;
  for (const m of world.skidMarks) {
    ctx.globalAlpha = m.life * 0.8;
    ctx.beginPath();
    ctx.moveTo(m.x - Math.cos(m.angle) * 10, m.y - Math.sin(m.angle) * 10);
    ctx.lineTo(m.x + Math.cos(m.angle) * 10, m.y + Math.sin(m.angle) * 10);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const car of world.cars) drawCar(ctx, car, car.isPlayer);
  ctx.restore();

  if (screen !== SCREEN_TITLE) drawHUD(ctx, world, cw, ch, { scale, ox, oy });
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, cw, ch);
  if (screen === SCREEN_FINISH) drawFinish(ctx, world, cw, ch);
  if (paused) drawPaused(ctx, cw, ch);
}
