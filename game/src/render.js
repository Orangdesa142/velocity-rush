// Drawing: the circuit, the cars, the HUD and the title / finish screens, all on
// one canvas. The camera follows the player; the title screen pulls back to show
// the whole circuit at once.

import { CAR, FONT, LAPS, PALETTE, VIEW, WORLD } from './config.js';
import { formatTime, playerKmh, playerPosition, positions, results, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './world.js';
import { pointAt } from './track.js';
import { createRandom } from './random.js';

const TWO_PI = Math.PI * 2;

/** Scatter trees, tyre stacks and a pond around the circuit, deterministically. */
function buildDecor(track) {
  const random = createRandom(20261203);
  const trees = [];
  for (let i = 0; i < 90; i += 1) {
    const idx = Math.floor(random() * track.points.length);
    const p = track.points[idx];
    const side = random() < 0.5 ? -1 : 1;
    const dist = 130 + random() * 260;
    const nx = -Math.sin(track.angles[idx]);
    const ny = Math.cos(track.angles[idx]);
    const x = p[0] + nx * side * dist;
    const y = p[1] + ny * side * dist;
    if (x < 40 || y < 40 || x > WORLD.width - 40 || y > WORLD.height - 40) continue;
    trees.push({ x, y, r: 16 + random() * 14 });
  }
  // Tyre stacks guard the outside of the sharpest bends.
  const stacks = [];
  for (let i = 0; i < track.points.length; i += 6) {
    const a0 = track.angles[(i - 4 + track.points.length) % track.points.length];
    const a1 = track.angles[(i + 4) % track.points.length];
    let bend = a1 - a0;
    while (bend > Math.PI) bend -= TWO_PI;
    while (bend < -Math.PI) bend += TWO_PI;
    if (Math.abs(bend) < 0.32) continue;
    const p = track.points[i];
    const side = bend > 0 ? 1 : -1;
    const nx = -Math.sin(track.angles[i]);
    const ny = Math.cos(track.angles[i]);
    stacks.push({ x: p[0] + nx * side * 92, y: p[1] + ny * side * 92 });
  }
  return { trees, stacks, pond: { x: 1450, y: 900, rx: 220, ry: 130 } };
}

let decorCache = null;
function decor(track) {
  if (!decorCache) decorCache = buildDecor(track);
  return decorCache;
}

/** The camera: centred on the player, looking a little way down the road.
 * `zoom` shrinks the visible world (3.5x on a phone) so the car reads big;
 * the view is clamped tight so it never shows outside the world, and the
 * camera eases toward its target instead of snapping every frame. */
let smoothCam = null;
function cameraFor(state, zoom) {
  const visW = VIEW.width / zoom;
  const visH = VIEW.height / zoom;
  const p = state.player;
  let tx = p.x + Math.cos(p.angle) * p.speed * 0.22;
  let ty = p.y + Math.sin(p.angle) * p.speed * 0.22;
  const minX = visW >= WORLD.width ? WORLD.width / 2 : visW / 2;
  const maxX = visW >= WORLD.width ? WORLD.width / 2 : WORLD.width - visW / 2;
  const minY = visH >= WORLD.height ? WORLD.height / 2 : visH / 2;
  const maxY = visH >= WORLD.height ? WORLD.height / 2 : WORLD.height - visH / 2;
  tx = Math.max(minX, Math.min(maxX, tx));
  ty = Math.max(minY, Math.min(maxY, ty));
  if (!smoothCam || state.screen === SCREEN_COUNTDOWN) {
    smoothCam = { x: tx, y: ty, visW, visH };
  } else {
    smoothCam.x += (tx - smoothCam.x) * 0.15;
    smoothCam.y += (ty - smoothCam.y) * 0.15;
    smoothCam.visW = visW;
    smoothCam.visH = visH;
  }
  return smoothCam;
}

function pathOf(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

function drawTrack(ctx, track) {
  const half = track.halfWidth;
  // Red/white curb band: a wide red stroke, white dashes over it, asphalt over
  // the middle — only a band of alternating colour is left at each edge.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathOf(ctx, track.points);
  ctx.strokeStyle = PALETTE.curbRed;
  ctx.lineWidth = half * 2 + 16;
  ctx.setLineDash([]);
  ctx.stroke();
  pathOf(ctx, track.points);
  ctx.strokeStyle = PALETTE.curbWhite;
  ctx.lineWidth = half * 2 + 16;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  pathOf(ctx, track.points);
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = half * 2;
  ctx.setLineDash([]);
  ctx.stroke();
  // Centre dashes.
  pathOf(ctx, track.points);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start/finish: a checkered band across the track at s = 0.
  const start = pointAt(track, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const rows = 2;
  const cols = 8;
  const w = (half * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-14 + r * 14, -half + c * w, 14, w);
    }
  }
  ctx.restore();
  // The circuit's name, painted on the start straight.
  const paint = pointAt(track, 320);
  ctx.save();
  ctx.translate(paint.x, paint.y);
  ctx.rotate(paint.angle);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `900 44px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VELOCITY RUSH', 0, 0);
  ctx.restore();
}

function drawDecor(ctx, track) {
  const d = decor(track);
  // Pond inside the infield.
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath();
  ctx.ellipse(d.pond.x, d.pond.y, d.pond.rx, d.pond.ry, 0.2, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.ellipse(d.pond.x - 40, d.pond.y - 30, 90, 40, 0.2, 0, TWO_PI);
  ctx.fill();
  // Grandstands along the start straight.
  const stand = (s, side) => {
    const p = pointAt(track, s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    ctx.save();
    ctx.translate(p.x + nx * side * 190, p.y + ny * side * 190);
    ctx.rotate(p.angle);
    ctx.fillStyle = PALETTE.grandstand;
    ctx.fillRect(-150, -34, 300, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(-140 + i * 60, -26, 48, 12);
    // Crowd: speckles of coloured dots on the lower rows, so the stand reads
    // as people watching instead of a flat purple block.
    const crowdCols = ['#ffd93d', '#ff6b5e', '#7ddb7d', '#6cb8ff', '#f5f5f5', '#ff9f43'];
    for (let row = 0; row < 3; row += 1) {
      for (let i = 0; i < 20; i += 1) {
        const hx = ((i * 37 + row * 91 + 7) % 280) - 140;
        ctx.fillStyle = crowdCols[(i + row * 3) % crowdCols.length];
        ctx.beginPath();
        ctx.arc(hx, -6 + row * 11, 3.2, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#5d4a86';
    ctx.fillRect(-150, -34, 300, 10);
    ctx.restore();
  };
  stand(500, -1);
  stand(950, -1);
  stand(700, 1);
  // Tyre stacks.
  for (const s of d.stacks) {
    ctx.fillStyle = PALETTE.tyre;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 13, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#3a3f47';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 6, 0, TWO_PI);
    ctx.fill();
  }
  // Trees.
  for (const t of d.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(t.x + 5, t.y + 6, t.r, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = PALETTE.tree;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeLight;
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, TWO_PI);
    ctx.fill();
  }
}

function drawSkids(ctx, state) {
  ctx.strokeStyle = 'rgba(10,10,12,0.5)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const m of state.skidMarks) {
    ctx.globalAlpha = Math.max(0, m.life) * 0.55;
    ctx.beginPath();
    ctx.moveTo(m.x - Math.cos(m.angle) * 16, m.y - Math.sin(m.angle) * 16);
    ctx.lineTo(m.x + Math.cos(m.angle) * 16, m.y + Math.sin(m.angle) * 16);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, CAR.length * 0.55, CAR.width * 0.62, 0, 0, TWO_PI);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.colour;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
  ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Nose stripe, cockpit, rear wing.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(CAR.length * 0.12, -CAR.width / 2 + 3, CAR.length * 0.3, CAR.width - 6);
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.ellipse(-CAR.length * 0.05, 0, 9, 7, 0, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.fillRect(-CAR.length / 2 - 3, -CAR.width / 2 - 1, 5, CAR.width + 2);
  // Wheels.
  ctx.fillStyle = '#14161a';
  for (const [wx, wy] of [[-14, -13], [12, -13], [-14, 13], [12, 13]]) {
    ctx.fillRect(wx, wy, 10, 5);
  }
  ctx.restore();
  // Name tag above the car.
  ctx.save();
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(car.name, car.x + 1, car.y - CAR.width / 2 - 7);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - CAR.width / 2 - 8);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMinimap(ctx, state, track, x, y, w, h) {
  const xs = track.points.map((p) => p[0]);
  const ys = track.points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const sx = w / (maxX - minX);
  const sy = h / (maxY - minY);
  const s = Math.min(sx, sy) * 0.92;
  const ox = x + (w - (maxX - minX) * s) / 2;
  const oy = y + (h - (maxY - minY) * s) / 2;
  const px = (vx) => ox + (vx - minX) * s;
  const py = (vy) => oy + (vy - minY) * s;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px(track.points[0][0]), py(track.points[0][1]));
  for (let i = 1; i < track.points.length; i += 1) ctx.lineTo(px(track.points[i][0]), py(track.points[i][1]));
  ctx.closePath();
  ctx.strokeStyle = '#9aa0ab';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#e8ebef';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const car of state.cars) {
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car === state.player ? 6 : 4.5, 0, TWO_PI);
    ctx.fill();
    if (car === state.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
}

function drawHud(ctx, state, track, isTouch = false) {
  const player = state.player;
  const pos = playerPosition(state);
  const lap = Math.min(player.lap + 1, LAPS);
  ctx.textBaseline = 'alphabetic';
  // Top-left: position and lap.
  panel(ctx, 16, 14, 208, 92);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 44px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`P${pos}`, 32, 60);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(`/ ${state.cars.length}`, 108, 58);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(`LAP ${lap}/${LAPS}`, 32, 92);
  // Top-centre: race time and best lap.
  panel(ctx, VIEW.width / 2 - 150, 14, 300, 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(formatTime(state.raceTime), VIEW.width / 2, 42);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText(`BEST ${formatTime(player.bestLap || state.bestLap)}`, VIEW.width / 2, 64);
  // Top-right: minimap.
  drawMinimap(ctx, state, track, VIEW.width - 236, 22, 200, 118);
  // Bottom-right: speed. On touch screens the GAS/REM buttons sit at the
  // bottom-right, so the panel is lifted above them.
  const speedLift = isTouch ? 150 : 0;
  panel(ctx, VIEW.width - 216, VIEW.height - 104 - speedLift, 200, 88);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(String(playerKmh(state)), VIEW.width - 96, VIEW.height - 36 - speedLift);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('km/h', VIEW.width - 32, VIEW.height - 36 - speedLift);
  // Speed bar.
  const ratio = Math.min(1, Math.abs(player.speed) / 640);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, VIEW.width - 200, VIEW.height - 26 - speedLift, 168, 8, 4);
  ctx.fill();
  ctx.fillStyle = ratio > 0.85 ? '#e5534b' : PALETTE.gold;
  roundRect(ctx, VIEW.width - 200, VIEW.height - 26 - speedLift, 168 * ratio, 8, 4);
  ctx.fill();
  // Bottom-left: controls hint (keyboard only; touch has buttons instead).
  if (!isTouch) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('W/↑ gas   S/↓ brake   ←/→ steer   mouse: hold to go   P pause   M sound', 18, VIEW.height - 18);
  }
  // Centre message.
  if (state.message) {
    ctx.textAlign = 'center';
    ctx.font = `900 54px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(state.message, VIEW.width / 2 + 3, 208);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(state.message, VIEW.width / 2, 205);
  }
  if (player.wrongWay > 1.2) {
    ctx.textAlign = 'center';
    ctx.font = `900 40px ${FONT}`;
    ctx.fillStyle = '#ff6b5e';
    ctx.fillText('WRONG WAY — TURN AROUND', VIEW.width / 2, 260);
  }
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown - 0.6);
  const label = n > 0 ? String(n) : 'GO!';
  ctx.textAlign = 'center';
  ctx.font = `900 120px ${FONT}`;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(label, VIEW.width / 2 + 4, VIEW.height / 2 + 4);
  ctx.fillStyle = n > 0 ? '#ffffff' : PALETTE.gold;
  ctx.fillText(label, VIEW.width / 2, VIEW.height / 2);
  ctx.font = `700 26px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Get ready…', VIEW.width / 2, VIEW.height / 2 + 60);
}

function drawTitle(ctx, state, track) {
  // The whole circuit, seen from above, with the cars on the grid.
  const scale = Math.min(VIEW.width / (WORLD.width + 80), VIEW.height / (WORLD.height + 80));
  ctx.save();
  ctx.translate((VIEW.width - WORLD.width * scale) / 2, (VIEW.height - WORLD.height * scale) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(-80, -80, WORLD.width + 160, WORLD.height + 160);
  drawTrack(ctx, track);
  for (const car of state.cars) drawCar(ctx, car, car === state.player);
  ctx.restore();
  // Title banner.
  ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 84px ${FONT}`;
  ctx.fillText('VELOCITY RUSH', VIEW.width / 2, 150);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('3 laps. 4 racers. One ring of fire.', VIEW.width / 2, 200);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('Out-drive NOVA, ORBIT and COMET around the Ember Ring circuit.', VIEW.width / 2, 236);
  panel(ctx, VIEW.width / 2 - 330, 300, 660, 150);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText('W / ↑ — accelerate      S / ↓ — brake & reverse', VIEW.width / 2, 340);
  ctx.fillText('← / → — steer      or hold the mouse button to go', VIEW.width / 2, 376);
  ctx.fillText('P — pause      M — sound      R — restart', VIEW.width / 2, 412);
  if (state.bestLap) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`Your best lap: ${formatTime(state.bestLap)}`, VIEW.width / 2, 448);
  }
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 350);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 32px ${FONT}`;
  ctx.fillText('PRESS SPACE OR CLICK TO RACE', VIEW.width / 2, 540);
  ctx.globalAlpha = 1;
}

function drawFinish(ctx, state) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const pos = playerPosition(state);
  const rows = results(state);
  panel(ctx, VIEW.width / 2 - 300, 96, 600, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `P${pos} — RACE OVER`, VIEW.width / 2, 168);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText(`Total ${formatTime(state.player.finishTime)}   •   Best lap ${formatTime(state.player.bestLap)}`, VIEW.width / 2, 202);
  ctx.textAlign = 'left';
  ctx.font = `700 22px ${FONT}`;
  let y = 252;
  for (const row of rows) {
    ctx.fillStyle = row.name === 'YOU' ? PALETTE.gold : PALETTE.text;
    ctx.fillText(`${row.position}.  ${row.name}`, VIEW.width / 2 - 260, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`best ${row.bestLap}`, VIEW.width / 2 + 60, y);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(row.time, VIEW.width / 2 + 260, y);
    ctx.textAlign = 'left';
    y += 40;
  }
  ctx.textAlign = 'center';
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 350);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 26px ${FONT}`;
  ctx.fillText('PRESS R OR CLICK TO RACE AGAIN', VIEW.width / 2, 520);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 56px ${FONT}`;
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('Press P to keep racing', VIEW.width / 2, VIEW.height / 2 + 36);
}

/** Draw one frame. The 1280x720 logical view is scaled and centred on the canvas. */
export function render(ctx, world, scale, offsetX, offsetY, zoom = 1, isTouch = false) {
  const { state, track } = world;
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  if (state.screen === SCREEN_TITLE) {
    drawTitle(ctx, state, track);
    ctx.restore();
    return;
  }

  const cam = cameraFor(state, zoom);
  ctx.save();
  // Zoom the world around the centre of the screen, so the player car stays
  // in the middle and reads big on a phone.
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);
  // Grass with mow stripes, drawn in world coordinates over the whole visible
  // area so the view is covered no matter where the camera sits (drawing them
  // in screen space with world-space camera values left a dark strip of the
  // page background showing at the view's edge).
  const grassLeft = cam.x - cam.visW / 2 - 40;
  const grassTop = cam.y - cam.visH / 2 - 40;
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(grassLeft, grassTop, cam.visW + 80, cam.visH + 80);
  ctx.fillStyle = PALETTE.grassDark;
  const stripe = 120;
  const startStripe = Math.floor(grassTop / stripe) * stripe;
  for (let y = startStripe; y < grassTop + cam.visH + stripe; y += stripe * 2) {
    ctx.fillRect(grassLeft, y, cam.visW + 80, stripe);
  }
  drawDecor(ctx, track);
  drawTrack(ctx, track);
  drawSkids(ctx, state);
  // Cars furthest back first, so nearer ones draw over them.
  const ordered = positions(state).slice().reverse();
  for (const car of ordered) drawCar(ctx, car, car === state.player);
  ctx.restore();

  drawHud(ctx, state, track, isTouch);
  if (state.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, state);
  if (state.screen === SCREEN_FINISH) drawFinish(ctx, state);
  if (state.screen === SCREEN_PAUSED) drawPaused(ctx);
  ctx.restore();
}
