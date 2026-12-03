// Procedural sound, Web Audio only: no audio files. An engine hum whose pitch
// follows speed, a skid hiss, countdown beeps, a lap chime and a finish fanfare.
// Everything is silent until the first user gesture (the context starts muted
// and is resumed on confirm), and M toggles mute.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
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
    // Looping noise for skids.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    skidSrc = ctx.createBufferSource();
    skidSrc.buffer = buf;
    skidSrc.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSrc.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();
    return ctx;
  }

  function beep(freq, at, dur, vol, type = 'sine') {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    get muted() {
      return muted;
    },
    /** Call on the first gesture: creates and resumes the context. */
    unlock() {
      const c = ensure();
      if (!c) return;
      if (c.state === 'suspended') void c.resume();
      started = true;
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    /** Continuous engine + skid levels, called every frame. */
    update(speedNorm, skidding, running) {
      if (!ctx || !started || muted) return;
      const t = ctx.currentTime;
      const target = running ? 0.05 + 0.06 * speedNorm : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + 165 * speedNorm, t, 0.1);
      skidGain.gain.setTargetAtTime(skidding ? 0.05 : 0, t, 0.05);
    },
    countBeep(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, 0.18, 'square');
    },
    lapBeep() {
      beep(660, 0, 0.12, 0.16);
      beep(880, 0.12, 0.2, 0.16);
    },
    finish() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => beep(f, i * 0.14, 0.35, 0.18, 'triangle'));
    },
    overtake() {
      beep(990, 0, 0.09, 0.1);
    },
  };
}
