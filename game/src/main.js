// Velocity Rush — the entry point. Wires input, audio, the fixed-step simulation
// and the renderer together, and stages the screenshot scenes when the page is
// opened with ?shot=start|play|battle|end&seed=N.

import { STEP, VIEW, ZOOM } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import {
  autopilot, createWorld, playerKmh, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED,
  SCREEN_RACE, SCREEN_TITLE, startRace, stepWorld, EVENT_BUMP, EVENT_FINISH,
  EVENT_LAP,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');
const shotMode = shot === 'start' || shot === 'play' || shot === 'battle' || shot === 'end';

const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();

// Touch mode: on-screen buttons + zoomed-in camera on coarse pointers or
// narrow screens; desktop keeps the full 1280x720 view and keyboard/mouse.
function computeTouchMode() {
  return window.matchMedia('(pointer: coarse)').matches
    || window.innerWidth < ZOOM.smallScreenCssWidth;
}
let isTouch = computeTouchMode();
let zoom = isTouch ? ZOOM.small : ZOOM.desktop;
function applyTouchMode() {
  isTouch = computeTouchMode();
  zoom = isTouch ? ZOOM.small : ZOOM.desktop;
  document.body.classList.toggle('touch', isTouch);
}
applyTouchMode();
for (const btn of document.querySelectorAll('#touch-ui [data-touch]')) {
  const name = btn.getAttribute('data-touch');
  const set = (down) => (e) => { e.preventDefault(); input.setTouch(name, down); };
  btn.addEventListener('pointerdown', set(true));
  btn.addEventListener('pointerup', set(false));
  btn.addEventListener('pointercancel', set(false));
  btn.addEventListener('pointerleave', set(false));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
// Debug handle for automated tests (?debug): lets a test read the world and
// drive the player with the same autopilot the rivals use.
if (params.get('debug')) {
  window.__vr = { world, input, autopilot };
}

let screen = SCREEN_TITLE;
let lastCount = 4;
let paused = false;
let pausedFrom = SCREEN_RACE;

if (shotMode) {
  screen = stageShot(shot, world);
  world.state.screen = screen;
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  return dpr;
}
let dpr = resize();
window.addEventListener('resize', () => { dpr = resize(); applyTouchMode(); });

/** Read the player's control from keys and mouse for this step. */
function playerControl() {
  const carScreenX = VIEW.width / 2;
  return {
    steer: input.steer(carScreenX),
    throttle: input.throttle ? 1 : 0,
    brake: input.brake ? 1 : 0,
  };
}

function announce() {
  const s = world.state;
  statusEl.textContent = `Velocity Rush. Lap ${Math.min(s.player.lap + 1, 3)} of 3, `
    + `${playerKmh(s)} km/h, ${s.raceTime.toFixed(1)} seconds.`;
}

let last = performance.now();
let acc = 0;
let announceTimer = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  const offsetX = (canvas.width - VIEW.width * scale) / 2;
  const offsetY = (canvas.height - VIEW.height * scale) / 2;

  if (!shotMode) {
    if (input.mutePressed) audio.toggleMute();
    audio.unlock();

    if (input.pausePressed && (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN)) {
      paused = !paused;
      if (paused) {
        pausedFrom = screen;
        screen = SCREEN_PAUSED;
      } else {
        screen = pausedFrom;
      }
      world.state.screen = screen;
    }
    if (screen === SCREEN_TITLE && (input.confirmPressed || input.clicked)) {
      audio.unlock();
      startRace(world);
      screen = SCREEN_COUNTDOWN;
      lastCount = 4;
    } else if (screen === SCREEN_FINISH && (input.restartPressed || input.confirmPressed || input.clicked)) {
      startRace(world);
      screen = SCREEN_COUNTDOWN;
      lastCount = 4;
    } else if (screen === SCREEN_RACE && input.restartPressed) {
      startRace(world);
      screen = SCREEN_COUNTDOWN;
      lastCount = 4;
    }

    if (!paused && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        const events = stepWorld(world, STEP, playerControl());
        if (events & EVENT_LAP) audio.lapChime();
        if (events & EVENT_BUMP) audio.bump();
        if (events & EVENT_FINISH) audio.finishFanfare();
        screen = world.state.screen;
      }
      // Countdown beeps, one per number.
      if (screen === SCREEN_COUNTDOWN) {
        const n = Math.ceil(world.state.countdown - 0.6);
        if (n !== lastCount && n >= 0) {
          lastCount = n;
          audio.countBeep(n === 0);
        }
      } else {
        lastCount = 4;
      }
      const p = world.state.player;
      audio.engine(Math.min(1, Math.abs(p.speed) / 640), input.throttle, p.sliding);
    }
    announceTimer += dt;
    if (announceTimer > 1) {
      announceTimer = 0;
      announce();
    }
    input.endFrame();
  }

  render(ctx, world, scale, offsetX, offsetY, zoom, isTouch);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
