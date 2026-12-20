// Synthesised sound: a puttering radial engine, slipstream wind, ring
// chimes, the crate thump and a stall horn. No audio files, all WebAudio.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function blip(freq, dur, type = 'sine', vol = 0.16, slideTo = null) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    update(plane) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(46 + plane.throttle * 74, t, 0.08);
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.015 + plane.throttle * 0.05, t, 0.1);
      windGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.09, plane.speedKt / 2400), t, 0.15);
    },
    ring() { blip(880, 0.22); setTimeout(() => blip(1318, 0.3), 90); },
    nearMiss() { blip(520, 0.18, 'triangle', 0.1); },
    thump() { blip(90, 0.35, 'sine', 0.3, 42); },
    crash() { blip(160, 0.7, 'sawtooth', 0.22, 34); },
    stallHorn() { blip(740, 0.28, 'square', 0.05); },
    click() { blip(660, 0.06, 'triangle', 0.08); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.34, 'triangle', 0.14), i * 130)); },
  };
}
