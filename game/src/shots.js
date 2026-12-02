// The screenshot scenes behind ?shot=start|play|battle|end. Each one plays the
// real rules forward from a fresh world for a fixed amount of time, the player's
// car steered by the same autopilot that drives the rivals, so the frame is what a
// short race really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import {
  autopilot, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE, startRace, stepWorld,
} from './world.js';

const PLAY_SECONDS = 16;
const BATTLE_SECONDS = 34;
const END_LIMIT_SECONDS = 300;

/**
 * Set `world` to the named scene (start, play, battle or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  const { state } = world;
  if (name !== 'play' && name !== 'battle' && name !== 'end') {
    // Title screen, cars waiting on the grid.
    return SCREEN_TITLE;
  }
  startRace(world);
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'battle' ? BATTLE_SECONDS : PLAY_SECONDS;
  const control = { steer: 0, throttle: 0, brake: 0 };
  for (let index = 0; index < limit / STEP; index += 1) {
    const drive = autopilot(world);
    control.steer = drive.steer;
    control.throttle = drive.throttle;
    control.brake = drive.brake;
    stepWorld(world, STEP, control);
    if (state.screen === SCREEN_FINISH) break;
  }
  return state.screen === SCREEN_FINISH ? SCREEN_FINISH : SCREEN_RACE;
}
