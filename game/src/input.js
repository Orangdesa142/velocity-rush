// Keyboard and mouse (and touch) input. Keys are read as a held set; the mouse
// steers by where it sits relative to the car's screen position and its button is
// the throttle, so the game is playable without a keyboard too.

export const KEY = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  confirm: ['Enter', 'Space'],
};

const ALL_KEYS = [...new Set(Object.values(KEY).flat())];

/** The live input state the world reads each step. */
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, active: false };
  // On-screen touch buttons (◀ ▶ GAS REM) set these; the canvas itself no
  // longer steers or throttles, so a touch never means "gas straight ahead".
  const touch = { left: false, right: false, gas: false, brake: false };
  // A click is an edge, not a level: a fast tap can press and release between
  // two frames, and the old level-based `clicked` missed it, so the title
  // screen sometimes ignored a click. Queue it until the frame reads it.
  let clickQueued = false;

  function onKeyDown(e) {
    if (!ALL_KEYS.includes(e.code)) return;
    e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  }
  function onKeyUp(e) {
    held.delete(e.code);
  }
  function updateMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;
  }
  function onMouseDown(e) {
    updateMouse(e);
    mouse.down = true;
    clickQueued = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }
  function onTouch(e) {
    // Canvas touch is only a menu tap now (title / finish screens). Steering
    // and throttle come from the on-screen buttons, never from the canvas.
    if (e.type === 'touchstart') clickQueued = true;
    if (e.cancelable) e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('touchstart', onTouch, { passive: false });
  canvas.addEventListener('touchmove', onTouch, { passive: false });
  canvas.addEventListener('touchend', onTouch, { passive: false });

  const has = (names) => names.some((c) => held.has(c));
  const was = (names) => names.some((c) => pressed.has(c));

  return {
    mouse,
    /** Set one on-screen touch button (left, right, gas, brake). */
    setTouch(name, down) {
      if (name in touch) touch[name] = down;
    },
    /** -1 left, 0 none, 1 right, from keys, touch buttons, or the mouse position. */
    steer(carScreenX) {
      let s = 0;
      if (has(KEY.left)) s -= 1;
      if (has(KEY.right)) s += 1;
      if (touch.left) s -= 1;
      if (touch.right) s += 1;
      if (s === 0 && mouse.active && !mouse.down) {
        // Mouse steering: the car follows the pointer's horizontal offset.
        const dx = mouse.x - carScreenX;
        if (Math.abs(dx) > 24) s = Math.max(-1, Math.min(1, dx / 160));
      }
      return s;
    },
    /** True while the throttle is held: key, mouse button, or GAS button. */
    get throttle() {
      return has(KEY.up) || mouse.down || touch.gas;
    },
    /** True while brake / reverse is held: key or REM button. */
    get brake() {
      return has(KEY.down) || touch.brake;
    },
    get pausePressed() { return was(KEY.pause); },
    get mutePressed() { return was(KEY.mute); },
    get restartPressed() { return was(KEY.restart); },
    get confirmPressed() { return was(KEY.confirm); },
    /** True on the frame a click/tap starts (used by menu buttons). */
    get clicked() { return clickQueued; },
    /** Clear the just-pressed set; call once per frame. */
    endFrame() {
      pressed.clear();
      clickQueued = false;
    },
  };
}
