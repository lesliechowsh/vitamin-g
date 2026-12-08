# 05 — Built-In Watchdogs, Scene-Agnostic QA & Critic Rubric

## 0. Built-In Skill Watchdogs (`tools/`) — Run Continuously

Instead of writing fragile ad-hoc checks only at the end, run the Skill's own read-only inspection CLI tools:
1. **During Coding (`< 0.5s`)**:
   ```bash
   bun ~/.gemini/config/skills/procedural-threejs-cinema-game/tools/inspect-static.mjs <projectDir> --style <aesthetic>
   ```
   Flags `CanvasTexture` signage mapped onto meter-scale `roundedBox` UVs, missing `textBaseline = 'middle'`, bare `Math.random()`, `< 32`-seg photoreal curves, blob-canopy primitives, JS SDF humanoids, missing `customProgramCacheKey`, unsafe `HalfFloatType` mipmaps, leaf-atlas mip dark-halo risks, sRGB `DataTexture` missing explicit `flipY` (`DATATEXTURE_SRGB_FLIPY`), and non-portable `--use-angle=metal` flags. Fix every `ERROR` immediately.
2. **After `bun <skill>/tools/build.mjs` (Single Headless Chromium via Native Bun WebSocket CDP)**:
   Expose one lightweight hook in your entry script: `window.__INSPECT__ = { scene, camera, renderer, targets }`, then run:
   ```bash
   bun ~/.gemini/config/skills/procedural-threejs-cinema-game/tools/inspect-runtime.mjs <projectDir> --style <aesthetic>
   ```
   Directly traverses the live WebGL2/WebGPU `THREE.Scene` (including TSL node materials) to verify `0` runtime/shader errors, `0` NaN/degenerate triangles, full `[0.85..1.0]` UV span on every `CanvasTexture` plaque, per-asset triangle/material craft breakdown, sustained `>= 30 FPS` real-time frame rate, 5-ray target LOS (`losAudit`, failing severe occlusion on in-view targets), `1920×1080` luma/contrast audit (`frameStats`, failing blank/collapsed renders), and auto-projected `512×512` `1:1` signage crops (`crop-auto-*.png`).

## 1. Isolated Component Inspection (`?show=<module>`)

Before assembling the full world, support an isolated query parameter (`?show=hero`, `?show=foliage`, `?show=mechanism`) rendering key assets on a neutral studio turntable. Inspect joints, bevels, vertex patina, and shaders standalone first so assembly never hides structural flaws.

---

## 2. Pure-Bun Bundle, OS-Portable CDP WebSocket & Sequential GPU Rule

Build single-file output (`bun ~/.gemini/config/skills/procedural-threejs-cinema-game/tools/build.mjs <projectDir>`) and serve locally via `Bun.serve` (no HMR, no Vite, no Node). Drive headless Chromium natively with `tools/cdp.mjs` (`Bun.spawn` + built-in `WebSocket` + OS-appropriate ANGLE flags), running **at most one headless WebGL process at a time**:
- `darwin`: `['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist']`
- `linux`: `['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']` *(use `--use-angle=gl` / `vulkan` only when hardware EGL/GPU is verified)*
- `win32`: `['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist']`

Always close browser and local server inside `finally`.

---

## 3. Live Scene-Agnostic Invariants (Non-Gameable QA)

Do **not** rely on author-curated QA shadow arrays or hardcoded aesthetic rules (`80k tris`, fixed `meanLuma`, mandatory water reflector). Traverse the **live rendered `Scene`** (or WebGL2 state) directly from the verification harness:

1. **Zero Runtime & Shader Errors**: Assert `0` uncaught `pageerror`, `0` console errors, `0` HTTP 404s, and `0` WebGL shader compile/link errors (`window.__errors.length === 0`).
2. **Live Geometry & Material Integrity**:
   - Traverse every live `Mesh`/`InstancedMesh`: assert `0` `NaN`/`Infinity` vertices and `0` degenerate zero-area triangles.
   - Condition checks on the Pre-Flight Contract's **Aesthetic Finish**:
     - Under `photoreal-filmic`: verify smooth curved hero meshes (`LatheGeometry`/cylinders/arches not tagged faceted) use `>= 32` radial segments; verify opaque non-glass/non-water/non-emissive/non-foliage materials carry surface variation (`normalMap`/`roughnessMap`/`map`/`vertexColors` patina/custom shader), physical linear albedo (`[0.02, 0.88]`, widening upper bound only if high-key snow/chalk is declared), and sane UV stretch (`<= 3.5:1`) on UV-sampled textures (exempting triplanar/world-space shaders).
     - Under `stylized-cel` / `painterly-kuwahara`: verify clean tonal separation and silhouette clarity without requiring photoreal bump maps.
3. **Live Grounding, Solid Overlap & Clearance Sweep**:
   - Compute world `Box3` directly from live solid meshes (excluding terrain, sky, transparent VFX/fog, and declared parent-child joints): flag unanchored floating props (`> 0.03m` above support with no structural anchor) and severe solid-solid interpenetration.
   - Verify `InstancedMesh` foliage transforms do not intrude into solid wall/pillar/interior keep-out bounds.
   - Sweep camera and moving actors across the full cinema timeline (and play perimeter): enforce `>= 0.20m` clearance from solid colliders.
4. **Multi-Ray `Box3` Hero LOS & Intent-Aware Framing**:
   - Cast **5 rays** (center + 4 inset corners/midpoints of the hero target `Box3`) from the shot camera so partial off-center occlusion is caught (`>= 4/5` clear or unobstructed focal core).
   - Verify hero framing matches shot intent (wide/establishing keeps target comfortably inside frame/matte; close-ups frame the focal zone cleanly without unintended edge clipping).
5. **Mood-Conditioned Exposure & Multi-Window Temporal Stability**:
   - Verify non-collapsed histogram (`lumaStdDev > 16`) and zero unintentional blowout (`pctClipped < 5%` for non-high-key moods), calibrated to the declared Light Polarity (nocturnal/alpenglow vs. high-key daylight).
   - Measure 3-frame consecutive diffs across **multiple timeline windows** (early, mid, late—avoiding cut boundaries) to catch Z-fighting and moiré shimmer.
6. **Auto-Projected `1:1` `Box3` Detail Crops**:
   - Project each declared hero/mechanism/foliage `Box3` through the active camera to screen coordinates and center `512×512` `1:1` crops via `ffmpeg-static` directly on the projected subject—guaranteeing detail crops never inspect empty sky.
7. **Playable Input Probes & Audio Verification**:
   - *(When `game` active)*: Dispatch real keyboard/mouse/drag probes matched to the Contract's Camera/Control Grammar; assert measurable camera/avatar movement, solid collision clamping (cannot walk through walls/cliffs), interactive state progression, and median `>= 30 FPS` (`p95 <= 33.3ms`).
   - *(When `cinema`/audio active)*: Verify 48kHz stereo WAV via `ffmpeg volumedetect` (`mean_volume ∈ [-26, -10] dBFS`, `max_volume <= -0.3 dBFS`, `L != R` stereo decorrelation, and measurable envelope dynamics across time).

---

## 4. Structured Independent Art-Director Critic Rubric

Inspect the rendered contact sheet, key shots, HUD state, and auto-projected `1:1` crops via `read_file` in a read-only Critic pass scored **0–10 across 5 axes**:
1. **Silhouette & Multi-Scale Craft**: Articulated bevels/joinery, zero bare primitives, readable micro-detail.
2. **Spatial & Physical Integrity**: Zero floating/clipping geometry, grounded bases, taut anchored cables/beams.
3. **Lighting, Medium & Color Grading**: Motivated polarity, warm/cool separation, contact grounding, controlled highlights.
4. **Composition, Framing & Typography**: Clear focal read, unobstructed hero, high-contrast scrim/title integration.
5. **Style, Genre & Interaction Coherence**: Authentic mood/finish, zero mismatched UI/actors, cohesive world logic.

**Pass Floor & Polish Trigger**: Mandatory polish iteration whenever **any axis scores `< 8.0 / 10`** or any critical spatial/clipping/signage defect appears; never render final MP4 while any axis remains `< 7.0 / 10`. Before modifying any visible feature, capture a matching baseline still and stitch side-by-side `ffmpeg -i before.png -i after.png -filter_complex hstack -q:v 4 before-after.jpg` (plus `5×1` / `5×2` contact strips on clips) for honest visual verification.

---

## 5. Batched Lossless PBO + Cached Overlay Capture *(When `cinema` Active)*

Use `bun ~/.gemini/config/skills/procedural-threejs-cinema-game/tools/render-film.mjs <projectDir>` (runs a GPU-synced 3-frame benchmark with `gl.finish()` to auto-select Halton `subFrames` or override via `--subframes N`, transfers 48kHz WAV over binary `POST /upload-wav`, streams batched in-page frames via **WebGL2 Double-Buffered Async `PIXEL_PACK_BUFFER` PBO + persistent binary WebSocket**, caches clipped transparent PNG layers per DOM overlay key `(id, rect, text)` and alpha-composites them in Bun without interrupting the PBO pipeline, and encodes with **`libx264 -crf 17 -preset fast`** [`1.72×` faster than `medium` with higher SSIM `0.9899`] or optional `--hw` macOS `h264_videotoolbox`), then verify final MP4 resolution/fps/duration, `volumedetect`, inter-frame variance, and 3 extracted frames (`read_file`). For interactive-only showcases without an `f(t)` film timeline, pair declarative `about/demo.md` choreographies (`drag`, `move`, `key`, `wheel`, `wait`) with a live `AudioNode` stream tap—see [07-workshop-and-craft-patterns.md](./07-workshop-and-craft-patterns.md).
