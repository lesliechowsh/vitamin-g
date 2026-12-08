import { RNG, gustEnvelope } from '../core/rng.js';
import { HARP_DEFS, clamp } from '../core/layout.js';

/**
 * Generate decorrelated stereo impulse response (two-pole lowpass noise tail + early reflections).
 */
export function genIR(ctx, opts = {}) {
  const {
    duration = 1.85,
    decay = 2.25,
    fcStart = 3600,
    fcEnd = 420,
    earlyTaps = 8,
    seed = 0x414c5049
  } = opts;

  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(duration * sr));
  const buf = ctx.createBuffer(2, len, sr);
  const rng = new RNG(seed);

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    const chRng = rng.fork(`ir-ch-${ch}`);
    let lp1 = 0;
    let lp2 = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const fc = fcStart * Math.exp(-t * decay) + fcEnd;
      const g = Math.exp((-2 * Math.PI * fc) / sr);
      const wn = chRng.next() * 2 - 1;
      lp1 = lp1 * g + wn * (1 - g);
      lp2 = lp2 * g + lp1 * (1 - g);

      const env = Math.exp(-t * decay) * Math.min(1, t / 0.012) * Math.min(1, (duration - t) / 0.08);
      out[i] = lp2 * env * 0.42;
    }

    // Seed-decorrelated L/R early reflection taps (gorge walls + timber eaves)
    for (let k = 0; k < earlyTaps; k++) {
      const tapTime = 0.014 + k * 0.029 + chRng.range(0.0, 0.017) + ch * 0.006;
      const idx = Math.floor(tapTime * sr);
      if (idx >= 0 && idx < len) {
        const amp = (0.36 / (1 + k * 0.52)) * (chRng.next() > 0.45 ? 1 : -1);
        out[idx] += amp;
      }
    }
  }
  return buf;
}

function makeNoiseBuffer(ctx, secs = 6.0, seed = 0x4e4f4953) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * secs);
  const buf = ctx.createBuffer(2, len, sr);
  const rng = new RNG(seed);

  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const r = rng.fork(`noise-${ch}`);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = r.next() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    // Crossfade end into start for seamless looping
    const xf = Math.floor(sr * 0.12);
    for (let i = 0; i < xf; i++) {
      const u = i / xf;
      d[i] = d[i] * u + d[len - xf + i] * (1 - u);
    }
  }
  return buf;
}

/**
 * Shared procedural synth graph constructor used by BOTH live AudioContext and 48kHz OfflineAudioContext.
 */
function buildSynthesisGraph(ctx, startTime = 0) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startTime);
  master.connect(ctx.destination);

  const dryBus = ctx.createGain();
  dryBus.gain.value = 0.78;
  dryBus.connect(master);

  const wetSend = ctx.createGain();
  wetSend.gain.value = 0.42;
  const convolver = ctx.createConvolver();
  convolver.buffer = genIR(ctx, { duration: 1.85, decay: 2.2, fcStart: 3600, fcEnd: 400, earlyTaps: 8 });
  wetSend.connect(convolver);
  convolver.connect(master);

  const noiseBuf = makeNoiseBuffer(ctx, 6.0, 0x57494e44);

  // 1. Ridge Wind Shear Bed (dual bandpass + lowpass pink wind)
  const windSrc = ctx.createBufferSource();
  windSrc.buffer = noiseBuf;
  windSrc.loop = true;

  const windLP = ctx.createBiquadFilter();
  windLP.type = 'lowpass';
  windLP.frequency.value = 420;
  windLP.Q.value = 0.85;

  const windWhistle = ctx.createBiquadFilter();
  windWhistle.type = 'bandpass';
  windWhistle.frequency.value = 680;
  windWhistle.Q.value = 5.5;

  const windGain = ctx.createGain();
  windGain.gain.value = 0.28;
  const whistleGain = ctx.createGain();
  whistleGain.gain.value = 0.05;

  windSrc.connect(windLP);
  windLP.connect(windGain);
  windSrc.connect(windWhistle);
  windWhistle.connect(whistleGain);
  windGain.connect(dryBus);
  windGain.connect(wetSend);
  whistleGain.connect(wetSend);
  windSrc.start(startTime);

  // 2. Hearth Warmth & Timber Cabin Muffle Bed
  const hearthSrc = ctx.createBufferSource();
  hearthSrc.buffer = noiseBuf;
  hearthSrc.loop = true;
  const hearthBP = ctx.createBiquadFilter();
  hearthBP.type = 'bandpass';
  hearthBP.frequency.value = 180;
  hearthBP.Q.value = 1.4;
  const hearthGain = ctx.createGain();
  hearthGain.gain.value = 0.02;
  hearthSrc.connect(hearthBP);
  hearthBP.connect(hearthGain);
  hearthGain.connect(dryBus);
  hearthSrc.start(startTime);

  // 3. Three Spatialized Aeolian Harp Resonator Drones
  const harpVoices = HARP_DEFS.map((def, idx) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = idx === 0 ? -0.58 : idx === 1 ? 0.55 : -0.35;

    const harpFilter = ctx.createBiquadFilter();
    harpFilter.type = 'lowpass';
    harpFilter.frequency.value = 1400;
    harpFilter.Q.value = 1.2;

    const vGain = ctx.createGain();
    vGain.gain.value = 0.055;

    // 3 coupled partials per harp (fundamental + slightly detuned unison + fifth/octave shimmer)
    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = def.baseNote;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = def.baseNote * 1.018;

    const oscC = ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.value = def.baseNote * 1.5; // resonant fifth

    const gA = ctx.createGain(); gA.gain.value = 0.48;
    const gB = ctx.createGain(); gB.gain.value = 0.26;
    const gC = ctx.createGain(); gC.gain.value = 0.18;

    oscA.connect(gA); gA.connect(harpFilter);
    oscB.connect(gB); gB.connect(harpFilter);
    oscC.connect(gC); gC.connect(harpFilter);

    harpFilter.connect(vGain);
    vGain.connect(pan);
    pan.connect(dryBus);
    pan.connect(wetSend);

    oscA.start(startTime);
    oscB.start(startTime);
    oscC.start(startTime);

    return { def, oscA, oscB, oscC, harpFilter, vGain, pan };
  });

  // Helper one-shot foley triggers (safe on both live & offline contexts)
  function triggerPulleyTick(time, panVal = 0.0, intensity = 1.0) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(520, time);
    o.frequency.exponentialRampToValueAtTime(160, time + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.065 * intensity, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(panVal, -0.9, 0.9);
    o.connect(g); g.connect(p); p.connect(dryBus); p.connect(wetSend);
    o.start(time);
    o.stop(time + 0.09);
  }

  function triggerTimberCreak(time, panVal = -0.2) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(92, time);
    o.frequency.linearRampToValueAtTime(76, time + 0.34);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 260;
    bp.Q.value = 5.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.048, time + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.38);
    const p = ctx.createStereoPanner();
    p.pan.value = panVal;
    o.connect(bp); bp.connect(g); g.connect(p); p.connect(wetSend);
    o.start(time);
    o.stop(time + 0.42);
  }

  function triggerFootstep(time, surface = 'granite', seed = 1) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const dur = surface === 'timber' ? 0.11 : 0.09;
    const f = ctx.createBiquadFilter();
    f.type = surface === 'timber' ? 'lowpass' : 'bandpass';
    f.frequency.value = surface === 'timber' ? 320 : 1450;
    f.Q.value = surface === 'timber' ? 1.8 : 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(surface === 'timber' ? 0.16 : 0.12, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(f); f.connect(g); g.connect(dryBus); g.connect(wetSend);
    src.start(time, (seed % 4) * 0.9, dur + 0.04);
  }

  function triggerLeverChime(time, baseFreq = 220, locked = false) {
    // Mechanical click + harmonic ring
    triggerPulleyTick(time, 0, 1.3);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(baseFreq * (locked ? 2.0 : 1.5), time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(locked ? 0.16 : 0.07, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + (locked ? 1.4 : 0.45));
    o.connect(g); g.connect(dryBus); g.connect(wetSend);
    o.start(time);
    o.stop(time + (locked ? 1.5 : 0.5));
  }

  function triggerBrakeClutch(time) {
    // Deep heavy iron lock clunk + harmonic chord swell
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(145, time);
    o.frequency.exponentialRampToValueAtTime(48, time + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.28, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);
    o.connect(g); g.connect(dryBus); g.connect(wetSend);
    o.start(time);
    o.stop(time + 0.4);
    triggerPulleyTick(time + 0.02, 0.2, 1.5);
  }

  function applyContinuousState(time, {
    gust = 0.35,
    harpResonances = [0.2, 0.2, 0.2],
    enclosure = 0.0,
    cableSpeed = 0.0,
    intensity = 0.5,
    smooth = 0.08
  }) {
    const tc = Math.max(0.008, smooth);
    windLP.frequency.setTargetAtTime(280 + gust * 620 * (1 - enclosure * 0.55), time, tc);
    windGain.gain.setTargetAtTime((0.14 + gust * 0.26) * (1 - enclosure * 0.45), time, tc);
    whistleGain.gain.setTargetAtTime((0.01 + gust * 0.075) * (1 - enclosure * 0.65), time, tc);
    windWhistle.frequency.setTargetAtTime(520 + gust * 340, time, tc);

    hearthGain.gain.setTargetAtTime(0.015 + enclosure * 0.13, time, tc);

    for (let i = 0; i < harpVoices.length; i++) {
      const v = harpVoices[i];
      const res = clamp(harpResonances[i] ?? 0, 0, 1);
      // Beating detune disappears cleanly as harp reaches resonance lock!
      const detuneRatio = 1.0 + (1.0 - res) * 0.026 * (i % 2 === 0 ? 1 : -1);
      v.oscB.frequency.setTargetAtTime(v.def.baseNote * detuneRatio, time, tc);
      v.harpFilter.frequency.setTargetAtTime(550 + res * 1950 + gust * 600, time, tc);
      v.vGain.gain.setTargetAtTime(0.028 + (0.045 + 0.055 * gust) * (0.35 + 0.85 * res) * (0.7 + 0.3 * intensity), time, tc);
    }

    wetSend.gain.setTargetAtTime(0.46 - enclosure * 0.24, time, tc);
    // Subtle cable speed emphasis
    if (cableSpeed > 0.1) {
      windWhistle.Q.setTargetAtTime(5.5 + cableSpeed * 1.5, time, tc);
    }
  }

  return {
    master,
    dryBus,
    wetSend,
    applyContinuousState,
    triggerPulleyTick,
    triggerTimberCreak,
    triggerFootstep,
    triggerLeverChime,
    triggerBrakeClutch
  };
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.graph = null;
    this.muted = false;
    this.started = false;
    this._sceneId = 'cinema';
    this._progress = 0;
    this._intensity = 0.5;
    this._lastTickTime = 0;
    this._stepRng = new RNG(0x464f4f54);
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC({ sampleRate: 48000 });
    this.graph = buildSynthesisGraph(this.ctx, this.ctx.currentTime);
    this.graph.master.gain.setTargetAtTime(this.muted ? 0.0001 : 0.78, this.ctx.currentTime, 0.18);
    this.started = true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx && this.graph) {
      this.graph.master.gain.setTargetAtTime(m ? 0.0001 : 0.78, this.ctx.currentTime, 0.06);
    }
  }

  setScene(id) { this._sceneId = id; }
  setProgress(p) { this._progress = clamp(p, 0, 1); }
  setIntensity(v) { this._intensity = clamp(v, 0, 1); }

  updateLive(state, time) {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const gust = gustEnvelope(time);
    const resonances = HARP_DEFS.map((h, i) =>
      clamp(1.0 - Math.abs((state.harpTensions[i] ?? h.initTension) - h.targetTension) / 0.38, 0, 1)
    );
    this.graph.applyContinuousState(now, {
      gust,
      harpResonances: resonances,
      enclosure: state.enclosure || 0,
      cableSpeed: state.cableMoving ? 1.0 : 0.0,
      intensity: this._intensity,
      smooth: 0.08
    });

    if (state.cableMoving && now - this._lastTickTime > 0.34) {
      this._lastTickTime = now;
      this.graph.triggerPulleyTick(now, (this._stepRng.next() - 0.5) * 0.4, 0.9);
    }
  }

  playFootstep(surface) {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    this.graph.triggerFootstep(this.ctx.currentTime, surface, this._stepRng.int(1, 100));
  }

  playLever(harpIdx, locked) {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    this.graph.triggerLeverChime(this.ctx.currentTime, HARP_DEFS[harpIdx].baseNote, locked);
  }

  playBrakeClutch() {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    this.graph.triggerBrakeClutch(this.ctx.currentTime);
  }

  /**
   * Deterministic 48kHz stereo OfflineAudioContext WAV export coupled to evalFilm(t).
   */
  async renderCinemaWav(duration, evalFilmFn) {
    const sampleRate = 48000;
    const frameCount = Math.ceil(duration * sampleRate);
    const offline = new OfflineAudioContext(2, frameCount, sampleRate);
    const g = buildSynthesisGraph(offline, 0);

    // Smooth fade-in >= 0.45s and fade-out >= 0.8s
    g.master.gain.setValueAtTime(0.0001, 0);
    g.master.gain.linearRampToValueAtTime(0.85, 0.55);
    g.master.gain.setValueAtTime(0.85, Math.max(0.6, duration - 1.05));
    g.master.gain.linearRampToValueAtTime(0.0001, duration);

    // Sample timeline at 20Hz to schedule continuous wind, harp resonance, enclosure, and pulley ticks
    const step = 0.05;
    let prevLocked = [false, false, false];
    let prevBrake = false;
    let lastTick = -1;

    for (let t = 0; t <= duration; t += step) {
      const f = evalFilmFn(t);
      const gust = gustEnvelope(t);
      const resonances = HARP_DEFS.map((h, i) =>
        clamp(1.0 - Math.abs(f.harpTensions[i] - h.targetTension) / 0.38, 0, 1)
      );

      g.applyContinuousState(t, {
        gust,
        harpResonances: resonances,
        enclosure: f.enclosure,
        cableSpeed: f.cableMoving ? 1.0 : 0.0,
        intensity: 0.4 + f.gondolaProgress * 0.6,
        smooth: 0.05
      });

      // Deterministic pulley ticks while gondola ascends
      if (f.cableMoving && t - lastTick >= 0.36) {
        lastTick = t;
        g.triggerPulleyTick(t, Math.sin(t * 1.7) * 0.25, 0.85);
      }
      // Subtle timber creak during bullwheel & station shot
      if (Math.abs(t - 18.2) < 0.025 || Math.abs(t - 12.6) < 0.025) {
        g.triggerTimberCreak(t, -0.25);
      }
      // Harp lock harmonic chimes in Shot 5
      for (let i = 0; i < 3; i++) {
        const locked = Math.abs(f.harpTensions[i] - HARP_DEFS[i].targetTension) < 0.06;
        if (locked && !prevLocked[i]) {
          g.triggerLeverChime(t, HARP_DEFS[i].baseNote, true);
        }
        prevLocked[i] = locked;
      }
      if (f.brakeEngaged > 0.5 && !prevBrake) {
        g.triggerBrakeClutch(t);
        prevBrake = true;
      }
    }

    const rendered = await offline.startRendering();
    const L = rendered.getChannelData(0);
    const R = rendered.getChannelData(1);

    // Measure stereo RMS -> normalize cleanly toward -15 dBFS (targetRms ~ 0.178) + tanh safety
    let sumSq = 0;
    for (let i = 0; i < frameCount; i++) {
      sumSq += 0.5 * (L[i] * L[i] + R[i] * R[i]);
    }
    const rms = Math.sqrt(sumSq / frameCount) || 1e-4;
    const targetRms = 0.178;
    const gain = Math.min(8.0, targetRms / rms);

    // Serialize interleaved 16-bit signed PCM stereo RIFF WAV
    const dataBytes = frameCount * 4;
    const buf = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buf);
    const writeStr = (off, s) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 2, true); // stereo
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);

    let offset = 44;
    for (let i = 0; i < frameCount; i++) {
      const sl = Math.tanh(L[i] * gain * 0.92) * 0.96;
      const sr = Math.tanh(R[i] * gain * 0.92) * 0.96;
      view.setInt16(offset, Math.max(-32767, Math.min(32767, Math.round(sl * 32767))), true);
      view.setInt16(offset + 2, Math.max(-32767, Math.min(32767, Math.round(sr * 32767))), true);
      offset += 4;
    }
    return buf;
  }
}
