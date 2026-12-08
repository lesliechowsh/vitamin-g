# 01 — Visual Grammar: Lighting, Mediums, Reflections & HDR Post-FX

## 1. Shared Atmosphere & Light Polarity

Never light simple geometry with flat unmotivated fills. Drive sky/hemisphere fill, directional/practical keys, and participating fog from a single shared source:
- **Three.js PBR (`onBeforeCompile` + `customProgramCacheKey`)**: Patch standard `MeshStandardMaterial` / `MeshPhysicalMaterial` (and Mode B `.glb` materials) uniformly so every surface shares `vWorldPos`, `vWorldNormal` (respecting `#ifdef USE_INSTANCING`), fog, and patina/wetness. Bake a compact procedural sky/horizon dome with `PMREMGenerator.fromScene(envScene, 0.04)` (`scene.environmentIntensity = 0.75–0.90`).
- **Pure WebGL2 (`Env` UBO)**: Bind one shared uniform buffer across terrain, water, props, and foliage shaders containing sun/key direction, sky/horizon colors, fog constants, and exposure.
- **Capped Two-Medium Analytic Fog (`clFog`)**:
  - Separate dense low-altitude valley/ground/water mist (`exp(-max(vWorldPos.y + yOffset, 0.0) * falloff)`) from subtle upper-air haze.
  - **Cap total fog alpha** (`clamp(fa, 0.0, 0.72)`) and restrain forward scatter (`* 0.35`) so distant ridge silhouettes, towers, and canopies keep crisp dark-vs-light contrast instead of washing out milky grey.
- **Depth-Softened Volumetrics**: Fade light cones and sun shafts axially (`smoothstep(0.0, 0.25, vU.y) * smoothstep(1.0, 0.82, vU.y)`), radially (`pow(abs(dot(vN, vV)), 2.1)`), and against scene depth (`softZ` when sampling `tDepth`), modulated by subtle FBM streaking at low opacity (`0.08–0.18`).

---

## 2. Opt-In Surface Optics, Specular Safety & Thin Glass

Activate only the surface rules your Contract needs:
- **Pre-Bloom Specular Clamp (Always On)**: Clamp `reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(40.0))` before Bloom to prevent single-frame specular firefly aliasing.
- **Wetness, Puddles & `F0` Shift** *(wet/coastal scenes)*:
  - Upward mask `atmUp = smoothstep(0.7, 0.88, vWorldNormal.y)` + multi-scale FBM puddle mask `atmPuddle`.
  - Darken soaked albedo (`mix(1.0, 0.44, atmWet)`), collapse puddle roughness (`mix(roughnessFactor, 0.055, atmPuddle)`), blend normals toward world-up inside pools, and shift dielectric `specularColor = mix(specularColor, vec3(0.075), max(atmPuddle, atmWet * 0.5))`.
- **Gaussian-Derivative Rain Ripples** *(active rain)*:
  - Two rotated tile grids (`mat2(0.8, -0.6, 0.6, 0.8)`), concentric ring derivative `ring = x * exp(-x * x) * 2.3` where `x = (d - ph * 0.44) / 0.045`, faded by `(1.0 - ph) * smoothstep(0.0, 0.08, ph)`.
- **Thin Optical Glass (`cm-crystal`)**:
  - `metalness: 0, roughness: 0.03, transparent: true, depthWrite: false`.
  - Fresnel glass response: `cFr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0)`, `outgoingLight = directSpec * 0.6 + indirectSpec * (0.5 + 2.5 * cFr)`, `diffuseColor.a = 0.035 + 0.6 * cFr`.
- **Hybrid Multi-Method Optical Layering**: Never force dissimilar optical substances into one pass—pair solid beveled inner elements with depth-aware refractive/Beer-Lambert translucent volumes and post-pass droplets/condensation sampling the rendered buffer, or shift camera-facing enclosure walls dynamically to clear acrylic while back walls read as anisotropic brushed metal.
- **Binary Ink UI Chrome**: Keep page/UI chrome strictly monochrome—either light ground (`#e6e6e8` / paper, `#1c1c1c` ink) or dark ground (`#0b0b0d`, `#f4f4f2` ink)—reserving all decorative color exclusively for the 3D world.

---

## 3. Oblique Planar Reflector & Water Optics *(Opt-In for Water/Wet-Floor Worlds)*

Skip completely for dry interiors, arid ridges, or worlds without reflective water/stone floors.
- **Driver-Safe RT**: Use `0.5×` resolution `HalfFloatType` with **`LinearFilter` (`generateMipmaps: false`)**—universally safe across WebGL2 drivers (never set `generateMipmaps: true` on HalfFloat sample targets).
- **Winding-Safe Lengyel Oblique Clip**: Mirror camera position/target/up across `y = planeY` and sample via `Reflector`'s `uTextureMatrix = bias * mirrorProj * mirrorView`, modifying projection row 3 (`q = inverseProj * sign(clipPlane); c = clipPlane * (2.0 / dot(clipPlane, q)); proj[2]=c.x; proj[6]=c.y; proj[10]=c.z+1.0; proj[14]=c.w`). Hide reflective planes during the mirror pass.
- **Grazing Smear & Light Columns**: Perturb projective `ruv` by animated wave/ripple normals, average 3 vertically smeared taps along `vec2(0.0, blur * (1.0 - sharpness))` to kill dashed-line aliasing, and blend via Fresnel `F = 0.04 + 0.92 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0)` + Beer-Lambert depth tint. For distant/dark water, supplement or replace with broken vertical light-column reflections of practical lamps.

---

## 4. HalfFloat MSAA Post-FX & Swappable Aesthetic Finishes

Render the linear HDR scene (`renderer.toneMapping = THREE.NoToneMapping`) into `rtMain` (`HalfFloatType`, `LinearFilter`, `samples: Math.min(4, renderer.capabilities.maxSamples)`, `DepthTexture(w, h, THREE.UnsignedIntType)`):

1. **Warm-Umbra Bilateral Contact AO (Half-Res)**:
   - Reconstruct view-space normals via discontinuity-aware derivatives (`abs(dxa.z) < abs(dxb.z) ? dxa : dxb`).
   - Sample `10–14` golden-angle (`2.399963`) hemisphere taps jittered by Interleaved Gradient Noise `ign(gl_FragCoord.xy)`.
   - Apply separable `±3`-tap depth-weighted blur (`exp(-abs(z - tz) / (0.025 * z + 0.002))`).
   - Attenuate occlusion on bright lights/emissives (`1.0 - smoothstep(0.55, 2.2, luma)`) and tint toward **warm brown umbra** (`mix(vec3(1.0), umbraTint, occ)`) instead of sterile black.
2. **4–5 Mip Karis-Weighted Bloom (Manual Mip FBO Pyramid)**:
   - Use an explicit chain of `LinearFilter` half-to-1/32 resolution FBOs (no hardware `generateMipmaps` on HalfFloat).
   - Mip 0 prefilter weights 4 samples by `1.0 / (1.0 + maxRGB)` (Karis average) to suppress single-pixel HDR fireflies; upsample with 9-tap tent filters.
3. **Swappable Aesthetic Finish + Hue-Preserving Grade**:
   - **Photoreal Filmic (`photoreal-filmic`)**: Blend Stephen Hill ACES / AgX / Uchimura across luminance and channel (`mix(byLum, byCh, 0.55)`) so gold, brass, and alpenglow roll off warmly toward pale ivory instead of shifting pink; add subtle aspect-corrected vignette (`~0.20–0.25`), optional micro-CA (`<= 0.0005`), **4-neighbor high-passed PCG blue-noise grain** (`c - 0.25*(l+r+u+d) <= 0.008`), **TPDF 8-bit dither**, optional letterbox (`uLetterbox`), and `uFade`.
   - **Painterly (`painterly-kuwahara`)**: Run an anisotropic **Kuwahara** filter (structure tensor + directional sector variance weighting with a `variance floor` and mip LOD bias) over the linear HDR composite before final color grade; or scatter oriented calligraphic brushstrokes onto an invisible 3D metric blockout paired with a depth-tolerant smudge pass for true tactile paint relief.
   - **Stylized (`stylized-cel` / `architectural-minimal`)**: Quantize diffuse bands or preserve clean tonal planes + depth/normal edge ink lines, keeping bloom restrained.
4. **Offline Halton Sub-Frame Accumulation (`cinema` mode)**:
   - Accumulate `N` jittered sub-frames using Halton `(2,3)` oblique-frustum AA (`m[8] += (2*jx)/w - (m[0]*lx)/focusDist`, `focusDist > 0.1`), Halton `(5,7)` circular thin-lens DoF aperture offset, and shutter-window `uTime` jitter for natural motion blur. Always restore `camera.position` and `camera.projectionMatrix` inside `finally`.

---

## 5. Three.js WebGPU + TSL (`r187+`) Opt-In Pipeline & Optical Tricks

- **Bootstrap & Conditional MRT**: Initialize `WebGPURenderer` once per canvas (guarding React async `gl` factories against re-render races) with `forceWebGL: true` fallback. Attach `mrt({ output, diffuseColor, normal: packNormalToRGB(normalView), velocity })` **only** when `ssgi`/`ao`/`traa` runs (saving ~60 MB on low/WebGL2); drive look sliders via persistent `uniform()` nodes so aesthetics never trigger graph recompiles, and explicitly dispose custom `passNodes()` RTs (`depthBuffer = false` on RTT intermediates).
- **Layer Split & r187 Instancing**: Isolate `HAZE_LAYER` (`0.25–0.33×` depth-linked volumetrics) and **post-TRAA `OVERLAY_LAYER`** (fast streaks/sparks/shafts tested manually via `perspectiveDepthToViewZ` so they never corrupt temporal AA). For deformed/instanced TSL meshes, apply `instanceMatrix` *before* `positionNode` and write `positionPrevious` (or patch `velocity.setup`) for artifact-free motion vectors.
- **High-ROI TSL Optics**: Run bounded SDF raymarchers inside a single `BackSide` sphere (`depthNode` + `normalNode`); integrate `1/r²` (`atan`) or Gaussian (`erf`) light beams analytically in closed form; pair Lengyel `[0,1]` oblique scissor RT portals (reconstructing view-Z fog) or `setViewOffset` `2×` anamorphic projection with ground-plane `spotDepth` DOF; precompute CIE-1931 Airy thin-film LUTs (`512×32`) for single-tap iridescent bubbles/coatings.
