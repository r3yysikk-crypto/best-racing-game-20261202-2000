// The circuit: a closed Catmull-Rom spline through the control points, sampled
// into a dense centreline. Everything about position on track — lap progress,
// distance from the racing line, the racing line itself — comes from here.
import { CONFIG } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed spline into `count` evenly spaced (by parameter) points. */
export function sampleCentreline(points, count) {
  const n = points.length;
  const out = [];
  const base = Math.floor(count / n);
  let extra = count - base * n;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const steps = Math.max(1, base + (extra > 0 ? 1 : 0));
    if (extra > 0) extra -= 1;
    for (let s = 0; s < steps; s += 1) {
      out.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  return out;
}

/**
 * Build the track: the centreline, cumulative length, and a lookup that turns
 * a world position into (progress 0..1 around the lap, lateral offset in px,
 * distance to the centreline). Progress is measured along the centreline.
 */
export function buildTrack() {
  const pts = sampleCentreline(CONFIG.trackPoints, CONFIG.trackSamples);
  const n = pts.length;
  const cum = new Array(n + 1);
  cum[0] = 0;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[n];

  // Coarse grid so the nearest-segment lookup stays cheap: buckets of 80 px.
  const cell = 80;
  const cols = Math.ceil(CONFIG.worldWidth / cell);
  const rows = Math.ceil(CONFIG.worldHeight / cell);
  const grid = new Array(cols * rows);
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pts[i];
    const cx = Math.max(0, Math.min(cols - 1, Math.floor(x / cell)));
    const cy = Math.max(0, Math.min(rows - 1, Math.floor(y / cell)));
    const key = cy * cols + cx;
    if (!grid[key]) grid[key] = [];
    grid[key].push(i);
  }

  function nearest(x, y) {
    const cx = Math.max(0, Math.min(cols - 1, Math.floor(x / cell)));
    const cy = Math.max(0, Math.min(rows - 1, Math.floor(y / cell)));
    let best = -1;
    let bestD = Infinity;
    for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
      for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
        if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
        const bucket = grid[gy * cols + gx];
        if (!bucket) continue;
        for (const i of bucket) {
          const dx = pts[i][0] - x;
          const dy = pts[i][1] - y;
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }
    if (best === -1) {
      // Far outside the grid (should not happen): fall back to a full scan.
      for (let i = 0; i < n; i += 1) {
        const dx = pts[i][0] - x;
        const dy = pts[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return best;
  }

  /** Point + tangent at progress `p` (0..1), with optional lateral offset. */
  function pointAt(p, lateral = 0) {
    const wrapped = ((p % 1) + 1) % 1;
    const target = wrapped * length;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const segLen = cum[i + 1] - cum[i] || 1;
    const t = (target - cum[i]) / segLen;
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    return { x: x + nx * lateral, y: y + ny * lateral, angle: Math.atan2(dy, dx) };
  }

  /** Curvature ahead of progress `p`: the turn angle over the next `dist` px. */
  function turnAhead(p, dist) {
    const a = pointAt(p).angle;
    const b = pointAt(p + dist / length).angle;
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  return {
    points: pts,
    length,
    halfWidth: CONFIG.trackHalfWidth,
    /** Progress (0..1), lateral offset (px, + is left of travel) and distance to the line. */
    locate(x, y) {
      const i = nearest(x, y);
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const abLen2 = abx * abx + aby * aby || 1;
      let t = ((x - a[0]) * abx + (y - a[1]) * aby) / abLen2;
      t = Math.max(0, Math.min(1, t));
      const px = a[0] + abx * t;
      const py = a[1] + aby * t;
      const dx = x - px;
      const dy = y - py;
      const dist = Math.hypot(dx, dy);
      const len = Math.sqrt(abLen2);
      // Lateral sign: cross product of travel direction and offset.
      const lateral = (abx * dy - aby * dx) / len;
      const progress = (cum[i] + t * len) / length;
      return { progress, lateral, dist };
    },
    pointAt,
    turnAhead,
    startPose() {
      // Start/finish is at progress 0: the grid slots sit just behind it.
      const p = pointAt(0.002);
      return { x: p.x, y: p.y, angle: p.angle };
    },
  };
}
