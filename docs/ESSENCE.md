# Distilled Essence: Photorealistic, Ultra-Lean Procedural Three.js for Film & Playable Games

This document synthesizes the highest-leverage architectural, rendering, audio, and QA techniques extracted from five zero-asset (or ultra-low-asset) Three.js repositories, proving how **~20% of the engineering patterns deliver ~85% of photorealistic cinema quality AND a full playable 3D game in under 1,800 lines of code**.

---

## 1. Cross-Repository Architecture Matrix

| Project | Inspected Source LOC | Primary Medium | Lighting & Shading Core | Post-FX Pipeline | Procedural Assets & Audio | Film & QA Harness |
|---|---:|---|---|---|---|---|
| **canopy-passage** | 11,268 (`src/`) + 945 (`film/`+`review/`) | Interactive Walk + 30s Film | Dual-scale PMREM IBL + `256×460` sky-visibility `DataTexture` + 23-step `Data3DTexture` volumetric air + sun-ray canopy pruning | Reversible HDR compression (`L/(1+Y)`), half-res 3-scale HBAO, tangent-walk edge AA, 8-tap foreground DoF, ACES | Canvas2D/ImageData leaf & humus atlases; 100% procedural WebAudio (`AudioContext` + `OfflineAudioContext` lookahead) | CDP `capture.mjs` -> `ffmpeg`; 8-mode CDP `review/capture.cjs` + Node `geometry-budget.mjs` |
| **shiomi-pier** | **2,879** (`src/*.js`) + 249 (`scripts/`+`test/`) | 45s Rainy Bus Short + Interactive View | Dual `256²` cabin cube-probes + conditional planar `Reflector`s + `onBeforeCompile` wet deck & slab seams + GPU camera-torus rain | HalfFloat MSAA, half-res bilateral Contact AO (10 golden-angle taps + R2 jitter), 0.25× separable bloom, camcorder ACES finish | `Parts` geometry-merging batcher; 15+ Canvas2D CJK signs; dual live/`OfflineAudioContext` 48kHz `BusSound` | Playwright + CDP JPEG q97 (`render-film.mjs`) + 60Hz `film-audio.js` -> 1080p MP4; Node `Raycaster` clearance tests |
| **room-at-dawn** | 2,028 (16 core files; excl. `bake/`/`parts/`) | Photoreal Bedroom (45s 4K HDR10 Film + FPS Walk) | Per-vertex CPU path-traced GI (`gi`/`gd`/`giB`) + box-projected PMREM; two-scale `wallFx` plaster/oak maps | HalfFloat MSAA, half-res 14-tap IGN Contact AO + bilateral blur, 6-mip tent/cross bloom, Uchimura SDR/HDR10 grading, **Halton sub-frame accumulation** | SDF-clamped `roundedBox` + `maxEdge` tessellation; heightfield -> Sobel normals; recorded `.m4a` audio | Vite `/api/ff/frame` `Blob` streamer -> `ffmpeg`; Puppeteer chunked `film.mjs` + `shot.mjs` |
| **crimson-loong** | 3,952 (12 core files; excl. creature/flora modules) | 90s Pure-Code Loong Cinema | Global `ShaderChunk` cloud-shadow & storm-tear injection + analytic 2-medium `clFog` + oblique planar water mirror + sub-pixel ripple transfer | HalfFloat MSAA, half-res 12-tap IGN AO, 4-level Karis bloom, 0.25× shadow-marched sun shafts, Stephen Hill ACES + split-tone | Zero-dep SDF + Surface Nets (`SD.mesh`); GPU-baked normal/cavity maps; Blob-Worker 44.1kHz procedural score + picture-driven foley | Pure `f(t)` timeline + `capd.mjs` raw CDP WebSocket daemon + Pillow contact sheets |
| **saltline-fable-5.2** | ~686 KB / 2,011 minified JS lines (17,309 formatted) | Playable Rainy-Port FPS | Custom Vogel-disk PCSS shadows + `SALTLINE_SKY` + clamped PMREM + oblique wet-apron planar reflections + global `h3` rain-wetness patch | 12-pass HDR chain: `texelFetch` half-res depth, IGN HBAO, 2-lobe HG shafts, camera-velocity motion blur, 6-mip Karis bloom + streak, ACES/AgX blend, FXAA | GPU GLSL3 MRT texture baker (29 surfaces); Canvas2D stencil/decal atlases; 46 time-sliced WebAudio generators + dual procedural IRs | `?show=<mod>` isolated showcases + `?bench` profiler + shader error auto-degradation |
| **Megasu/jimao-3a-game (Saltline V1)** | 1,422,131 B (`6,215` lines; authored JS `671.7 KB` + CSS `32.0 KB`) | Localized Rainy-Port FPS + Mobile Touch | `saltline-apron-3` wet deck + `F0` dielectric shift (`0.075`) + direct-specular clamp (`vec3(40.0)`) + `saltline-gulls` GPU vertex-shader flock | Directional `.m-veil` reading scrim (`0..72%`), context-hiding hurt HUD, world-space objective diamond pins, `prefers-reduced-motion` | Procedural firearms/ADS/recoil kinematics, CJK Canvas2D typography, combat-intensity adaptive music + spatial SFX | Inline `几猫性能测试` P99 frame-time HUD & WebGL error collector (`window.__errors`) |
| **The Clockmaker's Heart** (`6MjtQjf4ee1ZZjEpafaEpa`) | 1,189,238 B (`5,554` lines; authored JS `918.6 KB` / `1,798` lines + Three `227.6 KB`) | Clockwork Giant Repair / Mechanical Puzzle (`Archetype 2`) | Vertex-channel patina (`wear/cavity/anisotropy`) + cavity oil film + cut-vs-brushed normals + `cm-crystal` Fresnel glass (`0.035 + 0.6*cFr`) | Warm brown-umbra bilateral AO, dual-layer CoC bokeh + iris sprite pass, hue-preserving Stephen Hill ACES, high-passed PCG TPDF grain | Physical two-layer gear mesh solver + `_labelTexture` (`1024×128`) + 72 BPM state-coupled `AudioContext`/`OfflineAudioContext` engine | Named anatomical clearance bounds (`lungs`, `crown`) + LOW/MEDIUM/HIGH detail switcher |
| **Tidewright** (`JTgyEMn7sn1q2riWrMb7D4`) | 683,877 B (`10,186` pure authored WebGL2 lines across 12 modules; 0 Three.js) | Coastal Sailing & Beacon Kindling (`Archetype 1/3`) | Shared `Env` UBO + matching CPU/GPU Gerstner waves + shared `256²` RGBA noise atlas (`fbm/Worley/white`) + texel-snapped wake FBO | HDR composite + optional anisotropic **Kuwahara** painterly pass (`variance floor`, mip LOD bias) + lightning `flash` bloom | Baked `uWorldMap` SDF coast/depth/shadow lookup (`30-world.js`), articulated boat/buoys, `genIR` 2-pole LP stereo convolution reverb | Frame-time auto quality stepper + deterministic `TW.state.t` simulation decoupler |
| **ttillberg/codevember-2026** (24 live WebGL2/WebGPU days, 265 PRs) | 24 standalone Vite + TS experiments (`02`–`30`, zero shared pkg) | Multi-Genre Interactive WebGL2 / Raw WebGPU Studies (`Melt`, `Moss`, `Feather`, `Kelp`, `Erosion`, `Veil`, `Burrow`, `Hive`, `Portal`, `Dissolve`) | Hybrid multi-pass ice/water refraction + Beer-Lambert (`03`/`17`), `128³` WebGPU Navier-Stokes + acrylic/steel cutaway (`30`), 11k vertex-hinged feathers (`12`), invisible metric blockout -> Monet brushstrokes (`29`) | Frame-0 drafting-paper wireframe + `create*PipelineAsync` + `settle()` gate (`25`/`30`), depth-tolerant smudge (`29`), half-res water/caustics & Karis bloom | Single 3cm SDF grid driving Surface Nets + roots/rays (`27`), `1024²` pre-baked flora (`17`), split `+`/`-` morph targets + zero-readback GPU coats (`28`), live `AudioNode` tap + ElevenLabs/WebAudio | **Rubens' Workshop** Master/Agent cadence: `RESEARCH.md` (`?` unknowns), before/after `hstack` PRs, `?fps`/`?perf` pass ablation, `?lite` pixel LOD, `demo.md` -> `screengrab`/`x.mp4` |

---

## 2. The 8 High-ROI Pillars ("20% Code -> 85% Realism + Dual Film/Game")

### Pillar 1: Seeded Determinism + Pure `f(t)` Core
- **Why**: Sharing 100% of world code between a playable 60fps game and an offline frame-by-frame 1080p film renderer requires zero unseeded `Math.random()` and stateless deterministic evaluation at any timestamp `t` in film mode (`shiomi-pier/src/route.js`, `crimson-loong/src/88_film.js`, `room-at-dawn/src/core/rng.js`).
- **Recipe**: Mulberry32 `RNG` with `.fork(label)` + pre-integrated phase/motion tables (`windPhase(t)`) + Fritsch–Carlson monotone cubic splines or smoothstep camera beats.

### Pillar 2: Micro-Beveled Procedural Geometry + Merging/Instancing
- **Why**: Sharp 90° Three.js `BoxGeometry` edges scream "programmer CG" because real edges catch specular rim highlights.
- **Recipe**: `roundedBox(w, h, d, r, seg)` (`room-at-dawn/src/core/geo.js`, `saltline`) SDF-clamps corners and computes smooth analytical normals in ~35 lines; combine with `catenaryTube` for overhead wires/cables, `latheProfile` for lamps/bollards/beacons, and `InstancedMesh` / `mergeGeometries` (`Parts` in `shiomi-pier/src/geometry.js`) to hold draw calls low.

### Pillar 3: Procedural PBR Texture + Signage Synthesis (Canvas2D + Heightfield Normals)
- **Why**: Zero external `.png`/`.jpg` assets, instant load, crisp localized storytelling.
- **Recipe**: Generate scalar height/wear fields via periodic FBM (`rng.js`) + Canvas2D typography/stencils (`shiomi-pier/src/lettering.js`, `saltline`), then convert height -> tangent-space `normalMap` via central differences (`room-at-dawn/src/core/tex.js`) and pack/derive `roughnessMap` so puddles, wear tracks, and micro-bevels respond physically to light.

### Pillar 4: Shared `onBeforeCompile` Atmosphere, Wetness & Rain Ripples
- **Why**: Instead of maintaining 20 bespoke `ShaderMaterial`s, patch standard Three.js PBR materials (`MeshStandardMaterial`) uniformly from one source of truth (`crimson-loong/src/05_glsl.js`, `saltline` `h3`, `shiomi-pier/src/surfaces.js`).
- **Recipe**:
  1. Inject `vWorldPos` & `vWorldNormal`.
  2. **Rain wetness & puddles**: Compute 2-octave FBM puddle mask on upward-facing surfaces (`vWorldNormal.y > 0.7`); darken wet albedo (`mix(1.0, 0.42, wet)`), collapse roughness (`mix(roughnessFactor, 0.06, puddle)`), and flatten micro-normal jitter in water pools.
  3. **Gaussian-derivative raindrop ripples (`saltline` `gRipple`)**: 2–3 rotated tile grids emitting expanding concentric rings `ring = x * exp(-x * x) * 2.3` (`x = (d - r) / w`) perturbed directly into `normal`!
  4. **Analytic two-medium height fog + aerial haze (`crimson-loong` `clFog`)**: Dense exponential harbor/ground mist (`exp(-y / H)`) + subtle uniform air haze + forward-scattering sun/dawn glow.
  5. **Vertex wind sway** (`opts.wind > 0`) for coastal pines, reeds, and hanging lanterns.

### Pillar 5: Moody Warm-vs-Cool Lighting Grammar + Volumetric Cones + Shimmering Water
- **Why**: Daylight flat-lit scenes expose geometric simplicity; wet pre-dawn/dusk lighting with strong warm practicals against cool blue-slate ambient air makes even simple geometry look cinematic (`shiomi-pier`, `saltline`, `crimson-loong`).
- **Recipe**:
  - Hemisphere/sky dome (`dawnSky` gradient + backlit FBM cloud horizon lift) providing cool indigo/slate fill.
  - Warm amber/vermilion practical lanterns (`#ff9c42` / `#ff5522`) + `AdditiveBlending` soft **volumetric light cones** (`smoothstep` rim fade + vertical attenuation + depth-soft feel) for streetlamps, lighthouse beams, and drone searchlights.
  - Dark harbor water with animated multi-wave normals + Fresnel sky reflection + **broken vertical light-column reflections** of pier lanterns & beacons (inspired by `shiomi-pier/src/street.js` & `harbor.js`)—huge realism at a fraction of full-scene planar mirror cost!

### Pillar 6: Zero-Addon HalfFloat HDR Post-FX + Multi-Sample Halton Sub-Frame Accumulation
- **Why**: Three.js built-in `EffectComposer` + `UnrealBloomPass` is bulky and misses Contact AO and DoF. All 4 top cinematic repos write a compact custom `HalfFloatType` quad pipeline.
- **Recipe**:
  1. Render scene to `HalfFloatType` RT with `DepthTexture` (`renderer.toneMapping = THREE.NoToneMapping`).
  2. **Half-res Contact AO** (`room-at-dawn/src/render/pipeline.js` `AO_FS` + `AOBLUR_FS`): Discontinuity-aware view-space normal reconstruction + IGN-jittered golden-angle hemisphere taps + separable depth-weighted blur + highlight attenuation (`1.0 - smoothstep(0.6, 2.5, l)`). Grounds crates, bollards, beacons, and puddles.
  3. **4–5 Mip Karis-Weighted Bloom** (`DOWN_FS` / `UP_FS` from `crimson-loong` & `room-at-dawn`): Suppresses single-pixel HDR fireflies while giving lantern/beacon/lighthouse halos soft cinema glow.
  4. **AgX / Uchimura Filmic Grade** (`FINAL_FS`): Filmic curve with highlight desaturation + subtle aspect-corrected vignette + subtle film grain + letterbox matte (in film mode).
  5. **Halton Sub-Frame Accumulation (`room-at-dawn/src/main.js:makePrep`)**: For offline film frames (`renderAccumulated`), accumulate `N` jittered sub-frames using Halton bases `(2,3)` for oblique-frustum sub-pixel AA (`m[8] += (2*jx)/w - (m[0]*lx)/focus`), Halton bases `(5,7)` for circular thin-lens DoF aperture offset, and shutter-window `uTime` jitter for natural motion blur!

### Pillar 7: Dual-Context Procedural WebAudio (`AudioContext` + `OfflineAudioContext`)
- **Why**: Using identical synthesis primitives for live gameplay (`AudioContext`) and 48kHz stereo offline film WAV export (`OfflineAudioContext`) eliminates external audio files and guarantees frame-locked A/V sync (`shiomi-pier/src/sound.js`, `canopy-passage/src/sound/field.js`).
- **Recipe**: Seamless noise buffers (pink/brown rain + wave swell filters), randomized droplet ticks, low lamp hum, detuned foghorn, harmonic beacon chimes, EMP discharge zap, footsteps, and an ambient pentatonic pad rendered cleanly to a 16-bit RIFF WAV `ArrayBuffer`.

### Pillar 8: Automated Visual QA & Frame-by-Frame Capture
- **Why**: Blindly writing shaders without inspecting rendered PNGs leads to broken exposure, floating props, or WebGL warnings.
- **Recipe**: Headless Chrome (Metal WebGL 2) driven by `playwright-core`:
  - `review.mjs`: Captures key shots + Game HUD into a contact sheet, asserts zero console/shader errors, non-black pixel luminance, and tests interactive FPS controls.
  - `render-film.mjs`: Seeks `window.__FILM__.seekFrame(i)` across all frames, pipes PNG/RGBA directly into `ffmpeg-static` stdin (`libx264`, `yuv420p`, `crf 17`), and muxes the offline 48kHz WAV (`aac 192k`).

### Section 2.9: Three-Games Wave Additions (Patina, GPU Fauna, Optical Polish, Buoyancy & State-Coupled Audio)
1. **Vertex-Channel Material Patina & Specular Safety (`The Clockmaker's Heart`, `jimao-3a-game`)**: Pack `(wear, cavity, anisotropyMask)` into vertex colors (`vColor`) to drive procedural tarnish, dark glossy oil in tight recesses (`smoothstep(0.6, 0.95, gCav)`), pale burnished edge wear, and directional cut-vs-brushed micro-normals without extra texture fetches; on wet surfaces shift dielectric `specularColor` toward `0.075` and clamp `reflectedLight.directSpecular <= 40.0` before Bloom to eliminate single-frame firefly sparkles.
2. **Zero-CPU GPU Wildlife Flocks & Optical Water/Wake Tricks (`jimao-3a-game`, `Tidewright`)**: Drive orbiting/flapping seabirds purely in `#include <begin_vertex>` via per-instance `aOrbit` + `aPar`; share one `256²` tiling `RGBA8` noise atlas (`fbmA, fbmB, Worley F1, white`) and baked `uWorldMap` coast/depth/shadow lookup (`Tidewright`) plus texel-snapped toroidal scrolling wake FBOs (`round(pos/texel)*texel`) and thin-Fresnel `cm-crystal` glass (`a = 0.035 + 0.6*pow(1-NdotV, 3)`).
3. **Color-True Post-FX, Asymmetric Scrims & State-Coupled Convolution Audio (`The Clockmaker's Heart`, `Tidewright`, `jimao-3a-game`)**: Warm-umbra bilateral Contact AO (`brown umbra` instead of muddy black), hue-preserving brass/gold highlight roll-off, 4-neighbor high-passed PCG blue-noise grain + TPDF 8-bit dither, unidirectional `.m-veil` title reading scrims, context-hiding HUD modules (`opacity: 0` until needed), and decorrelated L/R `genIR()` convolution reverb coupled to live state (`setScene`, `setProgress`, `setPuzzle`/`setIntensity`).

### Section 2.10: Codevember 2026 & Rubens' Workshop (鲁本斯画室) Wave
1. **Rubens' Workshop Master/Agent Cadence & `RESEARCH.md` Grounding**: Separate creative direction/taste/critique/push (human master) from isolated scoped artisan execution (AI agent); keep projects independent under Rule-of-Three isolation (`docs/AGENTS.md`) and lock historical/botanical/architectural metrics up front in `RESEARCH.md` with explicit `?` markers for unknowns (`29/RESEARCH.md`).
2. **Visual Before/After PR Loop & Declarative `demo.md`**: Capture baseline stills prior to visual edits, attach `ffmpeg hstack` side-by-side diffs to changes, script 10s/60s showcases via human-readable `demo.md` (`drag`/`move`/`key`/`wheel`), audit `5×1` / `5×2` contact strips, and record interactive WebAudio via `AudioNode.prototype.connect` -> `MediaStreamDestination`.
3. **Frame-0 Registered Wireframe + `settle()` Gate + Zero-Readback Startup**: Eliminate cold shader stutters with an instant `1:1` perspective wireframe loader over millimeter paper (`30` PR `#254`, `W` live blueprint mode), async pipeline compilation, a `settle()` gate holding until `24` frames `< 40 ms` (`25` PR `#257`), zero-readback GPU canvas texture uploads, plus `?fps` / `?perf` pass ablation and `?lite` mobile pixel-size LOD (`28` PR `#263`).
4. **Hybrid Optical Layering & Single-Field Reuse**: Combine dissimilar optical passes (`03/Melt` solid inner fruit + Beer-Lambert ice + post-pass droplets; `30/Dissolve` dynamic clear acrylic front / brushed steel back) instead of forcing one shader everywhere, and reuse one 3D SDF grid for meshing, anchoring, collision, and rays (`27/Burrow`).
5. **Articulated Craft & Expressive Micro-Motion**: Use root-hinged vertex shader feathers + `40–95 ms` min-jerk gaze saccades (`12/Feather`), split signed `+`/`-` morph targets avoiding chord shrinkage (`28/Hive`), or scatter oriented brushstrokes over an invisible 3D blockout with depth-tolerant smudge (`29/Portal`).
6. **Monochrome Touch-First Chrome**: Reserve all color for the 3D scene (`#e6e6e8`/`#1c1c1c` or dark/`#f4f4f2`), enforce `user-select: none` / `-webkit-touch-callout: none` across the viewport, expose `?clean` and `?settings`, and provide full 1-finger/2-finger touch parity for every modifier drag (`05/Moss`, `19/Erosion`).

---

## 3. What We Deliberately Cut (80% Complexity Avoided)

| Omitted Technique | Source Repo | Why We Cut It for a Lean Dual Cinema/Game Micro-Engine |
|---|---|---|
| CPU path-traced per-vertex GI baker (`three-mesh-bvh` + `gi.bin` 13MB) | `room-at-dawn` | Requires 20–30 min offline bake & static geometry; dynamic Contact AO + sky/practicals + water reflections work in real time for both interactive games and films. |
| 160×132 CPU semi-Lagrangian fluid foam solver + 5 SDF water minnows | `canopy-passage` | Hyper-specific to a static waterfall plunge pool; procedural flow/ripples + Fresnel light columns handle coastal water at <10% of the code. |
| 900+ LOC millimeter-tuned bus/hull coordinates or 250-LOC CSG rifle | `shiomi-pier`, `saltline` | Over-specialized to one vehicle/weapon; modular `roundedBox` + `latheProfile` + `catenaryTube` kits give clean architectural & prop silhouettes rapidly. |
| Jump-flooded bathymetry + 520-iteration SOR flow + `scanDragons()` tables | `crimson-loong` | Overkill outside serpentine creature splines and enclosed karst pools. |
| 29 separate GLSL3 MRT surface shaders + 46 audio coroutines + A* quadruped IK | `saltline` | Excellent for an 8-hour LLM FPS showcase, but 6–8 parameterized PBR kinds + 10–12 focused procedural SFX + aerial searchlight drones keep authored `src/` readable and **≤ 1,800 lines**. |
