# 02 — Craft, Silhouettes, Materials & Living GPU Fauna

## 1. Three-Tier Silhouette Hierarchy (Macro -> Meso -> Micro)

1. **Macro (Silhouette & Spatial Depth)**:
   - Establish unmistakable primary landmarks plus foreground/midground/background depth separation.
   - Sculpt natural terrain/crags from subdivided geometry displaced with multi-frequency trigonometric/FBM strata + terraced ledges (matte basalt/granite `roughness ~ 0.90`, never bare `ConeGeometry` islands).
2. **Meso (Articulated Craft & Structural Joinery)**:
   - **Zero Un-Beveled Boxes**: Replace raw `BoxGeometry` with SDF-beveled **`roundedBox(w, h, d, r, seg)`** (subdivide near `±half`, clamp to inner core `[-half + r, half - r]`, normalize offset for smooth analytical edge catchlights and meter-scale UVs).
   - **Smooth Curved Primitives**: Use **`latheProfile(pts, segs = 32)`**, **`archRib(span, h, thick, depth, segs = 32)`**, and **`catenaryTube(p0, p1, sag, r)`** (`y -= 4 * sag * u * (1 - u)`). Keep `segs >= 32` on smooth hero curves/columns/urns/arches (unless `stylized-cel` / faceted art style is explicitly declared in the Contract).
   - **Recessed Openings & Open Optics**: Build walls/shelters from separate piers, lintels, knee-walls, and mullions (`>= 0.25m` recess) framing translucent glass with visible interior furniture/practicals. Expose glowing beacon/lantern crystals inside open gallery cages (pillars + rings + cap)—never bury optics inside solid cylinders.
   - **Batching**: Use `mergeGeos` (`toNonIndexed()` + single typed-array concat) and `InstancedMesh` so draw calls stay lean (`< 80–120`).
3. **Micro (Human-Scale Storytelling & Grounding)**:
   - Add curbs, grates, chamfered slab seams, tie-rods, bolts/rivets, conduits, benches, and railings at true metric scale (`eye = 1.66m`, doors `2.2m`, railings `1.0m`).

---

## 2. Organic & Architectural Kits (Mode A vs. Mode B)

- **3D SDF + Surface Nets (`SD.mesh` / `sdfToMesh`) — Non-Figurative Organic Stone Only**:
  - Combine `sdSphere`, `sdBox`, `sdCylinder`, `sdTorus`, `sdCapsule`, and smooth `smin(a, b, k)` to carve boulders, tiered basins, and eroded stone.
  - Skip empty space via coarse `4×4×4` block tests, place 1 vertex per active voxel at edge-crossing mean, emit oriented quads, run **3 Newton-Raphson surface projections** along central-difference gradients, and compute smooth vertex normals (`res = 32–44`).
  - **Single-Field Reuse**: Keep the same 3D SDF grid that generated the Surface Nets mesh to answer downstream spatial queries (root/prop anchoring, debris landing, collision clamping, and ray/torch reach).
- **Mode B Figurative Routing Rule (`.glb` / Draco)**:
  - Realistic human figures, classical statues, busts, or intricate hero creatures MUST use **Mode B (`GLTFLoader` + optional `DRACOLoader`)**—never coarse `48³–64³` pure-JS voxel SDFs, which read as clay mannequins.
  - Normalize scale to `targetHeight`, center XZ, align `min.y` flush on its plinth (`0.000m` grounding error), compute vertex normals if missing, patch materials through the shared atmosphere/fog system, and register `Box3` colliders. Bundle `.glb` assets via `tools/build.mjs` (`Bun.build` `.glb` data-URI or clean static asset serving over `Bun.serve` when multi-MB).
- **Branching Skeleton + Alpha-Cutout `InstancedMesh` Foliage**:
  - **Never** use `IcosahedronGeometry`, `SphereGeometry`, or `ConeGeometry` as tree crowns.
  - Build tapered `CatmullRomCurve3` branching skeletons (`trunk -> limbs -> twigs`) + a `512×512` Canvas2D **`makeLeafAtlas()`** of compound fronds/needles (serrated leaflets, midrib normal camber, crisp alpha, `alphaTest: 0.42`, `side: THREE.DoubleSide`, `transparent: false`) instanced across `InstancedMesh` leaf cards with `setColorAt` tint variation and vertex wind sway, preserving negative sky space between clusters.
- **Classical & Weathered Masonry (`moldings`)**:
  - Compose `moldedColumn` (plinth + double-torus Attic base + entasis fluted shaft `>= 32` segs + capital), `turnedVessel` (`>= 36` segs), and `displacedStoneBlock` (subdivided beveled stone with seeded FBM edge displacement).

---

## 3. Vertex-Channel Patina, Noise Atlas, PBR Maps & Signage

- **Vertex-Channel Material Patina (`vColor`)**:
  - Pack `(wear, cavity, anisotropyMask)` into `color.rgb` on procedural geometry:
    - `r (wear)`: pale burnished edges & reduced roughness along exposed bevels.
    - `g (cavity)`: dark glossy oil/grime in tight recesses (`smoothstep(0.6, 0.95, cav)`) + damp patina tint.
    - `b (anisotropyMask)`: switches between radial/cut micro-normals and directional brushed grain—zero extra texture units!
- **Shared `256²` `RGBA8` Tiling Noise Atlas**:
  - Pack `(fbmA, fbmB, Worley F1, white)` into one shared tileable texture for multi-scale stone, cloud, snow, and water breakup in a single fetch.
- **Anti-Moiré `512²` Sobel PBR Synthesis (`photoreal-filmic`)**:
  - Generate integer-period FBM heightfields (`fbm2(u*freq, v*freq, oct, freq)`) so tiles wrap seamlessly.
  - Derive `normalMap` via `3×3` Sobel with restraint (`bump = 1.1–2.0`, never `> 3.0` aliasing) and pair with matching `roughnessMap`. Never stamp identical `sin(u * 16 * PI)` corrugation across unrelated metal props.
  - Under `stylized-cel` or `painterly-kuwahara`, prefer clean tonal gradients, vertex patina, and broad value breakup over noisy high-frequency bump maps.
  - Note that `THREE.DataTexture` defaults to `flipY = false` (unlike `CanvasTexture` where `flipY = true`); set `tex.flipY` explicitly whenever pairing `DataTexture` with `SRGBColorSpace` for 2D atlases, gradients, or horizon textures.
- **Canvas2D Diegetic Typography & Stencils**:
  - Paint crisp station boards, brass/enamel plaques, gauge dials, or cargo stencils (`512×256` or `1024×256`) with `textAlign = 'center'`, `textBaseline = 'middle'` vertically centered inside margins, `ClampToEdgeWrapping`, weathered edge chips, and matching `roughnessMap`/`emissiveMap`.
  - Mount `[0, 1]` Canvas2D signage onto a dedicated `[0, 1]`-UV `PlaneGeometry` matching the canvas aspect ratio flush (`+2–3mm`) in front of a beveled `roundedBox` backing frame—never onto meter-scale `roundedBox` UVs (which crop/offset signage).

---

## 4. Zero-CPU Living Fauna & Fluid Surfaces

- **GPU Vertex-Shader Flocks (`aOrbit`, `aPar`)**:
  - Pack `vec4 aOrbit` `(center.xyz, radius)` and `vec4 aPar` `(angularVel, phase, flapFreq, wingScale)` per instance; compute banking, circular/figure-8 flight, and wing articulation directly inside `#include <begin_vertex>` for zero per-frame CPU cost.
- **Texel-Snapped Toroidal Wake FBOs & `uWorldMap` SDF** *(vessel/fluid scenes)*:
  - Snap scrolling wake simulation centers to texel increments (`round(pos / texel) * texel`) across ping-pong FBOs so trails stay crisp without sub-pixel shimmer; pair with a baked `uWorldMap` RGBA lookup (shore SDF distance, bathymetry depth, static shadow) for coastal foam and wave shoaling.
- **Vertex-Hinged Plumage & Directional Morph Targets** *(articulated creatures)*:
  - Hinge dense contour feathers/scales at their roots in the vertex shader (`Ruffle` lifts off the skin in a wave rather than inflating body radius) with narrow-lobe platelet iridescence in fragment shading.
  - When driving joints via morph targets, split symmetric swings into opposing signed targets (`fwd`/`back`, `up`/`down`) and shear wing twist so linear interpolation avoids 50%-stroke chord shrinkage.
- **WebGPU Compute & Baked Atlases *(Opt-In WebGPU)***:
  - Pre-bake procedural botanical/caustic variants (`1024²`) once at startup (`bake.wgsl`) and run `createComputePipelineAsync` for real-time 3D fluid, cloth, or voxel-erosion simulations.
  - **Indirect Compaction, 32-Wide Bit-Packing & Buffer Packing**: Compact GPU/CPU-culled instances (`IndirectStorageBufferAttribute` + `atomicAdd` or `addUpdateRange` sparse compaction) so millions of grass blades/grains shade only kept instances; pack up to `472³` binary voxels into 32-bit `uint` words for 3×3×3 bitwise morphology + indirect visible-face emission; pack per-instance attributes into one `InstancedInterleavedBuffer` to stay under WebGPU's 8-buffer limit.
  - **Streaming State Textures, CSG Slicing & Worker Mips**: Stream 3×4 transform matrices, 1D elastic-wave PDE rims, or active-tile (`16×16`) thin-film heightfields via small `FloatType` `DataTexture`s with finite-difference normals; mirror radial SDF formulas between JS and TSL (`shape` + `maskNode`) for arbitrary-plane live CSG slices, cylindrical-roll vertex peeling (swap-pop pooled), and lockstep noise-erosion fronts (`BODY_LAG`); decode massive procedural/painted atlases into mip pyramids on a Web Worker and stream into `THREE.ExternalTexture` via budgeted `copyExternalImageToTexture`.
