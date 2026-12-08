import * as THREE from 'three';

export const ATMOSPHERE_UNIFORMS = {
  uTime: { value: 0 },
  uWindPhase: { value: 0 },
  uGust: { value: 0.35 },
  uAlpenglowDir: { value: new THREE.Vector3(-0.62, 0.16, 0.77).normalize() },
  uSkyZenith: { value: new THREE.Color('#0c142e') },
  uSkyMid: { value: new THREE.Color('#2b3763') },
  uHorizonGlow: { value: new THREE.Color('#e27d62') },
  uMistColor: { value: new THREE.Color('#475c88') },
  uMistGlowColor: { value: new THREE.Color('#b6786b') },
  uHazeColor: { value: new THREE.Color('#26355c') },
  uTwilightFade: { value: 0.0 } // 0 = vibrant alpenglow twilight, 1 = deeper blue hour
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
uniform float uTwilightFade;
uniform vec3 uAlpenglowDir;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uHorizonGlow;
uniform vec3 uMistColor;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
        mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
        mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbmCloud(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise3(p);
    p *= 2.04;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float elev = clamp(dir.y, -0.4, 1.0);
  float posY = max(elev, 0.0);

  // Indigo zenith -> slate-violet mid -> rose-gold alpenglow horizon
  vec3 zenith = uSkyZenith;
  vec3 mid = uSkyMid;
  vec3 horizon = mix(uHorizonGlow, vec3(0.55, 0.36, 0.44), uTwilightFade * 0.45);

  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.26, posY));
  col = mix(col, zenith, smoothstep(0.18, 0.85, posY));

  // Directional rose-gold alpenglow band near horizon
  float sunDot = max(dot(dir, normalize(uAlpenglowDir)), 0.0);
  float band = exp(-abs(elev - 0.03) * 7.5);
  col += vec3(1.15, 0.56, 0.36) * pow(sunDot, 3.5) * band * (0.85 - 0.35 * uTwilightFade);
  col += vec3(0.95, 0.42, 0.32) * pow(sunDot, 12.0) * exp(-max(elev, 0.0) * 5.0) * 0.55;

  // High-altitude twilight cirrus wisps catching alpenglow
  if (elev > 0.01) {
    vec2 uv = dir.xz / (elev + 0.18);
    float c = fbmCloud(vec3(uv * 0.55 + vec2(uTime * 0.004, -uTime * 0.002), 1.7));
    float wisp = smoothstep(0.48, 0.82, c) * smoothstep(0.01, 0.18, elev) * (1.0 - smoothstep(0.35, 0.85, elev));
    vec3 cloudCol = mix(vec3(0.24, 0.26, 0.42), vec3(0.96, 0.56, 0.42), pow(sunDot, 1.8) * 0.85 + 0.15);
    col = mix(col, cloudCol, wisp * 0.42);
  }

  // Faint stars at high zenith
  if (elev > 0.28) {
    vec3 starGrid = floor(dir * 260.0);
    float st = hash3(starGrid);
    if (st > 0.9965) {
      float twinkle = 0.7 + 0.3 * sin(uTime * 2.1 + st * 90.0);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(0.28, 0.72, elev) * twinkle * 0.55;
    }
  }

  // Below horizon: deep gorge mist reflection
  if (elev < 0.0) {
    col = mix(col, uMistColor * 0.52, smoothstep(0.0, -0.22, elev));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSkyDome(radius = 420) {
  const geo = new THREE.SphereGeometry(radius, 48, 32);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: ATMOSPHERE_UNIFORMS,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'alpenglow-sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

export function buildPMREMEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const sky = createSkyDome(50);
  envScene.add(sky);
  const rt = pmrem.fromScene(envScene, 0.04);
  sky.geometry.dispose();
  sky.material.dispose();
  pmrem.dispose();
  return rt.texture;
}

export function createAtmosphereLights(scene) {
  const group = new THREE.Group();
  group.name = 'atmosphere-lights';

  // Hemisphere fill: cold indigo sky vs slate-rose valley bounce
  const hemi = new THREE.HemisphereLight('#5c78b8', '#2a2232', 0.62);
  group.add(hemi);

  // Main key: crisp grazing rose-gold alpenglow directional light from WSW horizon
  const key = new THREE.DirectionalLight('#f2a57c', 2.15);
  key.position.set(-48, 17, 56);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 145;
  key.shadow.camera.left = -28;
  key.shadow.camera.right = 28;
  key.shadow.camera.top = 24;
  key.shadow.camera.bottom = -24;
  key.shadow.bias = -0.00045;
  key.shadow.normalBias = 0.025;
  group.add(key);

  // Cold twilight skylight rim fill from opposite NE zenith
  const rim = new THREE.DirectionalLight('#6689cf', 0.78);
  rim.position.set(32, 34, -36);
  group.add(rim);

  scene.add(group);
  return { group, hemi, key, rim };
}

/**
 * Shared Three.js PBR material patcher (onBeforeCompile + customProgramCacheKey).
 * Provides:
 * - World space position & normal (respecting instancing)
 * - Patina unpacking from vertex color RGB = (wear, cavity, anisotropy)
 * - Frost/rime dusting on upward exterior faces
 * - Pre-bloom specular clamp (<= 40.0)
 * - Capped two-medium analytic fog (clFog, fa <= 0.72, restrained forward scatter)
 */
export function patchPBRMaterial(mat, opts = {}) {
  const {
    patina = false,
    frost = 0.0,
    frostHeight = -3.0,
    fogScale = 1.0,
    windSway = 0.0,
    stringVib = false,
    thinGlass = false
  } = opts;

  const cacheKey = `alp-v4-p${patina ? 1 : 0}-f${frost > 0 ? 1 : 0}-fg${fogScale.toFixed(2)}-w${windSway > 0 ? 1 : 0}-s${stringVib ? 1 : 0}-g${thinGlass ? 1 : 0}`;
  mat.customProgramCacheKey = () => cacheKey;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ATMOSPHERE_UNIFORMS.uTime;
    shader.uniforms.uWindPhase = ATMOSPHERE_UNIFORMS.uWindPhase;
    shader.uniforms.uGust = ATMOSPHERE_UNIFORMS.uGust;
    shader.uniforms.uAlpenglowDir = ATMOSPHERE_UNIFORMS.uAlpenglowDir;
    shader.uniforms.uMistColor = ATMOSPHERE_UNIFORMS.uMistColor;
    shader.uniforms.uMistGlowColor = ATMOSPHERE_UNIFORMS.uMistGlowColor;
    shader.uniforms.uHazeColor = ATMOSPHERE_UNIFORMS.uHazeColor;
    if (opts.uHarpResonance) {
      shader.uniforms.uHarpResonance = opts.uHarpResonance;
    }

    // --- Vertex Shader Injections ---
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindPhase;
        uniform float uGust;
        ${stringVib ? 'uniform float uHarpResonance;' : ''}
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
          float swayMask = clamp((wpPre.y + 0.5) * 0.45, 0.0, 1.5);
          float ph = uWindPhase * 1.45 + wpPre.x * 0.73 + wpPre.z * 0.51;
          float amp = ${windSway.toFixed(4)} * (0.45 + 0.95 * uGust) * swayMask;
          transformed.x += sin(ph) * amp;
          transformed.z += cos(ph * 0.87 + 0.6) * amp * 0.72;
        }
        ` : ''}
        ${stringVib ? `
        {
          // Taut vertical Aeolian harp string vibration: ends pinned at uv.y = 0 and uv.y = 1
          float pin = sin(clamp(uv.y, 0.0, 1.0) * 3.14159265);
          float mode1 = sin(uTime * (26.0 + 18.0 * uHarpResonance) + position.x * 19.0);
          float mode2 = sin(uv.y * 6.283185 + uTime * 42.0) * 0.35;
          float vibAmp = (0.0022 + 0.0045 * uGust + 0.0038 * uHarpResonance) * pin;
          transformed.z += (mode1 + mode2) * vibAmp;
          transformed.x += cos(uTime * 31.0 + position.x * 13.0) * vibAmp * 0.45;
        }
        ` : ''}
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 alpWorldPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          alpWorldPos = instanceMatrix * alpWorldPos;
        #endif
        alpWorldPos = modelMatrix * alpWorldPos;
        vWorldPos = alpWorldPos.xyz;

        vec3 alpN = objectNormal;
        #ifdef USE_INSTANCING
          alpN = mat3(instanceMatrix) * alpN;
        #endif
        vWorldNormal = normalize(mat3(modelMatrix) * alpN);
        `
      );

    // --- Fragment Shader Injections ---
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec3 uAlpenglowDir;
        uniform vec3 uMistColor;
        uniform vec3 uMistGlowColor;
        uniform vec3 uHazeColor;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        ${patina ? 'varying vec3 vPatina;' : ''}
        `
      );

    if (patina) {
      // Do NOT multiply diffuseColor by raw patina attributes! Interpret vPatina as (wear, cavity, aniso)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          float patWear = clamp(vPatina.r, 0.0, 1.0);
          float patCav = clamp(vPatina.g, 0.0, 1.0);
          float patAniso = clamp(vPatina.b, 0.0, 1.0);
          // Burnished lighter edge wear + dark oil/grime inside deep cavities
          diffuseColor.rgb *= mix(1.0, 1.24, patWear * 0.7);
          float cavDark = smoothstep(0.45, 0.95, patCav);
          diffuseColor.rgb *= mix(1.0, 0.46, cavDark);
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor - vPatina.r * 0.16 + smoothstep(0.55, 0.95, vPatina.g) * -0.10, 0.08, 0.98);
          `
        );
    }

    if (frost > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float upFrost = smoothstep(0.62, 0.88, normalize(vWorldNormal).y);
        float elevMask = smoothstep(${frostHeight.toFixed(2)}, ${(frostHeight + 3.5).toFixed(2)}, vWorldPos.y);
        float f1 = sin(vWorldPos.x * 0.19 + vWorldPos.z * 0.13) * cos(vWorldPos.z * 0.23 - vWorldPos.x * 0.11);
        float f2 = sin(vWorldPos.x * 0.67 - vWorldPos.z * 0.53) * 0.45;
        float patchFrost = clamp(0.55 + 0.35 * f1 + 0.22 * f2, 0.0, 1.0);
        float frostAmt = clamp(upFrost * elevMask * ${frost.toFixed(3)} * (0.55 + 0.45 * patchFrost), 0.0, 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.72, 0.82), frostAmt * 0.72);
        roughnessFactor = mix(roughnessFactor, 0.46, frostAmt * 0.65);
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
        gl_FragColor.rgb = reflectedLight.directSpecular * 0.65 + reflectedLight.indirectSpecular * (0.55 + 2.4 * cFr) + totalEmissiveRadiance;
        gl_FragColor.a = clamp(0.055 + 0.62 * cFr, 0.05, 0.85);
        #include <dithering_fragment>
        `
      );
    }

    // Pre-bloom specular safety clamp (<= 40.0) right after lights_fragment_end
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `
      #include <lights_fragment_end>
      reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(40.0));
      `
    );

    // Capped two-medium analytic fog (clFog): valley mist vs upper-air haze, fa <= 0.72
    if (fogScale > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        /* glsl */ `
        {
          vec3 viewVec = vWorldPos - cameraPosition;
          float dist = length(viewVec);
          vec3 viewDir = viewVec / max(dist, 0.0001);

          // Low-altitude gorge mist concentrated below y = -1.5m
          float valleyHeight = max(vWorldPos.y + 4.2, 0.0);
          float valleyDensity = exp(-valleyHeight * 0.21);
          float mistAmt = (1.0 - exp(-dist * 0.024 * valleyDensity)) * 0.88;

          // Subtle upper-air twilight haze for distant ridge depth
          float hazeAmt = 1.0 - exp(-max(dist - 12.0, 0.0) * 0.0052);
          float fa = clamp((mistAmt + hazeAmt * 0.55) * ${fogScale.toFixed(3)}, 0.0, 0.72);

          // Restrained forward scatter (* 0.35) toward rose-gold alpenglow
          float fwd = pow(max(dot(viewDir, normalize(uAlpenglowDir)), 0.0), 4.0) * 0.35;
          vec3 mistCol = mix(uMistColor, uMistGlowColor, fwd + 0.12 * smoothstep(-18.0, 2.0, vWorldPos.y));
          vec3 fogCol = mix(uHazeColor, mistCol, clamp(mistAmt * 1.4, 0.0, 1.0));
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
    color: '#9db4d8',
    metalness: 0.0,
    roughness: 0.035,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  return patchPBRMaterial(mat, { thinGlass: true, fogScale: 0.85 });
}
