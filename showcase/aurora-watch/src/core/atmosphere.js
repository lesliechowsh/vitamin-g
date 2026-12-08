import * as THREE from 'three';

/**
 * Single source of atmosphere: aurora sky dome, PMREM IBL, key/fill lights,
 * shared material patch (world position/normal, patina, snow dust, capped fog,
 * pre-bloom specular clamp). Every outdoor material routes through this.
 */
export const ATMOSPHERE_UNIFORMS = {
  uTime: { value: 0 },
  uWindPhase: { value: 0 },
  uGust: { value: 0.35 },
  uMoonDir: { value: new THREE.Vector3(-0.38, 0.46, 0.8).normalize() },
  uZenith: { value: new THREE.Color('#050a16') },
  uHorizon: { value: new THREE.Color('#12242f') },
  uAuroraLow: { value: new THREE.Color('#46ffc0') },
  uAuroraMid: { value: new THREE.Color('#3ad7e8') },
  uAuroraHigh: { value: new THREE.Color('#8f6bff') },
  uHazeColor: { value: new THREE.Color('#0d1a26') },
  uMistColor: { value: new THREE.Color('#2c4457') },
  uAuroraFog: { value: new THREE.Color('#1c4a4a') }
};

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;
uniform vec3 uMoonDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uAuroraLow;
uniform vec3 uAuroraMid;
uniform vec3 uAuroraHigh;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}

float fbm3(vec3 p, int oct) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    if (i >= oct) break;
    s += a * noise3(p);
    p *= 2.03;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float e = dir.y;
  float posY = max(e, 0.0);
  float az = atan(dir.x, dir.z);

  // Deep polar-night gradient: indigo zenith -> teal horizon
  vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.62, posY));
  col += vec3(0.012, 0.035, 0.03) * exp(-posY * 8.0);

  // Aurora borealis curtains (three depth layers, additive over the sky)
  float belowMask = smoothstep(0.015, 0.10, e);
  float northBias = 0.55 + 0.45 * smoothstep(-0.4, 0.95, cos(az) * 0.7 + 0.3);
  vec3 aurora = vec3(0.0);
  for (int li = 0; li < 3; li++) {
    float fi = float(li);
    float hLag = 0.26 + fi * 0.085;
    float h =
      hLag +
      0.052 * sin(az * 2.15 + uTime * 0.045 + fi * 1.9) +
      0.026 * sin(az * 4.6 - uTime * 0.07 + fi * 3.1);
    float width = 0.055 + 0.028 * fi;
    float band = exp(-pow((e - h) / width, 2.0));

    float n1 = fbm3(vec3(az * 1.35 + uTime * 0.012, e * 2.1 - uTime * 0.016 + fi * 7.3, fi * 3.7), 3);
    float n2 = fbm3(vec3(az * 3.6 - uTime * 0.02, e * 0.9 + fi * 2.0, 11.0 + fi), 2);
    float rays = 0.35 + 0.65 * sin(az * (74.0 + fi * 26.0) + n1 * 12.0 + uTime * 0.06 + fi * 2.0);
    rays *= 0.55 + 0.45 * sin(az * (19.3 - fi * 4.1) - n2 * 9.0 + fi * 1.3);
    rays *= 0.58 + 0.42 * sin(az * (7.13 + fi * 1.7) + n1 * 5.0 + uTime * 0.017);
    rays = smoothstep(0.06, 1.0, rays);
    float curtain = smoothstep(0.30, 0.78, n1 * 0.62 + n2 * 0.38 + 0.18);

    float hRel = clamp((e - h) / (width * 3.2) + 0.5, 0.0, 1.0);
    vec3 bandCol = mix(uAuroraLow, uAuroraMid, smoothstep(0.1, 0.55, hRel));
    bandCol = mix(bandCol, uAuroraHigh, smoothstep(0.55, 0.98, hRel));

    aurora += bandCol * band * curtain * rays * (1.0 - fi * 0.22);
  }
  aurora *= northBias * belowMask * (1.0 - smoothstep(0.5, 0.86, posY));
  col += aurora * 1.65;

  // Faint zodiacal glow pooling near the horizon under the aurora
  col += uAuroraMid * 0.02 * exp(-abs(e - 0.09) * 10.0) * northBias;

  // Stars: three grids with size/twinkle variation, fading into the aurora
  float starMask = smoothstep(0.05, 0.22, posY) * (1.0 - smoothstep(0.55, 0.9, posY) * 0.55);
  for (int s = 0; s < 3; s++) {
    float layer = float(s);
    vec3 grid = floor(dir * (170.0 + layer * 130.0));
    float h = hash3(grid + layer * 19.0);
    if (h > 0.9968) {
      float tw = 0.55 + 0.45 * sin(uTime * (1.3 + h * 4.0) + h * 88.0);
      float b = (0.45 + 0.85 * hash3(grid + 5.0)) * tw;
      col += vec3(0.72, 0.82, 1.0) * starMask * b * 0.8;
    }
  }

  // Moon disc + layered halo
  vec3 md = normalize(uMoonDir);
  float mdot = max(dot(dir, md), 0.0);
  float disc = smoothstep(0.99955, 0.99982, mdot);
  col += vec3(0.93, 0.95, 1.0) * disc * 2.4;
  col += vec3(0.62, 0.76, 1.0) * pow(mdot, 320.0) * 0.7;
  col += vec3(0.30, 0.46, 0.72) * pow(mdot, 12.0) * 0.10;

  // Below-horizon: deep ice haze (mostly hidden by the snowfield)
  if (e < 0.0) {
    col = mix(col, vec3(0.035, 0.06, 0.075), smoothstep(0.0, -0.24, e));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSkyDome(radius = 460) {
  const geo = new THREE.SphereGeometry(radius, 56, 36);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: ATMOSPHERE_UNIFORMS,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'aurora-sky-dome';
  mesh.frustumCulled = false;
  // Draw after opaque terrain so early-Z rejects every pixel below the ridges;
  // the aurora shader only runs on the visible sky.
  mesh.renderOrder = 10;
  return mesh;
}

export function buildPMREMEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const sky = createSkyDome(45);
  envScene.add(sky);
  const rt = pmrem.fromScene(envScene, 0.045);
  sky.geometry.dispose();
  sky.material.dispose();
  pmrem.dispose();
  return rt.texture;
}

export function createAtmosphereLights(scene) {
  const group = new THREE.Group();
  group.name = 'atmosphere-lights';

  const hemi = new THREE.HemisphereLight('#4d6a93', '#070b10', 0.62);
  group.add(hemi);

  // Cold moonlight key from the north-west, casting long shadows toward camera
  const moon = new THREE.DirectionalLight('#b9cff2', 1.72);
  moon.position.set(-26, 30, 34);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.near = 4;
  moon.shadow.camera.far = 110;
  moon.shadow.camera.left = -30;
  moon.shadow.camera.right = 30;
  moon.shadow.camera.top = 26;
  moon.shadow.camera.bottom = -26;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  group.add(moon);

  // Aurora-side teal rim fill from the ice field (no shadow, soft)
  const rim = new THREE.DirectionalLight('#3fd9c8', 0.46);
  rim.position.set(9, 18, 52);
  group.add(rim);

  scene.add(group);
  return { group, hemi, moon, rim };
}

/**
 * Shared PBR patcher. Vertex channel color = (wear, cavity, anisotropy).
 * Options: patina, snowDust (up-facing accumulation), fogScale, windSway,
 * stringVib, thinGlass.
 */
export function patchPBRMaterial(mat, opts = {}) {
  const {
    patina = false,
    snowDust = 0.0,
    fogScale = 1.0,
    windSway = 0.0,
    stringVib = false,
    thinGlass = false,
    glint = 0.0
  } = opts;

  const cacheKey =
    `aw-v1-p${patina ? 1 : 0}-s${snowDust.toFixed(2)}-f${fogScale.toFixed(2)}` +
    `-w${windSway > 0 ? 1 : 0}-v${stringVib ? 1 : 0}-g${thinGlass ? 1 : 0}-gl${glint.toFixed(2)}`;
  mat.customProgramCacheKey = () => cacheKey;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ATMOSPHERE_UNIFORMS.uTime;
    shader.uniforms.uWindPhase = ATMOSPHERE_UNIFORMS.uWindPhase;
    shader.uniforms.uGust = ATMOSPHERE_UNIFORMS.uGust;
    shader.uniforms.uMoonDir = ATMOSPHERE_UNIFORMS.uMoonDir;
    shader.uniforms.uHazeColor = ATMOSPHERE_UNIFORMS.uHazeColor;
    shader.uniforms.uMistColor = ATMOSPHERE_UNIFORMS.uMistColor;
    shader.uniforms.uAuroraFog = ATMOSPHERE_UNIFORMS.uAuroraFog;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindPhase;
        uniform float uGust;
        ${stringVib ? 'uniform float uStringPh;' : ''}
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        ${patina ? 'varying vec3 vPatina;' : ''}
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        ${patina ? `
        #ifdef USE_COLOR
          vPatina = color;
        #else
          vPatina = vec3(0.0, 0.0, 0.0);
        #endif
        ` : ''}
        ${windSway > 0 ? `
        {
          vec4 instPos = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            instPos = instanceMatrix * instPos;
          #endif
          vec4 wpPre = modelMatrix * instPos;
          float swayMask = clamp((wpPre.y + 0.5) * 0.4, 0.0, 1.2);
          float ph = uWindPhase * 1.4 + wpPre.x * 0.71 + wpPre.z * 0.53;
          float amp = ${windSway.toFixed(4)} * (0.45 + 0.9 * uGust) * swayMask;
          transformed.x += sin(ph) * amp;
          transformed.z += cos(ph * 0.83 + 0.7) * amp * 0.7;
        }
        ` : ''}
        ${stringVib ? `
        {
          float pin = sin(clamp(uv.y, 0.0, 1.0) * 3.14159265);
          float vib = 0.0035 * pin * (0.4 + uGust);
          transformed.x += sin(uTime * 34.0 + position.y * 21.0) * vib;
          transformed.z += cos(uTime * 29.0 + position.y * 17.0) * vib;
        }
        ` : ''}
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 awWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          awWorld = instanceMatrix * awWorld;
        #endif
        awWorld = modelMatrix * awWorld;
        vWorldPos = awWorld.xyz;
        vec3 awN = objectNormal;
        #ifdef USE_INSTANCING
          awN = mat3(instanceMatrix) * awN;
        #endif
        vWorldNormal = normalize(mat3(modelMatrix) * awN);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform vec3 uHazeColor;
        uniform vec3 uMistColor;
        uniform vec3 uAuroraFog;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        ${patina ? 'varying vec3 vPatina;' : ''}
        float awHash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.2, 0.7, 0.4));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float awNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(awHash(i), awHash(i + vec3(1,0,0)), f.x),
                mix(awHash(i + vec3(0,1,0)), awHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(awHash(i + vec3(0,0,1)), awHash(i + vec3(1,0,1)), f.x),
                mix(awHash(i + vec3(0,1,1)), awHash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }
        `
      );

    if (patina) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          float patWear = clamp(vPatina.r, 0.0, 1.0);
          float patCav = clamp(vPatina.g, 0.0, 1.0);
          diffuseColor.rgb *= mix(1.0, 1.2, patWear * 0.65);
          diffuseColor.rgb *= mix(1.0, 0.48, smoothstep(0.42, 0.95, patCav));
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor - vPatina.r * 0.14 - smoothstep(0.55, 0.95, vPatina.g) * 0.1, 0.06, 0.98);
          `
        );
    }

    if (snowDust > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        {
          vec3 wn = normalize(vWorldNormal);
          vec3 wnQ = floor(vec3(vWorldPos.x * 3.0, vWorldPos.y * 3.0, vWorldPos.z * 3.0));
          float patchN = awNoise(wnQ * 0.5) * 0.55 + awNoise(vec3(vWorldPos.xz * 1.7, 3.0)) * 0.45;
          float up = smoothstep(0.30, 0.86, wn.y);
          float dust = clamp(up * ${snowDust.toFixed(3)} * (0.45 + 0.85 * patchN), 0.0, 0.9);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.80, 0.88), dust * 0.85);
          roughnessFactor = mix(roughnessFactor, 0.84, dust * 0.8);
        }
        `
      );
    }

    if (glint > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        {
          // Sparse view-dependent ice crystals on the snow crust
          vec3 gp = floor(vWorldPos * 42.0);
          float gh = awHash(gp);
          vec3 gN = normalize(vWorldNormal);
          vec3 gV = normalize(cameraPosition - vWorldPos);
          float fres = pow(1.0 - abs(dot(gN, gV)), 2.0);
          float glintMask = step(0.9952, gh) * fres * ${glint.toFixed(2)};
          diffuseColor.rgb += vec3(0.55, 0.68, 0.82) * glintMask * 0.35;
        }
        `
      );
    }

    if (thinGlass) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 gN = normalize(vWorldNormal);
        vec3 gV = normalize(cameraPosition - vWorldPos);
        float cFr = pow(1.0 - clamp(abs(dot(gN, gV)), 0.0, 1.0), 3.0);
        gl_FragColor.rgb = reflectedLight.directSpecular * 0.7 + reflectedLight.indirectSpecular * (0.5 + 2.2 * cFr) + totalEmissiveRadiance;
        gl_FragColor.a = clamp(0.045 + 0.58 * cFr, 0.04, 0.82);
        #include <dithering_fragment>
        `
      );
    }

    // Pre-bloom specular clamp
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `
      #include <lights_fragment_end>
      reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(40.0));
      `
    );

    // Capped two-medium analytic fog with aurora forward scatter
    if (fogScale > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        /* glsl */ `
        {
          vec3 viewVec = vWorldPos - cameraPosition;
          float dist = length(viewVec);
          vec3 viewDir = viewVec / max(dist, 0.0001);

          // Low blowing-snow haze hugging the ice
          float lowHeight = max(vWorldPos.y + 0.35, 0.0);
          float lowDensity = exp(-lowHeight * 0.30);
          float mist = (1.0 - exp(-dist * 0.020 * (0.35 + lowDensity))) * 0.72;

          // Upper-air haze keeps far ridges readable
          float haze = 1.0 - exp(-max(dist - 16.0, 0.0) * 0.0042);
          float fa = clamp((mist * 0.55 + haze * 0.72) * ${fogScale.toFixed(3)}, 0.0, 0.72);

          float fwd = pow(max(dot(viewDir, normalize(uMoonDir)), 0.0), 5.0) * 0.30;
          vec3 fogCol = mix(uHazeColor, uMistColor, clamp(mist * 1.5, 0.0, 1.0));
          fogCol = mix(fogCol, uAuroraFog, fwd + 0.10 * smoothstep(-2.0, 22.0, vWorldPos.y));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol, fa);
        }
        `
      );
    }
  };
  return mat;
}

export function createThinGlassMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#a9c4dd',
    metalness: 0,
    roughness: 0.04,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  return patchPBRMaterial(mat, { thinGlass: true, fogScale: 0.8 });
}

export function updateAtmosphere(time, windPh, gust) {
  ATMOSPHERE_UNIFORMS.uTime.value = time;
  ATMOSPHERE_UNIFORMS.uWindPhase.value = windPh;
  ATMOSPHERE_UNIFORMS.uGust.value = gust;
}
