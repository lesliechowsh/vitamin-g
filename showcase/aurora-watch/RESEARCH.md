# AURORA WATCH — Research & Pre-Flight Contract

Fictional arctic setting (no real-site research required). All geography, station names, and hardware are
invented to serve the gameplay loop; every unverified technical gap is marked `?` and resolved by playtesting.

## 1. Delivery Mode
`game-only` — a first-person endless-wave defense shooter. No film timeline, Halton accumulation, offline
WAV render, or MP4 capture is built (skill Mode & Packaging Routing Rule: no dead-weight cinema tax).

## 2. Engine & Asset Tier
**Three.js PBR + `onBeforeCompile` patch** (three@0.175.0) · **Mode A pure procedural**.
Zero `.glb`, `.png`, `.jpg`, `.hdr`, `.wav` files. All geometry, PBR maps, signage, and audio are synthesized
at load from seeded Mulberry32 forks.

## 3. Aesthetic Finish
`photoreal-filmic` — polar-night aurora over a snowfield, PBR materials (512² Sobel normal + roughness maps,
vertex-channel patina), HDR pipeline with warm-umbra contact AO, Karis bloom, hue-preserving ACES/AgX grade,
subtle high-passed grain. Target: cold, tactile, cinematic—not neon arcade.

## 4. Camera & Control Grammar
`first-person` — pointer-lock look with an automatic free-look fallback when the host frame denies
pointer lock (sandboxed artifact previews); plain mousemove turns the view, and a brief dwell near an
edge keeps turning. Leaving the canvas or window freezes the view and drops the stale mouse sample, so
re-entry cannot become a teleport flick; leaving also releases the trigger and ADS.
Drag-look exists only after an intentional Esc release. WASD + Shift sprint, Space jump (6.4 m/s launch,
22 m/s² gravity, ~0.93 m apex), spring-damped ADS (right mouse), automatic energy-rifle fire while held
(press fires immediately; a post-Esc drag never does), R reload, M mute. Desktop-first: a touch layer is
intentionally out of scope for this pass because the engagement band and crit-optic aim are tuned for mouse
precision. Eye height 1.66 m, padded capsule vs. axis-separated AABB colliders. Feet follow
`surfaceHeight(x,z)` over the outer dunes; jumping leaves that surface and lands with a small camera dip.

## 5. Light Polarity & Participating Medium
Cold aurora/moon key (`#a9c4ee`, E≈1.6) and cyan aurora rim vs. warm station practicals (`#ffb066`,
porch lamps, interior hearth, beacon) — strong warm/cool separation. Two-medium analytic fog: low blowing
ice haze + capped upper-air haze (`fa <= 0.72`), restrained forward scatter toward the aurora side.
Direct specular clamped to 40 before bloom.

## 6. Hero Craft & Material Grammar
- **Station Halvorsen**: timber-clad geophysical hut on a stone plinth, deep-eave snow-loaded roof, recessed
  warm windows with a real interior (gauge plaque, desk lamp, shelving), riveted copper observatory dome with
  ribs and slit housing, guyed radio mast with an exposed red beacon in an open cage, catenary cables, porch
  plaque, snowdrifts, and a sweeping searchlight.
- **Deck props**: beveled cargo crates with Canvas2D stencils on `[0,1]` planes, lathe fuel drums with bands,
  frosted ice barricades, lamp posts, antenna tripod, buried sledge. Everything grounded flush.
- **Hero weapon `VLK-7`**: machined gunmetal receiver with patina, vented shroud, exposed cyan energy cell in
  a thin-Fresnel glass sleeve, holographic reticle, pronged flash hider, animated reload.
- **Wardens**: non-figurative tri-rotor survey drones — bevelled armored core, three curved arms, recessed
  optic eye, emissive thruster rings, antenna. Never humanoid; no SDF figures.

## 7. Acoustic Enclosure & Kinetic Focal Subject
Open frozen plateau: long decorrelated outdoor reverb tail with near-station early reflections. Bed =
wind shear (gain/filter driven by the same `gustEnvelope` as snowfall and cables) + aurora pad + drone
proximity buzz + low-health pulse; foley = rifle crack/tail, reload
mechanics, hit ticks, drone zap, explosion, wave siren. All procedural WebAudio, started on gesture.

**Signature loop**: hold the deck line against escalating Warden waves — aim, fire, reload, strafe incoming
bolts, clear wave, breathe, repeat. Score rewards optic (critical) hits and streaks; best score persists.

## Coordinate Lock (Y-up, meters)
- Arena (walkable): x ∈ [-28, 28], z ∈ [-5, 30] — 56 × 35 m. Eye 1.66. The old defended deck
  (|x| ≤ 13.5, z ≤ 11.4) stays flat at y=0; beyond it `groundY()` blends into fbm wind dunes
  (typically 0–1.5 m inside the arena) and the controller follows the surface.
- In-field ice crags share one `ICE_CRAGS` table between terrain meshes and collision AABBs:
  (22.7, -0.9, s=2.5), (24.7, 13.3, s=1.4), and the edge crag (-19.8, -5.0, s=1.8).
- Station centerline x=0, front face z=-6.8, depth 6.0 → rear z=-12.8; dome tower centered (5.2, -10.6), R 3.1.
- Radio mast foot (-8.6, -10.2), height 16.4. Porch lamps (±4.9, -5.55). Deck lamp (10.4, 1.6).
- Crates: A(-7.6, 0.6), B(7.9, 6.0); drums (5.1, -1.4); ice parapet arc z≈8.6, gaps at x=-1.4 & x=4.2.
- Drone spawn ring: radius 52–72, azimuth biased to +Z; combat orbit radius 14.5–23.5 m; drone fire gate
  5.5–30 m horizontal; hover y 2.2–6.2 m.
- Menu camera (11.2, 3.02, 8.2) → (1.9, 4.05, -9.3) station/aurora composition; player spawn
  (0, eye, 5.2), yaw π (facing +Z).
