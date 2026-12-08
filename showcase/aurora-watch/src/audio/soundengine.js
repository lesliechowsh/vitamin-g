import { RNG } from '../core/rng.js';
import { clamp } from '../core/layout.js';

/**
 * Fully procedural WebAudio for an open polar night: wind bed, aurora pad,
 * station hum, proximity drone whine, low-health pulse, and intimate mechanical
 * one-shots (rifle, reload, impacts, explosions, sirens). No samples, no
 * OfflineAudioContext — live synth only, unlocked on the first gesture.
 */
export function createAudioEngine() {
  const rng = new RNG(0x41554449);
  const engine = {
    ctx: null,
    master: null,
    comp: null,
    analyser: null,
    reverb: null,
    reverbGain: null,
    muted: false,
    ready: false,
    listener: null,
    levels: { drone: 0, health: 1 },
    _lastStep: 0
  };

  function makeNoiseBuffer(ctx) {
    const seconds = 2.2;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = rng.next() * 2 - 1;
        last = last * 0.72 + white * 0.28;
        data[i] = last;
      }
    }
    return buf;
  }

  function makeIR(ctx) {
    const seconds = 2.3;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (rng.next() * 2 - 1) * Math.pow(1 - t, 3.1) * (0.5 + 0.5 * Math.sin(i * 0.0017));
      }
    }
    return buf;
  }

  engine.unlock = () => {
    if (engine.ctx) {
      if (engine.ctx.state === 'suspended') engine.ctx.resume();
      return true;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx({ latencyHint: 'interactive' });
    engine.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    comp.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = engine.muted ? 0 : 0.85;
    master.connect(comp);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    master.connect(analyser);

    const reverb = ctx.createConvolver();
    reverb.buffer = makeIR(ctx);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.5;
    reverb.connect(reverbGain);
    reverbGain.connect(master);

    engine.master = master;
    engine.comp = comp;
    engine.analyser = analyser;
    engine.reverb = reverb;
    engine.reverbGain = reverbGain;
    engine.noiseBuf = makeNoiseBuffer(ctx);
    engine.ready = true;
    startAmbience();
    return true;
  };

  function startAmbience() {
    const ctx = engine.ctx;
    const master = engine.master;

    // ---- wind bed
    const wind = ctx.createBufferSource();
    wind.buffer = engine.noiseBuf;
    wind.loop = true;
    const windBand = ctx.createBiquadFilter();
    windBand.type = 'bandpass';
    windBand.frequency.value = 480;
    windBand.Q.value = 0.55;
    const windLow = ctx.createBiquadFilter();
    windLow.type = 'lowpass';
    windLow.frequency.value = 900;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.1;
    wind.connect(windBand).connect(windLow).connect(windGain).connect(master);
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.051;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.055;
    windLfo.connect(windLfoGain).connect(windGain.gain);
    windLfo.start();
    wind.start();

    // gust layer, slowly breathing
    const gust = ctx.createBufferSource();
    gust.buffer = engine.noiseBuf;
    gust.loop = true;
    gust.playbackRate.value = 0.83;
    const gustBand = ctx.createBiquadFilter();
    gustBand.type = 'bandpass';
    gustBand.frequency.value = 1600;
    gustBand.Q.value = 1.1;
    const gustGain = ctx.createGain();
    gustGain.gain.value = 0.018;
    gust.connect(gustBand).connect(gustGain).connect(master);
    const gustLfo = ctx.createOscillator();
    gustLfo.frequency.value = 0.083;
    const gustLfoGain = ctx.createGain();
    gustLfoGain.gain.value = 0.014;
    gustLfo.connect(gustLfoGain).connect(gustGain.gain);
    gustLfo.start();
    gust.start();

    // Expose the continuous wind controls so update() can ride the same
    // gustEnvelope that drives snow and string motion.
    engine.windGain = windGain;
    engine.gustGain = gustGain;
    engine.windLow = windLow;
    engine.gustBand = gustBand;

    // ---- aurora pad (A suspended, very low, slow beat)
    const padGain = ctx.createGain();
    padGain.gain.value = 0.028;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;
    padFilter.Q.value = 0.4;
    padGain.connect(padFilter).connect(master);
    const padNotes = [110, 164.81, 246.94];
    for (let i = 0; i < padNotes.length; i++) {
      for (const det of [-6, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = padNotes[i];
        o.detune.value = det + i * 2;
        const g = ctx.createGain();
        g.gain.value = 0.32 / (i + 1);
        o.connect(g).connect(padGain);
        o.start();
      }
    }
    const padLfo = ctx.createOscillator();
    padLfo.frequency.value = 0.026;
    const padLfoGain = ctx.createGain();
    padLfoGain.gain.value = 0.012;
    padLfo.connect(padLfoGain).connect(padGain.gain);
    padLfo.start();

    // ---- station hum + distant electrical tick
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 55;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 240;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.012;
    hum.connect(humFilter).connect(humGain).connect(master);
    hum.start();

    // ---- low health pulse
    const pulse = ctx.createOscillator();
    pulse.type = 'sine';
    pulse.frequency.value = 46;
    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 0;
    const pulseLfo = ctx.createOscillator();
    pulseLfo.frequency.value = 1.35;
    const pulseLfoGain = ctx.createGain();
    pulseLfoGain.gain.value = 0.5;
    pulseLfo.connect(pulseLfoGain).connect(pulseGain.gain);
    pulse.connect(pulseGain).connect(master);
    pulse.start();
    pulseLfo.start();
    engine.pulseGain = pulseGain;

    // ---- drone proximity engine whine
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0;
    const whineFilter = ctx.createBiquadFilter();
    whineFilter.type = 'bandpass';
    whineFilter.frequency.value = 720;
    whineFilter.Q.value = 2.2;
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 172;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 86;
    o2.detune.value = -9;
    const oGain = ctx.createGain();
    oGain.gain.value = 0.25;
    o1.connect(oGain);
    o2.connect(oGain);
    oGain.connect(whineFilter).connect(whineGain).connect(master);
    o1.start();
    o2.start();
    engine.whineGain = whineGain;

    engine.ambienceStarted = true;
  }

  function panNode(pan) {
    const ctx = engine.ctx;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      return p;
    }
    const p = ctx.createGain();
    return p;
  }

  function spatial(pos) {
    if (!pos || !engine.listener) return { gain: 1, pan: 0 };
    const cam = engine.listener;
    const dx = pos.x - cam.position.x;
    const dy = pos.y - cam.position.y;
    const dz = pos.z - cam.position.z;
    const dist = Math.hypot(dx, dy, dz);
    const gain = clamp(1 - dist / 85, 0.05, 1) * clamp(1.6 - dist / 40, 0.15, 1);
    const yaw = cam.rotation.y;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const pan = clamp((dx * rx + dz * rz) / 16, -1, 1);
    return { gain, pan };
  }

  function tone(opts) {
    const ctx = engine.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.freq, t0);
    if (opts.endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t0 + opts.dur);
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.1;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    const p = panNode(opts.pan || 0);
    o.connect(g).connect(p).connect(engine.master);
    if (opts.reverb) {
      const send = ctx.createGain();
      send.gain.value = opts.reverb;
      g.connect(send).connect(engine.reverb);
    }
    o.start(t0);
    o.stop(t0 + opts.dur + 0.05);
  }

  function noiseBurst(opts) {
    const ctx = engine.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = engine.noiseBuf;
    src.playbackRate.value = opts.rate || 1;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 900, t0);
    if (opts.endFreq) filter.frequency.exponentialRampToValueAtTime(opts.endFreq, t0 + opts.dur);
    filter.Q.value = opts.q ?? 0.9;
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.08;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    const p = panNode(opts.pan || 0);
    src.connect(filter).connect(g).connect(p).connect(engine.master);
    if (opts.reverb) {
      const send = ctx.createGain();
      send.gain.value = opts.reverb;
      g.connect(send).connect(engine.reverb);
    }
    src.start(t0);
    src.stop(t0 + opts.dur + 0.05);
  }

  engine.playShot = (ads = 0) => {
    if (!engine.ctx) return;
    const punch = 0.11 - ads * 0.025;
    noiseBurst({ freq: 3400, endFreq: 640, dur: 0.1, gain: 0.11, q: 0.7, filterType: 'highpass' });
    noiseBurst({ freq: 900, endFreq: 190, dur: 0.16, gain: 0.09, q: 0.8, reverb: 0.2 });
    tone({ type: 'triangle', freq: 168, endFreq: 52, dur: 0.14, gain: punch, reverb: 0.12 });
    tone({ type: 'sine', freq: 82, endFreq: 38, dur: 0.2, gain: 0.06 });
    tone({ type: 'square', freq: 2200, endFreq: 900, dur: 0.03, gain: 0.012 });
  };

  engine.playDryFire = () => {
    noiseBurst({ freq: 2600, dur: 0.03, gain: 0.05, q: 1.5 });
    tone({ type: 'square', freq: 900, endFreq: 500, dur: 0.035, gain: 0.015 });
  };

  const mechClick = (delay, freq, gain) =>
    noiseBurst({ freq, dur: 0.045, gain, q: 2.2, delay, reverb: 0.08 });

  engine.playReload = () => {
    mechClick(0.12, 2100, 0.05);
    mechClick(0.5, 1400, 0.06);
    mechClick(0.92, 2600, 0.045);
    mechClick(1.28, 1100, 0.05);
    tone({ type: 'sine', freq: 640, endFreq: 240, dur: 0.09, gain: 0.02, delay: 0.5 });
    tone({ type: 'sine', freq: 1240, endFreq: 640, dur: 0.06, gain: 0.012, delay: 1.28 });
  };

  engine.playReloadEnd = () => {
    mechClick(0, 3200, 0.04);
    tone({ type: 'sine', freq: 1560, endFreq: 900, dur: 0.06, gain: 0.015 });
  };

  engine.playHit = (crit) => {
    if (!engine.ctx) return;
    tone({ type: 'sine', freq: crit ? 1860 : 1320, endFreq: crit ? 1260 : 980, dur: 0.07, gain: 0.028 });
    noiseBurst({ freq: crit ? 5200 : 3800, dur: 0.03, gain: 0.02, q: 2 });
  };

  engine.playMetalHit = (pos) => {
    if (!engine.ctx) return;
    const sp = spatial(pos);
    noiseBurst({ freq: 3000, endFreq: 1400, dur: 0.06, gain: 0.05 * sp.gain, q: 2.4, pan: sp.pan });
    tone({ type: 'triangle', freq: 2100, endFreq: 1200, dur: 0.08, gain: 0.025 * sp.gain, pan: sp.pan });
  };

  engine.playDroneCharge = (pos) => {
    if (!engine.ctx) return;
    const sp = spatial(pos);
    tone({ type: 'sawtooth', freq: 240, endFreq: 880, dur: 0.8, gain: 0.02 * sp.gain, pan: sp.pan, reverb: 0.2 });
    tone({ type: 'sine', freq: 520, endFreq: 1500, dur: 0.8, gain: 0.012 * sp.gain, pan: sp.pan });
  };

  engine.playDroneShot = (pos) => {
    if (!engine.ctx) return;
    const sp = spatial(pos);
    tone({ type: 'sawtooth', freq: 980, endFreq: 160, dur: 0.24, gain: 0.05 * sp.gain, pan: sp.pan, reverb: 0.25 });
    noiseBurst({ freq: 1800, endFreq: 300, dur: 0.16, gain: 0.05 * sp.gain, q: 0.7, pan: sp.pan });
  };

  engine.playDroneExplosion = (pos) => {
    if (!engine.ctx) return;
    const sp = spatial(pos);
    noiseBurst({ freq: 800, endFreq: 90, dur: 0.9, gain: 0.16 * sp.gain, q: 0.5, filterType: 'lowpass', pan: sp.pan, reverb: 0.5 });
    tone({ type: 'sine', freq: 96, endFreq: 26, dur: 0.9, gain: 0.18 * sp.gain, pan: sp.pan, reverb: 0.4 });
    noiseBurst({ freq: 3800, dur: 0.18, gain: 0.06 * sp.gain, q: 0.8, pan: sp.pan, delay: 0.02 });
    tone({ type: 'triangle', freq: 1400, endFreq: 320, dur: 0.3, gain: 0.03 * sp.gain, pan: sp.pan, delay: 0.03 });
  };

  engine.playDamage = () => {
    if (!engine.ctx) return;
    tone({ type: 'sine', freq: 90, endFreq: 38, dur: 0.42, gain: 0.16 });
    noiseBurst({ freq: 1200, endFreq: 220, dur: 0.3, gain: 0.08, q: 0.6, filterType: 'lowpass' });
    tone({ type: 'sine', freq: 2400, endFreq: 2100, dur: 0.5, gain: 0.012, attack: 0.03 });
  };

  engine.playWaveSiren = () => {
    if (!engine.ctx) return;
    const ctx = engine.ctx;
    for (let i = 0; i < 2; i++) {
      const t0 = ctx.currentTime + i * 0.62;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(i === 0 ? 392 : 466, t0);
      o.frequency.linearRampToValueAtTime(i === 0 ? 466 : 392, t0 + 0.58);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      const send = ctx.createGain();
      send.gain.value = 0.4;
      o.connect(g).connect(engine.master);
      g.connect(send).connect(engine.reverb);
      o.start(t0);
      o.stop(t0 + 0.62);
    }
  };

  engine.playWaveClear = () => {
    if (!engine.ctx) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      tone({ type: 'sine', freq: f, dur: 1.5, gain: 0.035, attack: 0.02, delay: i * 0.08, reverb: 0.5 });
    });
    tone({ type: 'sine', freq: 261.63, dur: 1.9, gain: 0.05, attack: 0.02, reverb: 0.4 });
  };

  engine.playDeath = () => {
    if (!engine.ctx) return;
    tone({ type: 'sine', freq: 180, endFreq: 28, dur: 2.2, gain: 0.16, reverb: 0.55 });
    noiseBurst({ freq: 700, endFreq: 60, dur: 2.4, gain: 0.1, q: 0.4, filterType: 'lowpass', reverb: 0.6 });
    tone({ type: 'triangle', freq: 62, endFreq: 24, dur: 2.6, gain: 0.09 });
  };

  engine.playFootstep = (x, z) => {
    if (!engine.ctx) return;
    const now = engine.ctx.currentTime;
    if (now - engine._lastStep < 0.09) return;
    engine._lastStep = now;
    const sp = spatial({ x, y: 0, z });
    const step = Math.floor(rng.range(0, 4));
    noiseBurst({
      freq: 620 + step * 170,
      endFreq: 210,
      dur: 0.11,
      gain: 0.055 * (sp.gain * 0.5 + 0.5),
      q: 0.7,
      filterType: 'lowpass',
      pan: sp.pan * 0.4
    });
    noiseBurst({ freq: 2400, dur: 0.035, gain: 0.012, q: 1.4, pan: sp.pan * 0.3, delay: 0.005 });
  };

  engine.setListener = (camera) => {
    engine.listener = camera;
  };

  engine.update = (info = {}) => {
    if (!engine.ctx) return;
    const t = engine.ctx.currentTime;
    const health = info.health ?? 1;
    const nearest = info.nearestDrone ?? Infinity;
    const state = info.state || 'menu';
    const threat = clamp(1 - (nearest - 6) / 34, 0, 1);
    const active = state === 'playing' || state === 'intermission';
    const targetWhine = active ? threat * 0.035 : 0;
    engine.whineGain.gain.setTargetAtTime(targetWhine, t, 0.4);
    const pulseTarget = active && health < 0.38 ? (0.38 - health) * 0.13 : 0;
    engine.pulseGain.gain.setTargetAtTime(pulseTarget, t, 0.25);

    // Literal picture/sound coupling: the audible wind rides the same
    // gustEnvelope that displaces snowfall and station cabling.
    const gust = clamp(info.gust ?? 0.4, 0, 1);
    engine.windGain?.gain.setTargetAtTime(0.082 + gust * 0.055, t, 0.35);
    engine.gustGain?.gain.setTargetAtTime(0.01 + gust * 0.024, t, 0.5);
    engine.windLow?.frequency.setTargetAtTime(680 + gust * 760, t, 0.45);
    engine.gustBand?.frequency.setTargetAtTime(1300 + gust * 650, t, 0.5);
  };

  engine.setMuted = (muted) => {
    engine.muted = muted;
    if (engine.master) {
      engine.master.gain.setTargetAtTime(muted ? 0 : 0.85, engine.ctx.currentTime, 0.08);
    }
    try {
      localStorage.setItem('aurora-watch-muted', muted ? '1' : '0');
    } catch {
      /* private mode */
    }
  };

  engine.toggleMute = () => {
    engine.setMuted(!engine.muted);
    return engine.muted;
  };

  try {
    engine.muted = localStorage.getItem('aurora-watch-muted') === '1';
  } catch {
    engine.muted = false;
  }

  engine.getLevel = () => {
    if (!engine.analyser) return 0;
    const buf = new Uint8Array(engine.analyser.fftSize);
    engine.analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / buf.length);
  };

  return engine;
}
