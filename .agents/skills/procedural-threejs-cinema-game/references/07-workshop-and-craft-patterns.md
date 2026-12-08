# 07 — Rubens' Workshop Workflow, Zero-Stutter Startup & Demo Pipelines

Synthesized from the **Rubens' Workshop (Master-Director + Agent-Artisan)** collaboration model and **`ttillberg/codevember-2026`** (24 WebGL2/WebGPU experiments).

---

## 1. Human-Director + Agent-Artisan Split & Grounded Research

- **Master vs. Artisan Cadence**: The human acts as Art Director (setting taste, picking focal beats **one question at a time**, judging visual diffs, owning push/merge); the agent executes scoped implementation, automated captures, contact strips, and regression watchdogs without improvising beyond the approved aesthetic.
- **Research-First Grounding (`RESEARCH.md` before coding)**: Whenever a prompt depicts a real historical site, painting, organism, or mechanism, gather sourced primary facts first (metric site coordinates, dates, anatomy, color shifts) and explicitly mark every unverified gap with **`?`** so downstream geometry and optics never hallucinate.
- **Rule-of-Three Isolation**: Keep independent worlds/experiments self-contained with zero shared utility packages across unrelated scenes until an identical helper is written three times; isolate active workstreams in dedicated branches/worktrees (`day-NN-word` or `feat/<topic>`).

---

## 2. Visual Before-and-After Process Loop

- **Early Baseline Grab**: Before modifying any visible shader, lighting, geometry, or layout feature, capture the baseline frame at the exact target camera, seed, and viewport.
- **Side-by-Side Proof (`hstack`)**: Capture milestone frames on every visible change and stitch paired verification for visual/PR review:
  ```sh
  ffmpeg -i before.png -i after.png -filter_complex hstack -q:v 4 before-after.jpg
  ```
- **Skip When Non-Visual**: Omit stills for pure logic/performance changes without visual deltas, or attach a short motion clip when temporal behavior changes.

---

## 3. Zero-Stutter Loading & Cold-Start Craft (`Frame-0` -> `settle()`)

1. **Frame-0 Registered Wireframe Loader**:
   - Render an instant `1:1` perspective-matched ink wireframe / blueprint over subtle drafting paper immediately before WebGL/WebGPU initializes (`W` or `?drawing` toggles live blueprint inspection anytime).
   - Compile pipelines asynchronously (`createComputePipelineAsync` / `createRenderPipelineAsync` on WebGPU; chunked non-blocking setup on WebGL2), execute one warm-up frame off-screen (`onSubmittedWorkDone`), then cross-fade cleanly in pixel registration.
2. **`settle()` Cold-Shader Curtain & Pre-Reveal Probe**:
   - Never expose stuttering first-visit shader JIT directly to the visitor (or start music/animation prematurely). Hold the loading curtain until **`24` consecutive frames land `< 40 ms`**, or until frame times plateau across 24-frame windows after `6s` (`30s` hard cap); run an `800–1200 ms` pre-reveal FPS probe (`SLOW = 48`) behind a compositor-driven CSS progress bar and cache tier verdicts (`localStorage`) per display resolution.
   - **WebGPU Pipeline Precompile & Safe Disposal**: Intercept `_pipelines.updateForRender` -> `getForRender` for non-blocking background compilation, compile against real MRT targets (`pass.compileAsync(gl)`) with hidden variants temporarily visible (restoring interrupted render targets per frame), verify heavy procedural GPU bakes via `readRenderTargetPixelsAsync`, and defer React/StrictMode `.dispose()` inside `setTimeout(..., 0)` generation checks (`useDispose`).
3. **Zero-Readback GPU Texture Baking & Perf Instrumentation**:
   - Paint procedural coats/terrain layers onto offscreen/GPU canvases and upload directly as GPU textures—never perform multi-second synchronous CPU `getImageData()` readbacks during startup.
   - Expose **`?fps`** (script ms/frame, DPR, tier, GPU name), dev-only **`?perf`** (ablation loop disabling each render pass in turn to measure exact ms cost), and touch/mobile **`?lite`** (screen-pixel LOD, halved blur taps, reduced particle/flora counts, DPR capped `1–2`).

---

## 4. Declarative `demo.md` Choreography & Live Audio Tap

- **Scripted Showcase Reels (`about/demo.md`)**: For interactive-first experiences, drive deterministic showcase recordings from human-readable markdown blocks (`frontmatter` + `init` / `setup` / `steps`: `drag`, `move`, `key`, `wheel`, `wait`, `js`) in a fixed square or widescreen viewport with UI chrome hidden (`?clean`), then audit `5×1` / `5×2` ffmpeg contact strips via `read_file`.
- **Live WebAudio Tap (`MediaStreamDestination`)**: When recording interactive-only projects lacking an `OfflineAudioContext` export, tap `AudioNode.prototype.connect` -> `AudioDestinationNode` into `MediaRecorder` (`audio/webm;codecs=opus`) and record gesture-unlock latency (`late = (performance.now() - t0) / 1000`) so live soundtracks mux cleanly in frame sync.
