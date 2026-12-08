# 03 — Motion, State Decoupling, Controls & Spatial Layout

## 1. Seeded Determinism & `StateDecoupler`

- **Zero `Math.random()`**: Use a seeded Mulberry32 `RNG` with `.fork(label)` so terrain, foliage, signage, and audio stay deterministic across runs and isolated `?show=` views.
- **Pre-Integrated Phase Tables**: For gusting wind, waves, or oscillating mechanisms, pre-integrate instantaneous rate tables `windPhase(t)` so `f(t)` can jump to any timestamp cleanly without frame-to-frame drift.
- **`StateDecoupler`**:
  - **Cinema Mode (`f(t)`)**: Pure stateless evaluation at `t ∈ [0, duration]`. Use monotone Fritsch–Carlson cubic splines or smoothstep camera beats so seeking backward/forward (`seek(t)`) is 100% deterministic and supports Halton sub-frame accumulation. **Never** use CSS `transition` on seeked title/matte overlays—drive `opacity` directly from `evalFilm(t)`.
  - **Game Mode (`dt`)**: Bounded `dt = Math.min(rawDt, 0.05)` simulation with spring-damped kinematics (`damp(cur, target, lambda, dt)`), smooth objective transitions, and optional attract camera before input.
  - **Dual Mode**: Both modes share >= 95% of world, lighting, shaders, and audio; switching (`C` or UI toggle) resets/syncs cleanly without orphaned timers or overlapping audio beds.
  - **Story-Driven Pacing**: Choose film duration, shot count, beat lengths, and aspect ratio (`2.35:1`, `16:9`, etc.) to fit the narrative arc—never force a rigid 5-shot `18s` template.

---

## 2. Camera & Control Grammars (Match the Contract)

Choose the grammar declared in the Pre-Flight Contract:
- **`first-person`** *(walkable environments, architecture, trails)*:
  - `WASD`/Arrows + `Shift` sprint, axis-separated sliding AABB/collider clamping against walls/cliffs/railings, gentle stride head-bob (`eye ~ 1.66m`), and surface-aware footsteps.
  - Support **both** Pointer Lock look and automatic **click-drag look fallback** (essential for trackpads and headless automated tests).
- **`third-person`** *(character traversal, platforming)*:
  - Spring-damped boom camera with environment raycast/sphere pullback so walls never occlude the avatar, plus smooth velocity-aligned facing.
- **`orbit-diorama`** *(tabletop worlds, architectural cutaways, puzzles)*:
  - Damped polar/azimuth orbit + radial zoom limits + vertical floor clamp + raycast click/drag interaction on world mechanisms.
- **`vehicle-ride`** *(boats, cablecars, trams, rail rides)*:
  - Physical/wave-coupled vehicle motion (`Tidewright`), `1/2/3` vantage switching, look-around, and contextual controls (`E` horn/brake/lantern).

Expose clean programmatic test hooks (e.g. a controller `getState()` + `debugAction(cmd)` supporting movement, look, interact/activate, mode/mood toggle, and reset) so automated QA can drive real inputs without hardcoding genre-specific assumptions.

---

## 3. Clearance-First Parametric Layout

Never eyeball coordinates across separate modules; derive them from shared metric constants (`Y-up`):
- **Shared Structural Bounds**: Define `innerX`, `innerZ`, `floorY(x, z)`, `poolFloorY`, `archCurve(x)`, and `pillarRadius` in one layout module.
- **Zero-Clipping Planters & Foliage**: Compute indoor planter centers as `<= innerX - potInset` where `potInset >= crownRadius + 0.15m`, and enforce `hypot(px - pillarX, pz - pillarZ) >= crownRadius + pillarRadius + 0.15m`. Indoor greenery sits inside physical planters/masonry beds—never bare dirt mounds on tiled floors.
- **Flush Grounding & Submerged Bases**: Derive prop `y` directly from `floorY(x, z)` so bases sit flush (`<= 0.02m`). Extend water-pool pedestals/piles below `poolFloorY` (`y = poolFloorY - 0.05`).
- **Exact Joint Anchoring**: Size roof purlins strictly to the span between outermost ribs (zero overhanging stubs); anchor catenary cables/vines directly to rib/post joint coordinates `(x, y, z)`.
- **Safe Trajectories**: Ensure camera splines and moving actors stay clear of solid geometry across the entire timeline and play bounds.

---

## 4. Diegetic UI, Reading Scrims & Runtime Resilience

- **Asymmetric Unidirectional Scrim (`.m-veil`)**: Place title/HUD legibility scrims as a soft directional gradient opaque behind text (`0..72%` edge) fading to `0%` over the hero focal zone—never muddy full-screen dark boxes.
- **Context-Hiding HUD**: Keep contextual prompts, inspect cards, or status glyphs hidden (`opacity: 0`) until triggered or active; never render genre-mismatched combat HP/alert meters in peaceful or puzzle worlds.
- **Accessibility & Browser Hygiene**:
  - Honor `@media (prefers-reduced-motion: reduce)` (dampen camera shake/head-bob/pulse animations).
  - Always include `<link rel="icon" href="data:," />` in `index.html` to eliminate `/favicon.ico` 404 console errors.
- **Resilience & Auto-Quality**:
  - Record uncaught errors / WebGL shader compile failures cleanly in `window.__errors`.
  - Track rolling P99 frame time and expose a `LOW | MEDIUM | HIGH` detail/post-FX stepper (scaling shadow map size, AO taps, DPR, or foliage density) so interactive play stays smooth (`>= 30 FPS` even on modest GPUs).
