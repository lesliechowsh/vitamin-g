# 06 — Composable Archetype & Cinema Lenses

Select and compose only the domain lenses your Pre-Flight Contract requires. Never force combat meters, hovering drones, or fixed ritual templates into unrelated worlds.

---

## Lens A — Atmospheric Exploration & Living Fauna
*Best for: sanctuaries, alpine ridges, ruins, botanical conservatories, historical districts.*
- **Traversal & Tactile Interaction**: Grounded movement (`first-person` or `third-person`) with solid environmental colliders (`Box3`/heightfield) and tactile hold/tap interactions (`E` to kindle, tune, inspect, or ring) driving clear visual + spatial-audio feedback.
- **Zero-CPU Wildlife**: Orbiting/banking birds, insects, or fish driven in vertex shaders (`aOrbit`, `aPar`) plus wind-coupled foliage sway.
- **Minimal Diegetic HUD**: Subtle contextual prompts and world-space markers that fade out (`opacity: 0`) when idle; zero HP or alert bars.

---

## Lens B — Mechanism, Kinetic Rig & Puzzle
*Best for: clockwork interiors, cableways, observatories, acoustic/hydraulic contraptions.*
- **Parametric Mechanical Coupling**: Drive interlocking gears, bullwheels, catenary haul-cables, vibrating strings, sluices, or mirrors from shared mathematical ratios (`theta_b = -theta_a * (teeth_a / teeth_b)` or spring-harmonic resonance) so every moving part meshes physically in both `f(t)` film and `dt` play.
- **Named Sub-Assembly Clearance**: Register bounding envelopes for moving carriages, counterweights, and spinning rotors so mechanisms never clip housings or walkways.
- **Resonance & Lock Feedback**: Couple mechanical alignment directly to `audio.setProgress` / quantized harmonic chimes and subtle emissive/motion cues when tuned into lock.

---

## Lens C — Vessel, Fluid & Horizon Traversal
*Best for: coastal sailing, ferries, rivers, airborne gliders.*
- **Matched CPU/GPU Wavefield**: Evaluate identical Gerstner wave sums on GPU (water shading/displacement) and CPU (hull buoyancy, pitch/roll, camera horizon stabilization).
- **Coastal SDF & Wake FBO**: Bake `uWorldMap` RGBA (shore distance SDF, depth, static shadow) for surf/shoaling, paired with a texel-snapped (`round(pos/texel)*texel`) toroidal scrolling wake FBO.
- **Multi-Vantage Ride**: Support `1/2/3` vantage cameras (helm, deck rail, wide chase) plus subtle helm/throttle/horn interaction.

---

## Lens D — Tactical, Stealth & High-Tempo Action *(Sci-Fi / Combat Prompts ONLY)*
*Activate ONLY when the creative prompt explicitly calls for security patrols, stealth, or combat.*
- **Patrol & Detection Cones**: Sweep sentinel/guard spotlights with true line-of-sight checks against scene colliders; expose clear telegraphed sweep arcs.
- **Tool / ADS Kinematics**: Spring-damped aim-down-sights, recoil recovery, and muzzle/pulse VFX with strict specular clamping.
- **Adaptive Combat Audio & Context HUD**: Escalate percussion/synth intensity cleanly with `setIntensity(0..1)`; reveal status/alert indicators only when engaged.

---

## Lens E — Cinema & Showcase Direction *(Active in `cinema-only` & `dual`)*
- **Narrative Arc Over Fixed Formulas**: Choose shot count, duration, and aspect ratio to serve the subject's physical scale and emotional arc (establishing depth -> living/kinetic detail -> tactile focal close-up -> elevated vista -> climax/pullback).
- **Motivated Camera Craft**: Use foreground silhouettes for parallax, monotone Fritsch–Carlson splines for smooth non-overshooting arcs, shallow Halton thin-lens DoF (`aperture ~ 0.024–0.035`) on close-ups, and clean asymmetric `.m-veil` title integration with zero CSS transitions.
- **Composing Lenses**: Combine freely—for example, an architectural puzzle world uses **Lens A + B (+ E if dual)**; a storm-sea showcase uses **Lens C + E**; a standalone animated short uses **Lens E** alone without any game controller overhead.
