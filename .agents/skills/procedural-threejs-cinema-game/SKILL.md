---
name: procedural-threejs-cinema-game
description: >-
  Builds high-craft procedural Three.js or WebGL 2 worlds that run as a cinema short with 48kHz stereo procedural audio, a playable 3D game, or both simultaneously across arbitrary themes, genres, and visual aesthetics.
---

# Procedural 3D Cinema & Game Craft (v4.5)

Build deterministic, zero-bloat 3D worlds where light, material craft, silhouette, motion, and acoustic space
reinforce one another—delivered as **Cinema-Only**, **Playable Game-Only**, or **Dual Cinema + Game**.

---

## 1. Pre-Flight World & Style Contract (Mandatory Before Coding)

Before creating source files, commit in writing to these **7 prompt-derived parameters**.
Never copy a fixed palette, shot count, duration, or directory template from an unrelated work:

1. **Delivery Mode** (`cinema-only` | `game-only` | `dual`):
   Choose whether the output delivers an offline film short, an interactive 3D world, or both from one codebase.
2. **Engine & Asset Tier** (`Three.js PBR+Patch` | `Three.js WebGPU+TSL` | `Pure WebGL2 UBO`) + (`Mode A Procedural` | `Mode B Hybrid .glb`):
   Select Three.js PBR patching (default), opt-in Three.js r187+ `WebGPURenderer` + TSL node graph (with `forceWebGL: true` WebGL2 fallback), or a zero-dependency shared-UBO WebGL2 pipeline, plus procedural vs. `.glb` assets.
3. **Aesthetic Finish** (`photoreal-filmic` | `painterly-kuwahara` | `stylized-cel` | `architectural-minimal`):
   Lock the visual rendering target up front so lighting, normals, and post-FX align cleanly.
4. **Camera & Control Grammar** (`first-person` | `third-person` | `orbit-diorama` | `vehicle-ride`, or `none` if `cinema-only`):
   Match traversal physics, collisions, and camera rigs to the world's genre.
5. **Light Polarity & Participating Medium**:
   Specify key vs. fill contrast (e.g. cold twilight vs. warm oil lamps, dusty sunbeams vs. warm umbra) and air/water medium.
6. **Hero Craft & Material Grammar**:
   Specify primary architectural/natural silhouettes, structural anchor points, and surface finishes.
7. **Acoustic Enclosure & Kinetic Focal Subject**:
   Specify the physical reverb space (open ridge, harbor, vaulted stone, timber cabin) and signature kinetic/gameplay loop.

### Mode, Asset & Packaging Routing Rules
- **No Dead-Weight Mode Tax**:
  - Build timeline `f(t)`, Halton accumulation, offline 48kHz WAV, and MP4 capture ONLY when `cinema` is active.
  - Build player controller, input probes, and HUD ONLY when `game` is active.
  - In `dual` mode, share >=95% of world, lighting, shaders, and audio across both modes.
- **Mode A (Pure Procedural)**: Zero external `.glb`/`.png`/`.jpg`/`.hdr`/`.wav`/`.mp3` files.
- **Mode B (Hybrid `.glb` / Draco)**:
  - Mandatory whenever the prompt requires **realistic human figures, classical statues, busts, or complex figurative creatures**.
  - Never approximate human anatomy with coarse `48³–64³` pure-JS voxel SDFs (they read as clay mannequins).
  - When working strictly asset-free without `.glb` files, design non-figurative focal landmarks instead.
  - Bundle `.glb` hero assets via `tools/build.mjs` (`Bun.build` with `.glb` data-URI or clean static serving) and auto-register `Box3` bounds.
- **Genre & UI Hygiene**: Match dynamic actors, props, audio palette, and HUD strictly to the prompt's genre—never insert sci-fi patrol drones or combat meters into peaceful, historical, or puzzle worlds. Always include `<link rel="icon" href="data:," />` in `index.html`.

---

## 2. Capability Matrix & Progressive-Disclosure Map

Activate **only** the subsystems your Contract requires:

| Contract Selection | Activated Subsystems & Invariants |
|---|---|
| `cinema-only` / `dual` | Stateless `StateDecoupler` `f(t)`, Halton AA/DoF/shutter blur, 48kHz `OfflineAudioContext` WAV, CDP -> `ffmpeg` MP4 |
| `game-only` / `dual` | Bounded `dt` kinematics, matched Camera/Control Grammar, `.m-veil` & context-hiding HUD, automated input probes |
| `Three.js PBR+Patch` | `PMREMGenerator.fromScene` IBL, `onBeforeCompile` + `customProgramCacheKey` shared atmosphere, `InstancedMesh` |
| `Three.js WebGPU+TSL` | `WebGPURenderer` async `gl` init + WebGL2 fallback, conditional `mrt()`, persistent `uniform()` tuners, `RenderPipeline`, `compute()` storage buffers, MRT `compileAsync` |
| `Pure WebGL2 UBO` | Zero-Three.js shared `Env` UBO across terrain, water, props, and post-FX shaders |
| `photoreal-filmic` | Dual-scale `512²` Sobel PBR / `256²` noise atlas, `>= 32`-seg smooth curves, warm-umbra AO, Karis bloom |
| `painterly-kuwahara` / `stylized-cel` | Anisotropic Kuwahara (variance floor + mip LOD bias) or cel bands; clean tonal planes over noisy bump maps |
| Water / Wet Exterior | Opt-in `0.5×` `HalfFloatType` `LinearFilter` planar reflector, Beer-Lambert tint, wet `F0` / ripples / wake FBO |

Read the matching reference modules before implementing each layer:
- [01-visual-grammar.md](./references/01-visual-grammar.md) — Shared atmosphere/UBO, WebGPU/TSL conditional MRT & post-TRAA `OVERLAY_LAYER`, raymarched SDFs, analytical beams, oblique/`setViewOffset` portals, Airy thin-film LUT, Halton accumulation.
- [02-craft-and-materials.md](./references/02-craft-and-materials.md) — Silhouettes, SDF kits, Surface Nets, Mode B `.glb`, `vColor` patina, GPU indirect compaction, 32-bit voxel morphology, CSG slicing/peeling, worker-streamed mips.
- [03-motion-and-play.md](./references/03-motion-and-play.md) — Mulberry32, `StateDecoupler`, `SettingsStore` ref split, rubber-band `CameraLimits`, PBD+Rapier impulses, compute depth-median AF, MediaPipe CPU-worker hands/head tracking.
- [04-acoustic-space.md](./references/04-acoustic-space.md) — Dual `AudioContext`/`OfflineAudioContext` synth, `genIR` reverb, mobile lifecycle hardening, voice caps, integer-cycle loops, state/picture coupling, WAV export.
- [05-qa-and-capture.md](./references/05-qa-and-capture.md) — `?show=` isolation, OS-portable sequential WebGL2, live scene-graph invariants, multi-ray `Box3` LOS, auto-projected `1:1` crops, `hstack` proof, 5-axis Critic, PBO+WS MP4 capture.
- [06-archetype-lenses.md](./references/06-archetype-lenses.md) — Composable domain lenses (Exploration & Fauna, Mechanism & Puzzle, Vessel & Fluid, Tactical/Stealth, Cinema Direction).
- [07-workshop-and-craft-patterns.md](./references/07-workshop-and-craft-patterns.md) — Rubens' Workshop Master/Agent split, `RESEARCH.md` (`?` unknowns), `Frame-0` wireframe + `settle()` + MRT `compileAsync`, `readRenderTargetPixelsAsync` gate, `useDispose`, `?fps`/`?perf`/`?lite`, `demo.md`.

---

## 3. Five Orthogonal Core Laws

### Law I — Visual Grammar & Energy Conservation
- **Single Atmosphere Source**: Couple sky/hemisphere fill, directional/practical keys, PMREM IBL (`fromScene`), and participating fog through one shared source (`onBeforeCompile`/`ShaderChunk` or WebGL2 `Env` UBO). Never flat-light unadorned primitives.
- **Contrast-Safe Mediums**: Separate low-altitude valley/ground mist from upper-air haze and cap high-altitude fog attenuation (`<= 0.72`) with restrained forward scatter so distant silhouettes keep crisp figure-ground contrast.
- **Physical Specular Safety**: Clamp direct specular (`<= 40.0`) before bloom and shift wet dielectric `F0` toward `0.075` to eliminate single-frame firefly sparkles.
- **Driver-Safe HDR Post-FX**:
  - Keep `HalfFloatType` sample and reflection RTs on `LinearFilter` (`generateMipmaps: false`), using manual downsample FBO pyramids for bloom.
  - Pair half-res **warm-umbra** bilateral Contact AO and Karis-weighted bloom with **hue-preserving tone mapping** (blended lum/channel ACES/AgX/Uchimura), post-TRAA `OVERLAY_LAYER` separation for unblurred sparks/shafts, and 4-neighbor high-passed TPDF blue-noise grain.
  - Keep HDR scene lighting linear and independent from optional Kuwahara or cel stylization passes.

### Law II — Silhouette, Craft & Material Hierarchy (Macro -> Meso -> Micro)
- **Zero Bare Primitives**:
  - Ban un-beveled `BoxGeometry` edges and single-primitive cones/spheres for terrain or foliage.
  - Build props and architecture from `roundedBox`, `latheProfile` (`>= 32` segs), `archRib` (`>= 32` segs), `catenaryTube`, sculpted multi-lobe terrain, branching skeletons + `InstancedMesh` alpha-cutout leaf cards, and SDF + Surface Nets (`SD.mesh`) for organic non-figurative stone.
- **Recessed Depth & Open Optics**:
  - Construct doors and windows with `>= 0.25m` recess depth, mullions/lintels, and real interior props behind thin-Fresnel glass—never flat glowing stickers.
  - Expose glowing beacon/lantern optics inside open gallery cages rather than burying them inside opaque cylinders.
- **Meso & Micro Craft**:
  - Batch static geometry (`mergeGeos` / `InstancedMesh`) to keep draw calls lean.
  - Pack `(wear, cavity, anisotropyMask)` into `vColor` for glossy dark cavity oil and burnished edges without extra texture fetches; pair with integer-period `512²` Sobel PBR maps, a shared `256²` `RGBA8` noise atlas, and crisp Canvas2D diegetic typography.
- **Zero-CPU Living World**: Drive flocks (`aOrbit`/`aPar`), wind sway, precipitation, and Gerstner waves in vertex shaders, and use texel-snapped toroidal wake FBOs + baked `uWorldMap` SDF lookups for vessel/fluid worlds.

### Law III — Time, Motion & Interaction Architecture
- **Seeded Determinism**: Ban `Math.random()`. Use forked Mulberry32 (`rng.fork(label)`) and pre-integrated phase tables (`windPhase(t)`).
- **Unified `StateDecoupler`**:
  - *Cinema active*: Pure stateless `f(t)` evaluation (monotone Fritsch–Carlson splines or smoothstep beats) enabling random-access seeking, Halton `(2,3)/(5,7)` sub-frame AA/DoF/shutter blur, and zero CSS `transition` lag on seeked overlays. Derive shot count, duration, and aspect ratio from the story.
  - *Game active*: Bounded `dt` simulation (`<= 0.05s`) with spring-damped kinematics, pointer-lock + click-drag look fallback, and genre-authentic lenses from [06-archetype-lenses.md](./references/06-archetype-lenses.md).
- **Clearance-First Parametric Layout**: Derive walls, pillars, planters, foliage, submerged pedestals, roof purlins (zero overhanging stubs), and catenaries from shared metric bounds (`Y-up`) so nothing floats, sinks, or clips.
- **Unobtrusive Diegetic UI**: Use asymmetric unidirectional `.m-veil` reading scrims, keep inactive HUD modules hidden (`opacity: 0`), and honor `@media (prefers-reduced-motion: reduce)`.

### Law IV — Acoustic Space & Picture/State Coupling
- **Single-Source Dual Audio**: Share identical procedural synthesis primitives across live `AudioContext` and deterministic 48kHz stereo `OfflineAudioContext` WAV export (when `cinema` is active).
- **Enclosure & Continuous Coupling**: Match decorrelated L/R `genIR` convolution reverb to the Contract's Acoustic Enclosure; modulate filter cutoff, harmonic density, and surface-aware foley via `setScene`, `setProgress`, and `setIntensity` with zero-click envelopes and RMS + `tanh` peak safety.

### Law V — Anti-Failure Invariants & Non-Gameable QA
- **Inspect Parts First**: Verify isolated hero assets, joints, and shaders via `?show=<module>` before full scene assembly, and capture visual before-frames prior to modifications for side-by-side (`hstack`) proof.
- **Zero-Stutter Loading & Resilience**: Pair a `Frame-0` perspective wireframe loader with `settle()` warm-up + MRT `compileAsync` + pre-reveal FPS probe (`24` frames `< 40 ms`), zero-readback GPU canvas texture uploads, `window.__errors` collection, `?fps`/`?perf`/`?lite` diagnostics, and a frame-time P99 auto-quality stepper (`LOW`/`MEDIUM`/`HIGH`).
- **Non-Gameable Built-In Watchdogs (`tools/`) — 100% Pure Bun Runtime**:
  - Run `bun <skillDir>/tools/inspect-static.mjs <projectDir> --style <aesthetic>` *while authoring* (`~0.14s`, zero deps) to catch bad signage UVs, blob canopies, low-seg curves, `Math.random()`, unsafe HalfFloat mipmaps, and missing shader cache keys immediately.
  - Build single-file `dist/index.html` with `bun <skillDir>/tools/build.mjs <projectDir>` (`--fast` caches minified Three.js once -> **`~43 ms`** incremental rebuilds vs Vite `~7.4s`; omit `--fast` for final tree-shaken release).
  - Expose `window.__INSPECT__ = { scene, camera, renderer, targets }` (1 line in `main.js`) and run `bun <skillDir>/tools/inspect-runtime.mjs <projectDir>` (via built-in `tools/cdp.mjs` native WebSocket CDP — **zero Playwright**) in Stage 4 to verify live topology, `CanvasTexture` UV span `[0,1]`, per-asset craft density, settled `>= 30 FPS` performance, and auto-projected `512×512` plaque/hero `1:1` crops before Critic review.
  - Pass the **5-axis Independent Critic rubric** with a polish loop required whenever any axis `< 8.0/10` or any critical flaw remains.

---

## 4. Six Cross-Genre Generative Invariants (Quick Audit)

| Invariant | What Must Hold Regardless of Theme or Aesthetic |
|---|---|
| 1. **Silhouette** | Zero un-beveled primitives or blob canopies; smooth curves `>= 32` segs unless intentionally stylized |
| 2. **Depth & Optics** | Recessed openings with real interiors; un-occluded glowing optics inside open frames/cages |
| 3. **Anchoring** | Grounded props flush (`<= 0.02m`); submerged bases `< poolFloorY`; zero beam stubs or clipping foliage |
| 4. **Medium & Tone** | Capped upper-air fog; specular `<= 40`; mood-appropriate dynamic range without unintended washout |
| 5. **Coherence** | Controls, UI, actors, and acoustic enclosure fit the prompt's genre cleanly |
| 6. **Truthful QA** | OS-portable sequential WebGL2, live scene traversal, real input/audio checks, Critic `>= 7/10` |

---

## 5. Modular Layout & Tiered Execution Loop

Organize code cleanly by responsibility—never copy hardcoded file names or import dead modules unused by your Contract:
- **Core Layer**: Seeded RNG, shared coordinate/layout constants, atmosphere/UBO lighting source, HDR post-FX.
- **Opt-In Craft Layer**: Bevel/lathe/catenary kits, Surface Nets (`SD.mesh`), foliage leaf cards, Mode B `.glb` loader, planar reflector, wake FBOs.
- **World & Audio Layer**: Domain-split terrain/architecture/fauna/mechanisms + shared `AudioContext`/`OfflineAudioContext` synth (`genIR`).
- **Delivery Layer**: `StateDecoupler` `f(t)` timeline & CDP->`ffmpeg` capture (`cinema`/`dual`), camera/control grammar & HUD (`game`/`dual`), and live scene-agnostic QA script.

Keep code modular and honest—never pad triangles to hit an arbitrary floor, and never cripple curve smoothness or craft to meet an artificial line cap:
- **Typical Authored `src/` Scope**:
  - ~1,200–2,200 LOC for single-mode or pure WebGL2 worlds
  - ~2,000–3,800 LOC for full dual-mode Mode A Three.js worlds (split `world/` cleanly by domain)
  - `< 1,200` LOC for Mode B `.glb` worlds

### 5-Stage Execution Loop

1. **Stage 1 — Research (`RESEARCH.md`), Contract & Coordinate Lock**:
   - For real sites, paintings, or organisms, log sourced dimensions/facts in `RESEARCH.md` (`?` for unknowns), then write the 7-point Pre-Flight Contract and lock shared metric layout constants (`Y-up`) so props, colliders, focal mechanisms, and cameras align.
2. **Stage 2 — Lean Engine Core & `?show=` Hero Craft**:
   - Implement only the engine modules activated by the Contract; verify hero silhouettes, joinery, patina, and shaders standalone via `?show=<module>`.
3. **Stage 3 — World Assembly, Dynamics & Audio**:
   - Assemble sculpted terrain, recessed architecture, GPU fauna/particles, `StateDecoupler` motion/controls, and dual procedural WebAudio (`genIR` + state coupling).
4. **Stage 4 — Watchdogs, Live QA, Auto-Crops & Critic Loop**:
   - Run `bun <skillDir>/tools/inspect-static.mjs <projectDir> --style <aesthetic>` cleanly (`0` errors).
   - Build single-file production output (`bun <skillDir>/tools/build.mjs <projectDir>`), launch **one** OS-portable headless WebGL2 Chromium process at a time via `tools/cdp.mjs`, and run `bun <skillDir>/tools/inspect-runtime.mjs <projectDir>` PLUS gameplay/audio checks.
   - Visually inspect all stills & auto-projected `1:1` crops via `read_file`, then polish every finding from the 5-axis Independent Critic until all axes clear `>= 8.0/10` (floor `>= 7.0/10`).
5. **Stage 5 — Final Capture / Package Verification**:
   - For `cinema`/`dual`: run `bun <skillDir>/tools/render-film.mjs <projectDir>` (uses **batched in-page WebGL2 Double-Buffered Async PBO + binary WebSocket** with cached clipped-PNG alpha compositing for DOM titles/captions/scrims -> lossless, binary WAV transfer, `--subframes N` override, and `libx264 -crf 17 -preset fast` or `--hw` VideoToolbox), then verify MP4 streams, loudness, inter-frame variance, and 3 extracted frames via `read_file`.
   - For `game-only`: verify single-file `dist/index.html` (`bun run build`), zero console/WebGL errors, and sustained interactive frame rate (`>= 30 FPS`).
