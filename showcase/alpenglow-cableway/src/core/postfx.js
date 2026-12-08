import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Half-res Contact AO: discontinuity-aware normals, 12 golden-angle taps, IGN jitter, depth-aware radius
const AO_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform mat4 uProj;
uniform vec2 uTexelSize;

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 viewPosFromDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  vec4 ndc = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 vp = uInvProj * ndc;
  return vp.xyz / vp.w;
}

void main() {
  float d0 = texture2D(tDepth, vUv).r;
  if (d0 >= 0.9999) {
    gl_FragColor = vec4(1.0);
    return;
  }

  vec3 P = viewPosFromDepth(vUv);
  vec3 Pr = viewPosFromDepth(vUv + vec2(uTexelSize.x, 0.0));
  vec3 Pl = viewPosFromDepth(vUv - vec2(uTexelSize.x, 0.0));
  vec3 Pu = viewPosFromDepth(vUv + vec2(0.0, uTexelSize.y));
  vec3 Pd = viewPosFromDepth(vUv - vec2(0.0, uTexelSize.y));

  vec3 dxa = Pr - P;
  vec3 dxb = P - Pl;
  vec3 dx = abs(dxa.z) < abs(dxb.z) ? dxa : dxb;

  vec3 dya = Pu - P;
  vec3 dyb = P - Pd;
  vec3 dy = abs(dya.z) < abs(dyb.z) ? dya : dyb;

  vec3 N = normalize(cross(dx, dy));

  float jitter = ign(gl_FragCoord.xy);
  float baseAngle = jitter * 6.2831853;
  float radius = clamp(0.45 + (-P.z) * 0.025, 0.45, 1.35);

  float occ = 0.0;
  const int TAPS = 12;
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i) + 0.5;
    float frac = fi / float(TAPS);
    float ang = baseAngle + fi * 2.3999632;
    float r = radius * sqrt(frac);

    vec3 sampleOff = vec3(cos(ang), sin(ang), 0.35 + 0.4 * frac) * r;
    // Align roughly with normal hemisphere
    vec3 dir = normalize(sampleOff + N * 0.85);
    vec3 S = P + dir * r;

    vec4 clip = uProj * vec4(S, 1.0);
    vec2 suv = (clip.xy / clip.w) * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;

    float sd = texture2D(tDepth, suv).r;
    if (sd >= 0.9999) continue;
    vec3 Psample = viewPosFromDepth(suv);
    vec3 diff = Psample - P;
    float dist = length(diff);
    float rangeCheck = smoothstep(radius * 1.4, 0.0, abs(P.z - Psample.z));
    float bias = 0.025 + 0.002 * (-P.z);
    float horizon = max(0.0, dot(N, diff / max(dist, 0.0001)) - bias);
    occ += horizon * rangeCheck * (1.0 - smoothstep(0.0, radius * 1.3, dist));
  }

  occ = clamp(1.0 - (occ / float(TAPS)) * 1.65, 0.18, 1.0);
  gl_FragColor = vec4(occ, -P.z * 0.01, 0.0, 1.0);
}
`;

// Separable ±3-tap depth-weighted bilateral blur for AO
const AO_BLUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform vec2 uDir;
uniform mat4 uInvProj;

float linearZ(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  vec4 vp = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return -vp.z / vp.w;
}

void main() {
  float c = texture2D(tAO, vUv).r;
  float z = linearZ(vUv);
  float wSum = 1.0;
  float sum = c;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 suv = vUv + uDir * float(i);
    float sc = texture2D(tAO, suv).r;
    float sz = linearZ(suv);
    float spatial = exp(-float(i * i) / 6.0);
    float depthW = exp(-abs(z - sz) / (0.025 * z + 0.002));
    float w = spatial * depthW;
    sum += sc * w;
    wSum += w;
  }
  gl_FragColor = vec4(sum / wSum, 0.0, 0.0, 1.0);
}
`;

// Karis-weighted Bloom Prefilter + Downsample
const BLOOM_DOWN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexelSize;
uniform float uPrefilter;

float max3(vec3 c) { return max(c.r, max(c.g, c.b)); }

vec3 karisSample(vec2 uv) {
  vec3 c = texture2D(tSrc, uv).rgb;
  c = min(c, vec3(32.0));
  if (uPrefilter > 0.5) {
    float l = max3(c);
    float thresh = 1.05;
    float soft = clamp((l - thresh * 0.65) / max(thresh * 0.7, 0.001), 0.0, 1.0);
    float gain = max(l - thresh, 0.0) + soft * soft * 0.25;
    c *= gain / max(l, 0.0001);
    float kw = 1.0 / (1.0 + max3(c));
    return c * kw;
  }
  return c;
}

void main() {
  vec2 e = uTexelSize;
  vec3 a = karisSample(vUv + vec2(-e.x, -e.y));
  vec3 b = karisSample(vUv + vec2( e.x, -e.y));
  vec3 c = karisSample(vUv + vec2(-e.x,  e.y));
  vec3 d = karisSample(vUv + vec2( e.x,  e.y));
  vec3 m = karisSample(vUv);
  vec3 col = (a + b + c + d) * 0.125 + m * 0.5;
  gl_FragColor = vec4(col, 1.0);
}
`;

// 9-tap tent upsample for Bloom
const BLOOM_UP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform sampler2D tAdd;
uniform vec2 uTexelSize;
uniform float uAddWeight;

void main() {
  vec2 e = uTexelSize * 1.15;
  vec3 s =
    texture2D(tSrc, vUv + vec2(-e.x, -e.y)).rgb * 1.0 +
    texture2D(tSrc, vUv + vec2( 0.0, -e.y)).rgb * 2.0 +
    texture2D(tSrc, vUv + vec2( e.x, -e.y)).rgb * 1.0 +
    texture2D(tSrc, vUv + vec2(-e.x,  0.0)).rgb * 2.0 +
    texture2D(tSrc, vUv).rgb * 4.0 +
    texture2D(tSrc, vUv + vec2( e.x,  0.0)).rgb * 2.0 +
    texture2D(tSrc, vUv + vec2(-e.x,  e.y)).rgb * 1.0 +
    texture2D(tSrc, vUv + vec2( 0.0,  e.y)).rgb * 2.0 +
    texture2D(tSrc, vUv + vec2( e.x,  e.y)).rgb * 1.0;
  s /= 16.0;
  vec3 base = texture2D(tAdd, vUv).rgb;
  gl_FragColor = vec4(base * uAddWeight + s, 1.0);
}
`;

// Final Filmic Composite: Warm-Umbra AO, Bloom, Blended Lum/Channel ACES/AgX, Vignette, High-Passed Grain, TPDF Dither
const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tAO;
uniform float uUseAO;
uniform float uUseBloom;
uniform float uBloomStrength;
uniform float uExposure;
uniform float uAspect;
uniform float uLetterbox;
uniform float uFade;
uniform float uFrame;
uniform float uGrain;

vec3 acesCurve(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float acesScalar(float x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Hue-preserving blended luminance + channel ACES/AgX rolloff
vec3 toneMapFilmic(vec3 col) {
  col *= uExposure;
  vec3 byCh = acesCurve(col);
  float luma = max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
  float mappedL = acesScalar(luma);
  vec3 byLum = col * (mappedL / luma);
  // Warm highlight rolloff toward pale ivory without shifting alpenglow pink
  vec3 blended = mix(byLum, byCh, 0.55);
  return clamp(blended, 0.0, 1.0);
}

float pcgHash(vec2 p, float f) {
  uvec3 v = uvec3(uint(p.x), uint(p.y), uint(f));
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.x) / 4294967295.0;
}

float highPassGrain(vec2 px, float f) {
  float c = pcgHash(px, f);
  float l = pcgHash(px + vec2(-1.0,  0.0), f);
  float r = pcgHash(px + vec2( 1.0,  0.0), f);
  float u = pcgHash(px + vec2( 0.0,  1.0), f);
  float d = pcgHash(px + vec2( 0.0, -1.0), f);
  return clamp(c - 0.25 * (l + r + u + d), -0.5, 0.5);
}

void main() {
  // Letterbox bars
  if (uLetterbox > 0.001 && (vUv.y < uLetterbox || vUv.y > 1.0 - uLetterbox)) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Subtle edge chromatic aberration (<= 0.0004)
  vec2 fromCenter = vUv - 0.5;
  float r2 = dot(fromCenter, fromCenter);
  vec2 ca = fromCenter * r2 * 0.00038;
  float cr = texture2D(tScene, vUv + ca).r;
  float cg = texture2D(tScene, vUv).g;
  float cb = texture2D(tScene, vUv - ca).b;
  vec3 col = vec3(cr, cg, cb);

  // Warm-umbra Contact AO (attenuated on bright lights/emissives)
  if (uUseAO > 0.5) {
    float ao = texture2D(tAO, vUv).r;
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float occ = (1.0 - ao) * (1.0 - smoothstep(0.55, 2.2, luma));
    vec3 umbraTint = vec3(0.24, 0.17, 0.16);
    col *= mix(vec3(1.0), umbraTint, clamp(occ * 0.85, 0.0, 0.85));
  }

  // Karis Bloom
  if (uUseBloom > 0.5) {
    vec3 bloom = texture2D(tBloom, vUv).rgb;
    col += bloom * uBloomStrength;
  }

  // Filmic tone mapping + subtle shadow/highlight split grade
  col = toneMapFilmic(col);

  // Aspect-corrected vignette (~0.22)
  vec2 vigUv = (vUv - 0.5) * vec2(uAspect, 1.0);
  float vig = 1.0 - smoothstep(0.45, 1.25, length(vigUv)) * 0.22;
  col *= vig;

  // Linear -> sRGB encode
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // 4-neighbor high-passed PCG blue-noise film grain (<= 0.008) + TPDF 8-bit dither
  float hp = highPassGrain(gl_FragCoord.xy, uFrame);
  col += hp * uGrain;
  float tpdf = (pcgHash(gl_FragCoord.xy, uFrame + 17.0) + pcgHash(gl_FragCoord.xy, uFrame + 53.0) - 1.0) / 255.0;
  col += tpdf;

  col *= clamp(1.0 - uFade, 0.0, 1.0);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const ACCUM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tNew;
uniform sampler2D tPrev;
uniform float uWeight;
void main() {
  vec3 n = texture2D(tNew, vUv).rgb;
  vec3 p = texture2D(tPrev, vUv).rgb;
  gl_FragColor = vec4(mix(p, n, uWeight), 1.0);
}
`;

function halton(index, base) {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

export class PostFXPipeline {
  constructor(renderer, width, height) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    this.quality = 'HIGH'; // HIGH | MEDIUM | LOW
    this.frameCounter = 0;

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.fsScene = new THREE.Scene();
    this.fsMesh = new THREE.Mesh(quadGeo, null);
    this.fsMesh.frustumCulled = false;
    this.fsScene.add(this.fsMesh);

    this.aoMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: AO_FRAG,
      uniforms: {
        tDepth: { value: null },
        uInvProj: { value: new THREE.Matrix4() },
        uProj: { value: new THREE.Matrix4() },
        uTexelSize: { value: new THREE.Vector2() }
      },
      depthTest: false,
      depthWrite: false
    });

    this.aoBlurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: AO_BLUR_FRAG,
      uniforms: {
        tAO: { value: null },
        tDepth: { value: null },
        uDir: { value: new THREE.Vector2() },
        uInvProj: { value: new THREE.Matrix4() }
      },
      depthTest: false,
      depthWrite: false
    });

    this.bloomDownMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_DOWN_FRAG,
      uniforms: {
        tSrc: { value: null },
        uTexelSize: { value: new THREE.Vector2() },
        uPrefilter: { value: 0 }
      },
      depthTest: false,
      depthWrite: false
    });

    this.bloomUpMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_UP_FRAG,
      uniforms: {
        tSrc: { value: null },
        tAdd: { value: null },
        uTexelSize: { value: new THREE.Vector2() },
        uAddWeight: { value: 1.0 }
      },
      depthTest: false,
      depthWrite: false
    });

    this.accumMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: ACCUM_FRAG,
      uniforms: {
        tNew: { value: null },
        tPrev: { value: null },
        uWeight: { value: 1.0 }
      },
      depthTest: false,
      depthWrite: false
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        tAO: { value: null },
        uUseAO: { value: 1.0 },
        uUseBloom: { value: 1.0 },
        uBloomStrength: { value: 0.24 },
        uExposure: { value: 1.12 },
        uAspect: { value: width / height },
        uLetterbox: { value: 0.0 },
        uFade: { value: 0.0 },
        uFrame: { value: 0.0 },
        uGrain: { value: 0.0065 }
      },
      depthTest: false,
      depthWrite: false
    });

    this._createTargets(width, height);
  }

  _makeRT(w, h, opts = {}) {
    return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: !!opts.depth,
      stencilBuffer: false,
      samples: opts.samples || 0,
      depthTexture: opts.depthTexture || null
    });
  }

  _createTargets(w, h) {
    this._disposeTargets();
    // Keep samples=0 on rtMain when DepthTexture is attached for universal Metal/ANGLE depth-AO safety
    const samples = 0;

    const depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;

    this.rtMain = this._makeRT(w, h, { depth: true, samples, depthTexture: depthTex });
    this.rtResolve = this._makeRT(w, h, { depth: false, samples: 0 }); // clean resolved texture for accum

    const hw = Math.max(2, Math.floor(w / 2));
    const hh = Math.max(2, Math.floor(h / 2));
    this.rtAO1 = this._makeRT(hw, hh);
    this.rtAO2 = this._makeRT(hw, hh);

    this.bloomDown = [];
    this.bloomUp = [];
    let bw = hw;
    let bh = hh;
    for (let i = 0; i < 5; i++) {
      this.bloomDown.push(this._makeRT(bw, bh));
      this.bloomUp.push(this._makeRT(bw, bh));
      bw = Math.max(2, Math.floor(bw / 2));
      bh = Math.max(2, Math.floor(bh / 2));
    }

    this.rtAccumA = this._makeRT(w, h);
    this.rtAccumB = this._makeRT(w, h);
  }

  _disposeTargets() {
    const all = [
      this.rtMain,
      this.rtResolve,
      this.rtAO1,
      this.rtAO2,
      this.rtAccumA,
      this.rtAccumB,
      ...(this.bloomDown || []),
      ...(this.bloomUp || [])
    ];
    for (const rt of all) {
      if (rt) {
        if (rt.depthTexture) rt.depthTexture.dispose();
        rt.dispose();
      }
    }
  }

  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    this._createTargets(this.width, this.height);
  }

  resize(width, height) {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.compositeMat.uniforms.uAspect.value = width / Math.max(1, height);
    this._createTargets(width, height);
  }

  _runQuad(mat, target) {
    this.fsMesh.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.orthoCam);
  }

  _postProcessAndPresent(sceneTex, camera, opts = {}) {
    const useAO = this.quality !== 'LOW';
    const useBloom = true;

    if (useAO) {
      this.aoMat.uniforms.tDepth.value = this.rtMain.depthTexture;
      this.aoMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      this.aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
      this.aoMat.uniforms.uTexelSize.value.set(1 / this.width, 1 / this.height);
      this._runQuad(this.aoMat, this.rtAO1);

      this.aoBlurMat.uniforms.tDepth.value = this.rtMain.depthTexture;
      this.aoBlurMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);

      this.aoBlurMat.uniforms.tAO.value = this.rtAO1.texture;
      this.aoBlurMat.uniforms.uDir.value.set(1 / this.rtAO1.width, 0);
      this._runQuad(this.aoBlurMat, this.rtAO2);

      this.aoBlurMat.uniforms.tAO.value = this.rtAO2.texture;
      this.aoBlurMat.uniforms.uDir.value.set(0, 1 / this.rtAO1.height);
      this._runQuad(this.aoBlurMat, this.rtAO1);
    }

    // 5-mip Karis-weighted bloom pyramid
    let srcTex = sceneTex;
    let srcW = this.width;
    let srcH = this.height;
    for (let i = 0; i < 5; i++) {
      this.bloomDownMat.uniforms.tSrc.value = srcTex;
      this.bloomDownMat.uniforms.uTexelSize.value.set(1 / srcW, 1 / srcH);
      this.bloomDownMat.uniforms.uPrefilter.value = i === 0 ? 1.0 : 0.0;
      this._runQuad(this.bloomDownMat, this.bloomDown[i]);
      srcTex = this.bloomDown[i].texture;
      srcW = this.bloomDown[i].width;
      srcH = this.bloomDown[i].height;
    }

    // Upsample pyramid
    for (let i = 3; i >= 0; i--) {
      const lower = i === 3 ? this.bloomDown[4] : this.bloomUp[i + 1];
      this.bloomUpMat.uniforms.tSrc.value = lower.texture;
      this.bloomUpMat.uniforms.tAdd.value = this.bloomDown[i].texture;
      this.bloomUpMat.uniforms.uTexelSize.value.set(1 / lower.width, 1 / lower.height);
      this.bloomUpMat.uniforms.uAddWeight.value = 1.0;
      this._runQuad(this.bloomUpMat, this.bloomUp[i]);
    }

    const u = this.compositeMat.uniforms;
    u.tScene.value = sceneTex;
    u.tBloom.value = this.bloomUp[0].texture;
    u.tAO.value = this.rtAO1.texture;
    u.uUseAO.value = useAO ? 1.0 : 0.0;
    u.uUseBloom.value = useBloom ? 1.0 : 0.0;
    u.uExposure.value = opts.exposure ?? 1.12;
    u.uLetterbox.value = opts.letterbox ?? 0.0;
    u.uFade.value = opts.fade ?? 0.0;
    u.uFrame.value = ++this.frameCounter;
    u.uGrain.value = opts.grain ?? 0.0065;

    this._runQuad(this.compositeMat, null);
  }

  render(scene, camera, opts = {}) {
    this.renderer.setRenderTarget(this.rtMain);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this._postProcessAndPresent(this.rtMain.texture, camera, opts);
  }

  /**
   * Offline Halton sub-frame accumulation for Cinema MP4 capture:
   * - Halton (2,3) oblique-frustum AA
   * - Halton (5,7) circular thin-lens DoF aperture jitter
   * - Shutter-window time jitter via updateAtTime(tj)
   */
  renderHaltonAccum(scene, camera, baseTime, updateAtTime, subFrames = 6, dofOpts = {}, postOpts = {}) {
    if (subFrames <= 1) {
      updateAtTime(baseTime);
      this.render(scene, camera, postOpts);
      return;
    }

    // Evaluate exact base time first so savedPos/savedProj represent the target frame
    updateAtTime(baseTime);
    const savedPos = camera.position.clone();
    const savedProj = camera.projectionMatrix.clone();
    const savedInvProj = camera.projectionMatrixInverse.clone();

    const focusDist = Math.max(0.5, dofOpts.focusDist ?? 12.0);
    const aperture = dofOpts.aperture ?? 0.016;
    const shutter = 1 / 60; // 180-degree shutter at 30fps

    const right = new THREE.Vector3();
    const up = new THREE.Vector3();

    try {
      let readAccum = this.rtAccumA;
      let writeAccum = this.rtAccumB;

      for (let i = 0; i < subFrames; i++) {
        const jx = halton(i + 1, 2) - 0.5;
        const jy = halton(i + 1, 3) - 0.5;
        const r = Math.sqrt(halton(i + 1, 5));
        const theta = halton(i + 1, 7) * Math.PI * 2;
        const lx = r * Math.cos(theta) * aperture;
        const ly = r * Math.sin(theta) * aperture;

        const dtShutter = ((i + 0.5) / subFrames - 0.5) * shutter;
        updateAtTime(Math.max(0, baseTime + dtShutter));

        const subPos = camera.position.clone();
        const subProj = camera.projectionMatrix.clone();
        right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        up.set(0, 1, 0).applyQuaternion(camera.quaternion);

        camera.position.copy(subPos).addScaledVector(right, lx).addScaledVector(up, ly);
        camera.updateMatrixWorld();

        camera.projectionMatrix.copy(subProj);
        const m = camera.projectionMatrix.elements;
        m[8] += (2 * jx) / this.width - (m[0] * lx) / focusDist;
        m[9] += (2 * jy) / this.height - (m[5] * ly) / focusDist;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

        this.renderer.setRenderTarget(this.rtMain);
        this.renderer.clear();
        this.renderer.render(scene, camera);

        this.accumMat.uniforms.tNew.value = this.rtMain.texture;
        this.accumMat.uniforms.tPrev.value = readAccum.texture;
        this.accumMat.uniforms.uWeight.value = 1.0 / (i + 1);
        this._runQuad(this.accumMat, writeAccum);

        const tmp = readAccum;
        readAccum = writeAccum;
        writeAccum = tmp;
      }

      // Restore exact base camera & scene state for AO depth pass + present
      camera.position.copy(savedPos);
      camera.projectionMatrix.copy(savedProj);
      camera.projectionMatrixInverse.copy(savedInvProj);
      camera.updateMatrixWorld();
      updateAtTime(baseTime);

      // Re-render depth buffer at exact center time for crisp AO
      this.renderer.setRenderTarget(this.rtMain);
      this.renderer.clear();
      this.renderer.render(scene, camera);

      this._postProcessAndPresent(readAccum.texture, camera, postOpts);
    } finally {
      camera.position.copy(savedPos);
      camera.projectionMatrix.copy(savedProj);
      camera.projectionMatrixInverse.copy(savedInvProj);
      camera.updateMatrixWorld();
    }
  }

  dispose() {
    this._disposeTargets();
    this.fsMesh.geometry.dispose();
    this.aoMat.dispose();
    this.aoBlurMat.dispose();
    this.bloomDownMat.dispose();
    this.bloomUpMat.dispose();
    this.accumMat.dispose();
    this.compositeMat.dispose();
  }
}
