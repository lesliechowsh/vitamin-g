# 04 — Acoustic Space & Picture/State-Coupled WebAudio

## 1. Single-Source Dual WebAudio Graph

Never depend on external `.mp3` or `.wav` files. Share one pure procedural synthesis graph across:
- **Live Play (`AudioContext`)**: Real-time interactive ambience, spatialized cues, and surface-aware foley.
- **Offline Cinema Render (`OfflineAudioContext(2, Math.ceil(duration * 48000), 48000)`)**: Deterministic 48kHz stereo soundtrack rendered offline and exported as a 16-bit PCM RIFF WAV `ArrayBuffer` (required whenever Delivery Mode includes `cinema`).

Use seeded Mulberry32 PRNG for all noise buffers (pink/brown/white) and randomized micro-events (wind gusts, water drops, gravel crunch, timber creaks) so live and offline mixes match identically.

---

## 2. Decorrelated L/R Convolution Reverb (`genIR`)

Unify spatial foley and musical voices inside one physical acoustic enclosure by generating a stereo `ConvolverNode` impulse response (`genIR(ctx, { duration, decay, fcStart, fcEnd, earlyTaps, seed })`):
- **Two-Pole Lowpass Noise Tail**: Filter white noise through a time-varying two-pole lowpass (`fc = fcStart * exp(-t * decay) + fcEnd`), modeling air and surface absorption.
- **Seed-Decorrelated Early Reflections**: Inject `6–9` early reflection impulses per channel with distinct L/R timing & polarity offsets so stereo width feels spatial without comb-filtering artifacts, plus a smooth start/end envelope.
- **Enclosure Tuning**: Match IR parameters to the Contract's Acoustic Enclosure—short warm wood absorption (`0.6–0.9s`) for interiors, crisp slapback & open air (`1.4–2.2s`) for rocky ridges/valleys, long bright tail (`2.4–3.5s`) for vaulted stone chambers.

---

## 3. State & Picture Coupling (Zero-Click Envelopes)

- **Continuous Atmospheric Bed**: Layer filtered pink/brown noise beds modulated by slow LFOs or wind-gust envelopes alongside an ambient harmonic drone/voice palette tuned to the world's culture and mood (never force one fixed instrument set onto unrelated genres).
- **Continuous State Hooks**: Expose `setScene(id)`, `setProgress(0..1)`, and `setIntensity(0..1)` (plus optional quantized beat scheduling) so harmonic density, resonator overtones, filter cutoff, and spatial balance evolve smoothly as mechanisms align, weather shifts, or tension rises.
- **Zero-Click Envelopes & Foley**: Always ramp gains (`setTargetAtTime` or `linearRampToValueAtTime` >= `5ms` attack/release) to eliminate pops/clicks. Differentiate interaction cues and footsteps by physical surface (e.g., frosted timber thud vs. granite crunch vs. wet puddle splash) and stereo pan (`StereoPannerNode`).
- **Mobile Lifecycle Hardening & Zero-Cost Loops**: Lazily init `AudioContext` + master limiter (`-14 dB, 8:1`) via `requestIdleCallback`, decode buffers via `OfflineAudioContext` before user wake, prime a single silent-WAV `<audio>` element on first gesture, fade smoothly on `visibilitychange`/`pagehide` via `cancelAndHoldAtTime`, enforce polyphony/cooldown caps (`MAX_VOICES = 96`, `MIN_GAP = 25 ms`), and pre-render wavering ambient loops with exact **integer oscillator cycles** (Haas-widened) or echo-synced lowpassing delays and `19 Hz` square-LFO stick-slip creaks.

---

## 4. Offline Mastering & WAV Serialization (`cinema` / `dual`)

When rendering the offline film soundtrack (`0..duration` seconds @ 48kHz):
1. Schedule timeline-locked foley, camera-proximity swells, and harmonic beats with smooth `>= 0.4s` fade-in and `>= 0.6s` fade-out.
2. **RMS Normalization & Soft-Clip Safety**: Measure rendered stereo RMS, normalize toward `-15 dBFS` (`targetRms ~ 0.178`, capping extreme gain on quiet scenes), and pass samples through `Math.tanh(x * 0.92) * 0.96` so peaks stay safely below `0 dBFS` (`max_volume <= -0.3 dBFS`).
3. Serialize interleaved 16-bit signed PCM stereo RIFF WAV (`44`-byte header + data).
