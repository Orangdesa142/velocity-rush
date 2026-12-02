// The race itself: car physics, the three AI rivals, lap counting, positions and
// the race clock. The world steps at a fixed 1/60s and knows nothing about drawing.

import {
  BEST_KEY, CAR, CAR_SPEED, DRIVERS, KMH, LAPS, OFF_TRACK, STEER,
} from './config.js';
import { buildTrack, forwardDistance, gridSlots, pointAt, projectOntoTrack } from './track.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';
export const SCREEN_PAUSED = 'paused';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;

/** A fresh car on the grid. */
function makeCar(driver, slot) {
  return {
    name: driver.name,
    colour: driver.colour,
    skill: driver.skill,
    x: slot.x,
    y: slot.y,
    angle: slot.angle,
    speed: 0,
    steer: 0,
    s: 0,
    lateral: 0,
    segIndex: 0,
    lap: 0,
    nextCheckpoint: 0,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    bestLap: 0,
    lastLap: 0,
    wrongWay: 0,
    offTrack: false,
    sliding: false,
    aiOffset: 0,
    aiLookahead: 0,
  };
}

/** A new world: the track, four cars on the grid, and a fresh race clock. */
export function createWorld(seed = 1) {
  const track = buildTrack();
  const random = createRandom(seed);
  const slots = gridSlots(track);
  const cars = DRIVERS.map((driver, i) => makeCar(driver, slots[i]));
  // Rivals hold their own line and look a little further ahead than the player.
  cars.forEach((car, i) => {
    car.aiOffset = i === 0 ? 0 : (random() - 0.5) * 56;
    car.aiLookahead = 110 + random() * 60;
  });
  const state = {
    screen: SCREEN_TITLE,
    cars,
    player: cars[0],
    raceTime: 0,
    countdown: 0,
    message: '',
    messageUntil: 0,
    bestLap: readBestLap(),
    skidMarks: [],
    seed,
  };
  const world = { state, track, random };
  resetPositions(world);
  return world;
}

function readBestLap() {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveBestLap(seconds) {
  try {
    localStorage.setItem(BEST_KEY, String(seconds));
  } catch {
    // Private mode or no storage: the best lap just does not persist.
  }
}

/** Place every car back on the grid and reset the race clock. */
export function resetPositions(world) {
  const { state, track } = world;
  const slots = gridSlots(track);
  state.cars.forEach((car, i) => {
    const slot = slots[i];
    car.x = slot.x;
    car.y = slot.y;
    car.angle = slot.angle;
    car.speed = 0;
    car.steer = 0;
    car.lap = 0;
    car.nextCheckpoint = 0;
    car.finished = false;
    car.finishTime = 0;
    car.lapStart = 0;
    car.bestLap = 0;
    car.lastLap = 0;
    car.wrongWay = 0;
    const proj = projectOntoTrack(track, car.x, car.y, 0);
    car.s = proj.s;
    car.segIndex = proj.index;
    car.totalProgress = proj.s;
  });
  state.raceTime = 0;
  state.countdown = 3.6;
  state.message = '';
  state.messageUntil = 0;
  state.skidMarks = [];
}

/** Start the countdown from the title screen. */
export function startRace(world) {
  resetPositions(world);
  world.state.screen = SCREEN_COUNTDOWN;
}

/** Rank cars: finished first by time, then by total progress. */
export function positions(state) {
  return [...state.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.totalProgress - a.totalProgress;
  });
}

export function playerPosition(state) {
  return positions(state).indexOf(state.player) + 1;
}

/** The lap time as m:ss.mmm, or — when there is none yet. */
export function formatTime(seconds) {
  if (!seconds || !Number.isFinite(seconds)) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** The player's speed in km/h. */
export function playerKmh(state) {
  return Math.round(Math.abs(state.player.speed) * KMH);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Steer one car toward a point on the track ahead of it, at a target speed.
 * Returns { steer, throttle, brake } in -1..1, the same shape the player gives.
 */
function driveToward(car, track, ahead, targetSpeed, lateralOffset = 0) {
  const p = pointAt(track, car.s, ahead);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const tx = p.x + nx * lateralOffset;
  const ty = p.y + ny * lateralOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  return {
    steer,
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 40 ? 1 : 0,
  };
}

/** How fast the track ahead allows: slow for the bend coming up. */
function cornerSpeed(car, track) {
  const near = pointAt(track, car.s, 90).angle;
  const far = pointAt(track, car.s, 220).angle;
  const bend = Math.abs(wrapAngle(far - near));
  return CAR_SPEED.max * (1 - Math.min(0.62, bend * 0.9));
}

/** The autopilot that drives the player's car in the screenshot scenes. */
export function autopilot(world) {
  const { state, track } = world;
  const car = state.player;
  const target = cornerSpeed(car, track);
  return driveToward(car, track, 150 + car.speed * 0.3, target, 0);
}

/**
 * Move one car one step. `control` is { steer, throttle, brake } (each -1..1 or
 * 0/1); `dt` is the fixed step. Returns true when the car bumped another car.
 */
function stepCar(car, control, track, dt, allCars) {
  const proj = projectOntoTrack(track, car.x, car.y, car.segIndex);
  car.s = proj.s;
  car.segIndex = proj.index;
  car.lateral = proj.lateral;
  car.offTrack = proj.offTrack;

  const speedAbs = Math.abs(car.speed);
  const grip = car.offTrack ? OFF_TRACK.accel : 1;
  const maxSpeed = CAR_SPEED.max * (car.offTrack ? OFF_TRACK.maxSpeed : 1) * (car.skill ?? 1);
  // Steering bites less when barely moving and less again at full speed.
  const steerAuthority = STEER.lowSpeed + (1 - STEER.lowSpeed) * Math.min(1, speedAbs / 260)
    * (1 - STEER.highSpeed * Math.min(1, speedAbs / CAR_SPEED.max));
  const targetSteer = control.steer * STEER.max * steerAuthority * Math.sign(car.speed || 1);
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  car.angle += car.steer * dt * (car.speed >= 0 ? 1 : -1);
  car.sliding = Math.abs(car.steer) > 1.9 && speedAbs > 300;

  if (control.throttle) car.speed += CAR_SPEED.accel * grip * dt * control.throttle;
  if (control.brake) {
    car.speed -= (car.speed > 0 ? CAR_SPEED.brake : CAR_SPEED.accel * 0.7) * dt;
    if (car.speed < -CAR_SPEED.reverse) car.speed = -CAR_SPEED.reverse;
  }
  const drag = CAR_SPEED.drag * (car.offTrack ? OFF_TRACK.drag : 1);
  car.speed -= car.speed * drag * dt;
  if (car.speed > maxSpeed) car.speed = maxSpeed;
  if (Math.abs(car.speed) < 4 && !control.throttle && !control.brake) car.speed = 0;

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Soft car-to-car collision: push apart and trade a little speed.
  let bumped = false;
  for (const other of allCars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    const min = CAR.length * 0.82;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      car.x -= ux * push;
      car.y -= uy * push;
      other.x += ux * push;
      other.y += uy * push;
      const avg = (car.speed + other.speed) / 2;
      car.speed = avg * 0.99;
      other.speed = avg * 0.99;
      bumped = true;
    }
  }
  return bumped;
}

/** Advance one car's lap counting after it moved. Returns an event bit. */
function stepLap(car, track, raceTime, isPlayer) {
  const prevS = car.s;
  const proj = projectOntoTrack(track, car.x, car.y, car.segIndex);
  const ds = proj.s - prevS;
  car.s = proj.s;
  car.segIndex = proj.index;
  // Wrong way: the car is moving backwards along the track.
  if (ds < -track.length * 0.5) {
    // Wrapped forward across the start line.
  } else if (ds < -2) {
    car.wrongWay += 1 / 60;
  } else {
    car.wrongWay = 0;
  }
  car.totalProgress = car.lap * track.length + car.s;

  if (car.finished) return 0;
  const cp = track.checkpoints[car.nextCheckpoint];
  if (car.nextCheckpoint < track.checkpoints.length && forwardDistance(track, prevS, cp) < 40 && forwardDistance(track, car.s, cp) > track.length - 40) {
    car.nextCheckpoint += 1;
  } else if (car.nextCheckpoint < track.checkpoints.length && car.s >= cp && prevS < cp) {
    car.nextCheckpoint += 1;
  }
  // Crossed the start line (wrapped from near the end to near the start).
  if (prevS > track.length * 0.9 && car.s < track.length * 0.1 && car.nextCheckpoint === track.checkpoints.length) {
    car.lap += 1;
    car.nextCheckpoint = 0;
    const lapTime = raceTime - car.lapStart;
    car.lapStart = raceTime;
    car.lastLap = lapTime;
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    if (car.lap >= LAPS) {
      car.finished = true;
      car.finishTime = raceTime;
      return EVENT_FINISH | EVENT_LAP;
    }
    return EVENT_LAP;
  }
  return 0;
}

/**
 * Step the world one fixed step. `control` drives the player; the AI drives
 * itself. Returns an event bitmask (EVENT_LAP, EVENT_FINISH, EVENT_BUMP).
 */
export function stepWorld(world, dt, control) {
  const { state, track } = world;
  if (state.screen === SCREEN_COUNTDOWN) {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.screen = SCREEN_RACE;
      state.raceTime = 0;
      state.cars.forEach((c) => { c.lapStart = 0; });
    }
    return 0;
  }
  if (state.screen !== SCREEN_RACE) return 0;

  state.raceTime += dt;
  let events = 0;

  // The player.
  const player = state.player;
  if (stepCar(player, control, track, dt, state.cars)) events |= EVENT_BUMP;
  events |= stepLap(player, track, state.raceTime, true);

  // The rivals: each follows the racing line at its own pace.
  for (let i = 1; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const target = Math.min(cornerSpeed(car, track), CAR_SPEED.max * car.skill);
    const drive = driveToward(car, track, car.aiLookahead + car.speed * 0.2, target, car.aiOffset);
    if (stepCar(car, drive, track, dt, state.cars)) events |= EVENT_BUMP;
    events |= stepLap(car, track, state.raceTime, false);
  }

  // Skid marks where the player slides.
  if (player.sliding && state.skidMarks.length < 240) {
    state.skidMarks.push({ x: player.x, y: player.y, angle: player.angle, life: 1 });
  }
  for (const mark of state.skidMarks) mark.life -= dt * 0.12;
  state.skidMarks = state.skidMarks.filter((m) => m.life > 0);

  // Messages.
  if (state.messageUntil > 0 && state.raceTime > state.messageUntil) state.message = '';
  const lap = Math.min(player.lap + 1, LAPS);
  if (!player.finished && player.lap === LAPS - 1 && player.nextCheckpoint === track.checkpoints.length && !state.message) {
    state.message = 'FINAL LAP';
    state.messageUntil = state.raceTime + 2.5;
  }
  if (player.wrongWay > 1.2 && !state.message) {
    state.message = 'WRONG WAY!';
    state.messageUntil = state.raceTime + 1.5;
  }
  if (player.finished && state.screen === SCREEN_RACE) {
    if (!state.bestLap || player.bestLap < state.bestLap) {
      state.bestLap = player.bestLap;
      saveBestLap(player.bestLap);
    }
    state.screen = SCREEN_FINISH;
    events |= EVENT_FINISH;
  }
  return events;
}

/** The results table for the finish screen, in finishing order. */
export function results(state) {
  return positions(state).map((car, i) => ({
    position: i + 1,
    name: car.name,
    colour: car.colour,
    time: car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap + 1, LAPS)}/${LAPS}`,
    bestLap: formatTime(car.bestLap),
  }));
}
