// All sound is synthesized with WebAudio — no audio files, no network. An engine
// hum follows the player's speed, and short blips mark the countdown, laps and the
// finish. Audio starts on the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      // Skid: looped filtered noise, silent until the car slides.
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const skid = ctx.createBufferSource();
      skid.buffer = noise;
      skid.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skid.start();
      return true;
    } catch {
      return false;
    }
  }

  /** A short tone: frequency in Hz, seconds long, at this volume. */
  function blip(freq, seconds, volume = 0.16, type = 'sine') {
    if (!ensure() || muted) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  return {
    /** Call from any user gesture so the browser unlocks audio. */
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    /** Continuous engine + skid, from the player's speed and slide. Call each frame. */
    engine(speedRatio, throttle, sliding) {
      if (!ensure() || muted) return;
      if (ctx.state === 'suspended') void ctx.resume();
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(55 + speedRatio * 190 + (throttle ? 18 : 0), t, 0.06);
      engineGain.gain.setTargetAtTime(throttle || speedRatio > 0.05 ? 0.045 + speedRatio * 0.05 : 0, t, 0.08);
      skidGain.gain.setTargetAtTime(sliding ? 0.05 : 0, t, 0.05);
    },
    countBeep(final) { blip(final ? 880 : 440, final ? 0.45 : 0.16, 0.2, 'square'); },
    lapChime() {
      blip(660, 0.14, 0.16);
      setTimeout(() => blip(990, 0.2, 0.16), 110);
    },
    finishFanfare() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.28, 0.18, 'triangle'), i * 130));
    },
    bump() { blip(120, 0.1, 0.2, 'sawtooth'); },
  };
}
