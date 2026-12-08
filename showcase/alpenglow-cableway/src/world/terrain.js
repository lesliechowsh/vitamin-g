import * as THREE from 'three';
import { RNG, fbm2 } from '../core/rng.js';
import { ridgeY, ridgePathX, HARP_DEFS, clamp } from '../core/layout.js';
import { ATMOSPHERE_UNIFORMS, patchPBRMaterial } from '../core/atmosphere.js';
import { roundedBox, mergeGeos, paintPatina, SD } from '../craft/geo.js';

function createGraniteRidgeMesh(libs) {
  const segX = 140;
  const segZ = 150;
  const width = 136;
  const depth = 156;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  // Shift Z so range covers [-52, +104]
  geo.translate(0, 0, 26);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const col = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = ridgeY(x, z);
    pos.setY(i, y);
    uv.setXY(i, x * 0.22, z * 0.22);
  }
  geo.computeVertexNormals();

  const nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = nor.getY(i);
    const wear = clamp((ny - 0.55) * 1.4, 0, 0.8);
    const cav = clamp((0.6 - ny) * 0.9 + clamp((-y) * 0.03, 0, 0.5), 0, 0.9);
    col[i * 3] = wear;
    col[i * 3 + 1] = cav;
    col[i * 3 + 2] = 0.0;
    // Slight deterministic micro-jitter on steep non-path faces for natural crag facets
    if (ny < 0.72 && Math.abs(x) > 5.5) {
      const jit = fbm2(x * 0.6, z * 0.6, 2, 3191) * 0.18;
      pos.setY(i, y + jit);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();

  const mat = new THREE.MeshStandardMaterial({
    map: libs.granite.map,
    normalMap: libs.granite.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: libs.granite.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true
  });
  patchPBRMaterial(mat, { patina: true, frost: 0.75, frostHeight: -4.5, fogScale: 1.0 });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'granite-ridge-terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/**
 * Distant alpine peaks ringing the glacial gorge & horizon (multi-strata sculpted ridge ring).
 */
function createDistantPeaks(libs) {
  const segA = 160;
  const segR = 14;
  const geo = new THREE.PlaneGeometry(1, 1, segA, segR);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const col = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5; // 0..1 around azimuth
    const v = pos.getY(i) + 0.5; // 0..1 radial from inner foot to outer ridge
    const ang = u * Math.PI * 2;
    const rad = 115 + v * 135;
    const wx = Math.cos(ang) * rad;
    const wz = Math.sin(ang) * rad + 22;

    // Leave open canyon gap along the WSW alpenglow axis so horizon sky shines through
    const gorgeWindow = Math.exp(-((ang - Math.PI * 0.52) ** 2) / 0.14);
    const n1 = Math.abs(fbm2(Math.cos(ang) * 2.8 + 1.4, Math.sin(ang) * 2.8 - 0.9, 4, 8821));
    const n2 = Math.abs(fbm2(wx * 0.022, wz * 0.022, 4, 5147));
    const ridgeProfile = Math.sin(v * Math.PI);
    const peakH = (28 + n1 * 48 + n2 * 24) * Math.pow(ridgeProfile, 0.82) * (1.0 - gorgeWindow * 0.65);
    const wy = -26 + peakH;

    pos.setXYZ(i, wx, wy, wz);
    uv.setXY(i, u * 24, v * 4);
    col[i * 3] = clamp((wy - 6) / 35, 0, 0.9);
    col[i * 3 + 1] = clamp((10 - wy) / 40, 0, 0.7);
    col[i * 3 + 2] = 0;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: libs.granite.map,
    normalMap: libs.granite.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: libs.granite.roughnessMap,
    roughness: 0.95,
    metalness: 0.01,
    vertexColors: true,
    side: THREE.DoubleSide
  });
  patchPBRMaterial(mat, { patina: true, frost: 0.9, frostHeight: 2.0, fogScale: 0.72 });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'distant-alpine-peaks';
  return mesh;
}

/**
 * Dry-stone stepping slabs along the ridge path & west flank bypass.
 */
function createStonePath(libs) {
  const rng = new RNG(0x50415448);
  const slabs = [];

  // Main trail from z = -23.5 to station back door z = -10.8
  for (let z = -23.2; z <= -11.0; z += 0.92) {
    const cx = ridgePathX(z) + rng.range(-0.18, 0.18);
    const w = rng.range(1.25, 1.75);
    const d = rng.range(0.68, 0.84);
    const h = 0.11;
    const g = roundedBox(w, h, d, 0.025, 2);
    const y = ridgeY(cx, z);
    g.rotateY(rng.range(-0.12, 0.12));
    g.translate(cx, y + h * 0.35, z);
    paintPatina(g, { wear: 0.45, cavity: 0.25 });
    slabs.push(g);
  }

  // West bypass trail skirting around the cabin to the cantilevered deck
  for (let z = -10.5; z <= -4.4; z += 0.95) {
    const cx = -5.35 + rng.range(-0.1, 0.1);
    const w = rng.range(1.05, 1.35);
    const d = rng.range(0.7, 0.85);
    const h = 0.11;
    const g = roundedBox(w, h, d, 0.025, 2);
    const y = ridgeY(cx, z);
    g.rotateY(rng.range(-0.08, 0.08));
    g.translate(cx, y + h * 0.38, z);
    paintPatina(g, { wear: 0.42, cavity: 0.25 });
    slabs.push(g);
  }

  const merged = mergeGeos(slabs);
  const mat = new THREE.MeshStandardMaterial({
    map: libs.masonry.map,
    normalMap: libs.masonry.normalMap,
    roughnessMap: libs.masonry.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
    vertexColors: true
  });
  patchPBRMaterial(mat, { patina: true, frost: 0.4, frostHeight: -2.0 });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'ridge-stone-slabs';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Eroded granite boulders generated with 3D SDF + Surface Nets (SD.mesh).
 */
function createSDFBoulders(libs) {
  const rng = new RNG(0x424f554c);
  const group = new THREE.Group();
  group.name = 'sdf-granite-boulders';

  // Generate 3 distinct Surface Nets boulder archetypes
  const archetypes = [0, 1, 2].map((idx) => {
    const seed = 1000 + idx * 777;
    const sdf = (x, y, z) => {
      const a = SD.sphere(x * 0.92, y * 1.15, z * 0.85, 0.85);
      const b = SD.box(x - 0.28, y + 0.12, z + 0.15, 0.52, 0.48, 0.58);
      const c = SD.sphere(x + 0.35, y - 0.18, z - 0.2, 0.56);
      const d = SD.smin(SD.smin(a, b, 0.32), c, 0.28);
      const disp = fbm2(x * 1.8 + idx * 3.1, z * 1.8 - y * 1.4, 3, seed) * 0.16;
      return d + disp;
    };
    return SD.mesh(sdf, { min: [-1.3, -1.1, -1.3], max: [1.3, 1.1, 1.3] }, 34);
  });

  const mat = new THREE.MeshStandardMaterial({
    map: libs.granite.map,
    normalMap: libs.granite.normalMap,
    roughnessMap: libs.granite.roughnessMap,
    roughness: 0.91,
    metalness: 0.02,
    vertexColors: true
  });
  patchPBRMaterial(mat, { patina: true, frost: 0.72, frostHeight: -3.5 });

  // Place boulders flanking the ridge path, cliff edges, and gorge outcrops (clear of camera establishing corridor)
  const placements = [
    [-4.8, -20.5, 1.15], [3.6, -18.2, 1.35], [-5.6, -15.4, 1.25],
    [4.4, -12.4, 1.25], [-8.8, -9.8, 1.35], [5.8, -8.5, 1.55],
    [-8.6, -4.6, 1.15], [5.9, -4.2, 1.45], [-9.2, -14.2, 1.6],
    [6.5, -16.5, 1.8], [-4.4, -22.5, 1.3], [3.8, -21.5, 1.2],
    [-11.5, -6.5, 2.0], [8.8, -6.0, 2.1]
  ];

  for (let i = 0; i < placements.length; i++) {
    const [bx, bz, scale] = placements[i];
    // Keep clear of harps
    if (HARP_DEFS.some((h) => Math.hypot(h.x - bx, h.z - bz) < 1.85)) continue;
    const geo = archetypes[i % archetypes.length];
    const m = new THREE.Mesh(geo, mat);
    const y = ridgeY(bx, bz);
    m.position.set(bx, y + 0.12 * scale, bz);
    m.rotation.set(rng.range(-0.15, 0.15), rng.range(0, Math.PI * 2), rng.range(-0.15, 0.15));
    m.scale.set(scale * rng.range(0.9, 1.15), scale * rng.range(0.72, 0.98), scale * rng.range(0.9, 1.15));
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = `granite-boulder-${i}`;
    group.add(m);
  }
  return group;
}

/**
 * Luminous layered gorge mist sheets filling the glacial valley below y = -6m.
 */
function createValleyMist() {
  const group = new THREE.Group();
  group.name = 'glacial-gorge-mist';

  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: ATMOSPHERE_UNIFORMS.uTime,
      uMistColor: ATMOSPHERE_UNIFORMS.uMistColor,
      uMistGlowColor: ATMOSPHERE_UNIFORMS.uMistGlowColor,
      uAlpenglowDir: ATMOSPHERE_UNIFORMS.uAlpenglowDir
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uMistColor;
      uniform vec3 uMistGlowColor;
      uniform vec3 uAlpenglowDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          s += a * vnoise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.042 + vec2(uTime * 0.014, -uTime * 0.008);
        float n = fbm(p);
        float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x)
                   * smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float density = smoothstep(0.28, 0.78, n) * edge * 0.46;

        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        float fwd = pow(max(dot(viewDir, normalize(uAlpenglowDir)), 0.0), 3.0) * 0.42;
        vec3 col = mix(uMistColor, uMistGlowColor, fwd + 0.18 * n);
        gl_FragColor = vec4(col, density);
      }
    `
  });

  const layers = [
    { y: -7.5, z: 38, w: 120, d: 90 },
    { y: -12.5, z: 42, w: 140, d: 105 },
    { y: -18.5, z: 46, w: 165, d: 120 }
  ];
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    const geo = new THREE.PlaneGeometry(l.w, l.d, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mistMat);
    m.position.set(0, l.y, l.z);
    m.name = `gorge-mist-layer-${i}`;
    m.renderOrder = 4;
    group.add(m);
  }
  return group;
}

/**
 * GPU-driven drifting spindrift snow particles catching twilight alpenglow.
 */
function createSpindriftSnow() {
  const rng = new RNG(0x534e4f57);
  const count = 900;
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    pos[i * 3] = rng.range(-26, 26);
    pos[i * 3 + 1] = rng.range(-6, 14);
    pos[i * 3 + 2] = rng.range(-28, 36);
    seed[i * 3] = rng.next();
    seed[i * 3 + 1] = rng.range(0.6, 1.6);
    seed[i * 3 + 2] = rng.range(0.8, 2.2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uWindPhase: ATMOSPHERE_UNIFORMS.uWindPhase,
      uGust: ATMOSPHERE_UNIFORMS.uGust,
      uTime: ATMOSPHERE_UNIFORMS.uTime
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uWindPhase;
      uniform float uGust;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float driftX = mod(p.x + uWindPhase * (1.8 + aSeed.y) + 26.0, 52.0) - 26.0;
        float driftY = mod(p.y - uTime * (0.45 + 0.35 * aSeed.z) + sin(uWindPhase * 1.4 + aSeed.x * 6.28) * 0.45 + 6.0, 20.0) - 6.0;
        float driftZ = mod(p.z + uWindPhase * 0.65 * aSeed.y + 28.0, 64.0) - 28.0;
        vec4 mv = modelViewMatrix * vec4(driftX, driftY, driftZ, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((16.0 + 10.0 * aSeed.x) / max(-mv.z, 1.0), 1.5, 5.5);
        vAlpha = (0.18 + 0.34 * uGust) * smoothstep(42.0, 6.0, -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = dot(d, d);
        if (r > 0.25) discard;
        float soft = exp(-r * 14.0);
        gl_FragColor = vec4(vec3(0.95, 0.85, 0.82) * soft, soft * vAlpha);
      }
    `
  });

  const pts = new THREE.Points(geo, mat);
  pts.name = 'spindrift-snow';
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  return pts;
}

/**
 * Zero-CPU GPU vertex-shader alpine choughs (aOrbit, aPar) banking over the gorge.
 */
function createGPUChoughs(libs) {
  const rng = new RNG(0x42495244);
  const count = 14;

  // Stylized bird double-wing silhouette (12 triangles)
  const verts = new Float32Array([
    // Left inner wing
    0, 0, 0.14,  -0.32, 0.02, 0.04,  0, 0, -0.14,
    // Left outer wing tip
    -0.32, 0.02, 0.04,  -0.68, 0.04, -0.08,  0, 0, -0.14,
    // Right inner wing
    0, 0, 0.14,  0, 0, -0.14,  0.32, 0.02, 0.04,
    // Right outer wing tip
    0.32, 0.02, 0.04,  0, 0, -0.14,  0.68, 0.04, -0.08,
    // Tail fan
    0, 0, -0.12,  -0.12, 0, -0.34,  0.12, 0, -0.34
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();

  const aOrbit = new Float32Array(count * 4);
  const aPar = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    // Orbit out over the gorge (z = 16..42, y = 2..11)
    aOrbit[i * 4] = rng.range(-10, 10);
    aOrbit[i * 4 + 1] = rng.range(1.5, 11.5);
    aOrbit[i * 4 + 2] = rng.range(18, 42);
    aOrbit[i * 4 + 3] = rng.range(7.5, 16.0);

    aPar[i * 4] = rng.range(0.18, 0.34) * (rng.next() > 0.5 ? 1 : -1);
    aPar[i * 4 + 1] = rng.range(0, Math.PI * 2);
    aPar[i * 4 + 2] = rng.range(6.5, 9.5);
    aPar[i * 4 + 3] = rng.range(0.85, 1.25);
  }

  geo.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(aOrbit, 4));
  geo.setAttribute('aPar', new THREE.InstancedBufferAttribute(aPar, 4));

  const mat = new THREE.MeshStandardMaterial({
    color: '#171c2b',
    roughnessMap: libs.slate.roughnessMap,
    roughness: 0.72,
    metalness: 0.08,
    side: THREE.DoubleSide
  });

  mat.customProgramCacheKey = () => 'alp-choughs-v4';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ATMOSPHERE_UNIFORMS.uTime;
    shader.uniforms.uMistColor = ATMOSPHERE_UNIFORMS.uMistColor;
    shader.uniforms.uHazeColor = ATMOSPHERE_UNIFORMS.uHazeColor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute vec4 aOrbit;
        attribute vec4 aPar;
        uniform float uTime;
        varying vec3 vWorldPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float ang = aPar.y + uTime * aPar.x;
        float r = aOrbit.w;
        vec3 center = vec3(
          aOrbit.x + cos(ang) * r,
          aOrbit.y + sin(ang * 2.0 + aPar.y) * 1.1,
          aOrbit.z + sin(ang) * r * 0.75
        );
        // Wing flap articulation
        float span = abs(transformed.x);
        float flap = sin(uTime * aPar.z + aPar.y * 3.0) * 0.42 * smoothstep(0.05, 0.65, span);
        transformed.y += flap;
        transformed *= aPar.w;

        // Tangent heading & inward bank
        vec3 fwd = normalize(vec3(-sin(ang) * aPar.x, 0.0, cos(ang) * 0.75 * aPar.x));
        vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
        vec3 up = normalize(cross(right, fwd));
        float bank = -sign(aPar.x) * 0.34;
        vec3 bankedRight = right * cos(bank) + up * sin(bank);
        vec3 bankedUp = -right * sin(bank) + up * cos(bank);

        transformed = center + bankedRight * transformed.x + bankedUp * transformed.y + fwd * transformed.z;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vWorldPos;
        uniform vec3 uMistColor;
        uniform vec3 uHazeColor;
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(40.0));
        `
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        float d = length(vWorldPos - cameraPosition);
        float fa = clamp(1.0 - exp(-max(d - 12.0, 0.0) * 0.008), 0.0, 0.62);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeColor, fa);
        `
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'gpu-alpine-choughs';
  mesh.frustumCulled = false;
  return mesh;
}

export function createTerrainWorld(libs) {
  const group = new THREE.Group();
  group.name = 'terrain-world';
  group.add(createGraniteRidgeMesh(libs));
  group.add(createDistantPeaks(libs));
  group.add(createStonePath(libs));
  group.add(createSDFBoulders(libs));
  group.add(createValleyMist());
  group.add(createSpindriftSnow());
  group.add(createGPUChoughs(libs));
  return group;
}
