// The circuit: a closed loop built from control points, smoothed into a dense
// polyline with a Catmull-Rom spline. Everything about a lap — distance along the
// track, checkpoints, the start line — is measured on that polyline.

import { TRACK_HALF } from './config.js';

/**
 * Control points of the "Ember Ring" circuit, in world units. The start/finish
 * straight is the bottom edge, from point 0 toward point 1.
 */
export const CONTROL_POINTS = [
  [420, 1330], [900, 1410], [1500, 1390], [2030, 1310], [2340, 1130],
  [2400, 800], [2260, 500], [1900, 380], [1500, 430], [1150, 330],
  [800, 390], [460, 560], [300, 860], [360, 1150],
];

/** How many samples each spline segment is cut into. */
const SAMPLES_PER_SEGMENT = 10;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the dense centreline: points, per-point angle, and cumulative distance. */
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = points.length;
  const cum = new Float64Array(count + 1);
  const angles = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    angles[i] = Math.atan2(dy, dx);
    cum[i + 1] = cum[i] + Math.hypot(dx, dy);
  }
  const length = cum[count];
  // Checkpoints at a quarter, half and three quarters of a lap.
  const checkpoints = [0.25, 0.5, 0.75].map((f) => f * length);
  return { points, angles, cum, length, checkpoints, halfWidth: TRACK_HALF };
}

/** Distance from `s` forward along the track to `target`, wrapping around a lap. */
export function forwardDistance(track, s, target) {
  let d = target - s;
  if (d < 0) d += track.length;
  return d;
}

/** The centreline point `distance` ahead of `s` (wrapping), plus its angle. */
export function pointAt(track, s, ahead = 0) {
  let d = s + ahead;
  d = ((d % track.length) + track.length) % track.length;
  const { cum, points, angles } = track;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const p = points[i];
  return { x: p[0], y: p[1], angle: angles[i], index: i };
}

/**
 * Where a car at (x, y) sits on the track: distance along the centreline, signed
 * distance from it, and the centreline angle there. `hint` is the segment index the
 * car was nearest last step, so the search stays local and cheap.
 */
export function projectOntoTrack(track, x, y, hint = 0) {
  const { points, cum, angles } = track;
  const count = points.length;
  let best = -1;
  let bestDist = Infinity;
  let bestS = 0;
  let bestLateral = 0;
  // Search a window around the hint; the car cannot jump far in one step.
  for (let k = -40; k <= 40; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const a = points[i];
    const b = points[(i + 1) % count];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const len2 = abx * abx + aby * aby;
    let t = len2 === 0 ? 0 : ((x - a[0]) * abx + (y - a[1]) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a[0] + abx * t;
    const py = a[1] + aby * t;
    const dx = x - px;
    const dy = y - py;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
      bestS = cum[i] + t * Math.sqrt(len2);
      // Lateral: positive to the left of the direction of travel.
      const ang = angles[i];
      bestLateral = -dx * Math.sin(ang) + dy * Math.cos(ang);
    }
  }
  return { s: bestS, lateral: bestLateral, angle: angles[best], index: best, offTrack: Math.abs(bestLateral) > track.halfWidth };
}

/** Grid slots: two columns just behind the start line, in start order. */
export function gridSlots(track) {
  const slots = [];
  for (let i = 0; i < 4; i += 1) {
    const back = 70 + Math.floor(i / 2) * 90;
    const side = i % 2 === 0 ? -30 : 30;
    const p = pointAt(track, track.length - back);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    slots.push({ x: p.x + nx * side, y: p.y + ny * side, angle: p.angle });
  }
  return slots;
}
