import * as THREE from 'three';
import { RNG } from '../core/rng.js';

/**
 * Two GPU point systems (zero CPU per-flake work): sparse drifting snowfall and
 * fast low blowing-snow grains. The whole field rides with the camera so the
 * storm never runs out, while the shader keeps world-space wind direction.
 */
export function createSnowfall() {
  const group = new THREE.Group();
  group.name = 'snowfall';

  const makeSystem = (count, opts) => {
    const {
      height, sizeMin, sizeMax, speedMin, speedMax, windScale, seed
    } = opts;
    const rng = new RNG(seed);
    const pos = new Float32Array(count * 3);
    const seedAttr = new Float32Array(count);
    const sizeAttr = new Float32Array(count);
    const speedAttr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rng.range(-46, 46);
      pos[i * 3 + 1] = rng.range(0, height);
      pos[i * 3 + 2] = rng.range(-46, 46);
      seedAttr[i] = rng.next();
      sizeAttr[i] = rng.range(sizeMin, sizeMax);
      speedAttr[i] = rng.range(speedMin, speedMax);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedAttr, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeAttr, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speedAttr, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height * 0.5, 0), 70);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGust: { value: 0.4 },
        uHeight: { value: height },
        uWindScale: { value: windScale },
        uAlpha: { value: opts.alpha ?? 0.6 },
        uStretch: { value: opts.stretch ?? 1 },
        uTint: { value: new THREE.Color(opts.tint || '#dfeaf5') }
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uGust;
        uniform float uHeight;
        uniform float uWindScale;
        attribute float aSeed;
        attribute float aSize;
        attribute float aSpeed;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float fall = uTime * aSpeed * (0.75 + 0.55 * uGust);
          p.y = mod(position.y - fall, uHeight);
          float ph = uTime * (0.5 + aSeed * 0.7) + aSeed * 6.2831;
          p.x += sin(ph) * (0.65 + uGust * 1.5) + uTime * uWindScale * (0.4 + 0.6 * aSeed);
          p.z += cos(ph * 0.83 + 1.7) * (0.5 + uGust) + uTime * uWindScale * 0.35;
          p.x = mod(p.x + 46.0, 92.0) - 46.0;
          p.z = mod(p.z + 46.0, 92.0) - 46.0;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(-mv.z, 0.1);
          gl_PointSize = aSize * (240.0 / dist);
          gl_PointSize = clamp(gl_PointSize, 0.55, 6.0);
          // Fade the largest near-camera flakes; tiny soft streaks read as
          // snowfall instead of bright confetti against the aurora.
          vAlpha = smoothstep(60.0, 6.0, dist) * smoothstep(1.2, 3.6, dist) * (0.35 + 0.65 * aSeed);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying float vAlpha;
        uniform vec3 uTint;
        uniform float uAlpha;
        uniform float uStretch;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(vec2(c.x * uStretch, c.y));
          float a = smoothstep(0.5, 0.12, d) * vAlpha * uAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uTint, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, mat };
  };

  const flakes = makeSystem(1700, {
    height: 26, sizeMin: 0.03, sizeMax: 0.095, speedMin: 0.7, speedMax: 1.9,
    windScale: 0.55, seed: 0x534e4f57, alpha: 0.58, stretch: 1.7, tint: '#e4eef8'
  });
  const drift = makeSystem(650, {
    height: 2.6, sizeMin: 0.018, sizeMax: 0.06, speedMin: 1.6, speedMax: 3.4,
    windScale: 1.9, seed: 0x44524946, alpha: 0.42, stretch: 1.15, tint: '#cfdeea'
  });
  group.add(flakes.points, drift.points);

  function update(t, gust, camera) {
    flakes.mat.uniforms.uTime.value = t;
    flakes.mat.uniforms.uGust.value = gust;
    drift.mat.uniforms.uTime.value = t;
    drift.mat.uniforms.uGust.value = gust;
    group.position.set(camera.position.x, 0, camera.position.z);
  }

  return { group, update };
}
