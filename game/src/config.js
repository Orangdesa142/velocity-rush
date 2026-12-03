// Velocity Rush — every tuning number and colour in one place. The world is a fixed
// 2600x1700 circuit; the renderer scales a 1280x720 camera view of it, so no rule
// below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is this many laps of the circuit. */
export const LAPS = 3;

/** The world the circuit lives in. */
export const WORLD = { width: 2600, height: 1700 };

/** The camera's view, in world units. */
export const VIEW = { width: 1280, height: 720 };

/** Camera zoom: on a small touch screen the view zooms in so the car reads
 * big (about 11% of the screen width) instead of an ant; on desktop it stays 1. */
export const ZOOM = { small: 3.5, desktop: 1, smallScreenCssWidth: 900 };

/** Half the track's width, in world units. */
export const TRACK_HALF = 62;

/** Car size, in world units. */
export const CAR = { length: 48, width: 24 };

/** Player and AI top speed, in world units per second. */
export const CAR_SPEED = { max: 640, reverse: 200, accel: 430, brake: 760, drag: 0.55 };

/** Steering: radians per second at full lock, scaled by speed. */
export const STEER = { max: 2.9, lowSpeed: 0.35, highSpeed: 0.45 };

/** Off the asphalt the car loses grip and top speed. */
export const OFF_TRACK = { accel: 0.45, maxSpeed: 0.52, drag: 1.6 };

/** Displayed speed: world units per second times this is km/h. */
export const KMH = 0.34;

/** The four racers: name, colour, and how quick they are (1 = quickest). */
export const DRIVERS = [
  { name: 'YOU', colour: '#ffcf3f', skill: 1.0 },
  { name: 'NOVA', colour: '#e5534b', skill: 0.985 },
  { name: 'ORBIT', colour: '#4fc3f7', skill: 0.965 },
  { name: 'COMET', colour: '#7ee787', skill: 0.945 },
];

export const PALETTE = {
  grass: '#3f8f4f',
  grassDark: '#378347',
  asphalt: '#3a3f47',
  asphaltEdge: '#f2f2f2',
  curbRed: '#d43d2f',
  curbWhite: '#f5f5f5',
  sand: '#d9c08a',
  tyre: '#22252b',
  grandstand: '#8a6fb8',
  tree: '#2c6e35',
  treeLight: '#3a8a44',
  water: '#3f7fb8',
  text: '#f5f7fa',
  muted: '#c8ccd4',
  panel: 'rgba(12, 16, 24, 0.72)',
  gold: '#ffcf3f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'velocity-rush.best-lap';
