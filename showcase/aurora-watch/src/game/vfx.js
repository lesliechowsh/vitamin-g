import * as THREE from 'three';
import { RNG } from '../core/rng.js';
import { groundY } from '../core/layout.js';
import { roundedBox, paintPatina } from '../craft/geo.js';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Combat VFX: pooled tracers, a single GPU point-sprite spark/snow field,
 * billboard smoke, tumbling debris chunks, and a small explosion light pool.
 * Every emission draws from a seeded RNG so replays and screenshots are stable.
 */
export function createVFX(scene, libs, camera = null) {
  const rng = new RNG(0x56465831);
  const group = new THREE.Group();
  group.name = 'combat-vfx';
  scene.add(group);

  // ---------------------------------------------------------------- tracers
  const tracerPool = [];
  const tracerGeo = new THREE.CylinderGeometry(0.007, 0.007, 1, 8, 1, true);
  tracerGeo.translate(0, 0.5, 0);
  for (let i = 0; i < 22; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#a8f2ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(tracerGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    tracerPool.push({ mesh, life: 0, max: 0.075 });
  }
  let tracerCursor = 0;

  function tracer(from, to) {
    const t = tracerPool[tracerCursor++ % tracerPool.length];
    const len = from.distanceTo(to);
    if (len < 0.08) return;
    t.mesh.visible = true;
    t.mesh.position.copy(from);
    t.mesh.quaternion.setFromUnitVectors(UP, _v.copy(to).sub(from).normalize());
    t.mesh.scale.set(1, len, 1);
    t.mesh.material.opacity = 0.75;
    t.life = t.max;
  }

  // ------------------------------------------------- point-sprite particle field
  const P_COUNT = 780;
  const pPos = new Float32Array(P_COUNT * 3);
  const pCol = new Float32Array(P_COUNT * 3);
  const pSize = new Float32Array(P_COUNT);
  const pAlpha = new Float32Array(P_COUNT);
  const pVel = new Float32Array(P_COUNT * 3);
  const pLife = new Float32Array(P_COUNT);
  const pMax = new Float32Array(P_COUNT);
  const pGrav = new Float32Array(P_COUNT);
  const pDrag = new Float32Array(P_COUNT);
  let pCursor = 0;

  const pGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage);
  const alphaAttr = new THREE.BufferAttribute(pAlpha, 1).setUsage(THREE.DynamicDrawUsage);
  pGeo.setAttribute('position', posAttr);
  pGeo.setAttribute('aColor', colAttr);
  pGeo.setAttribute('aSize', sizeAttr);
  pGeo.setAttribute('aAlpha', alphaAttr);
  pGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 120);

  const pMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 380 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uScale;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = max(-mv.z, 0.15);
        gl_PointSize = clamp(aSize * (uScale / dist), 1.0, 72.0);
        vColor = aColor;
        vAlpha = aAlpha * smoothstep(140.0, 40.0, dist);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        float core = smoothstep(0.5, 0.04, d);
        float glow = smoothstep(0.5, 0.18, d);
        if (vAlpha * glow < 0.004) discard;
        gl_FragColor = vec4(vColor * (core * 1.35 + glow * 0.5), vAlpha * glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  group.add(points);

  const _c = new THREE.Color();
  function emit(x, y, z, opts) {
    const i = pCursor++ % P_COUNT;
    const i3 = i * 3;
    pPos[i3] = x;
    pPos[i3 + 1] = y;
    pPos[i3 + 2] = z;
    pVel[i3] = opts.vx;
    pVel[i3 + 1] = opts.vy;
    pVel[i3 + 2] = opts.vz;
    _c.set(opts.color);
    pCol[i3] = _c.r * (opts.intensity ?? 1);
    pCol[i3 + 1] = _c.g * (opts.intensity ?? 1);
    pCol[i3 + 2] = _c.b * (opts.intensity ?? 1);
    pSize[i] = opts.size;
    pAlpha[i] = 1;
    pMax[i] = opts.life;
    pLife[i] = opts.life;
    pGrav[i] = opts.gravity ?? 0;
    pDrag[i] = opts.drag ?? 0;
  }

  function hitSparks(point, crit = false) {
    const n = crit ? 16 : 9;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const up = rng.range(-0.35, 1);
      const sp = rng.range(2.2, 8.5) * (crit ? 1.3 : 1);
      emit(point.x, point.y, point.z, {
        vx: Math.cos(a) * sp,
        vy: up * sp * 0.7 + 1.2,
        vz: Math.sin(a) * sp,
        color: crit ? '#ffd9a0' : '#9ff4ff',
        intensity: crit ? 2.4 : 1.9,
        size: rng.range(0.022, 0.05),
        life: rng.range(0.18, 0.42),
        gravity: 8,
        drag: 2.5
      });
    }
    for (let i = 0; i < (crit ? 6 : 3); i++) {
      emit(point.x, point.y, point.z, {
        vx: rng.range(-0.6, 0.6),
        vy: rng.range(0.2, 1.2),
        vz: rng.range(-0.6, 0.6),
        color: crit ? '#ff9a55' : '#d8fbff',
        intensity: 0.9,
        size: rng.range(0.05, 0.11),
        life: rng.range(0.25, 0.5),
        gravity: -0.4,
        drag: 1.8
      });
    }
  }

  function snowImpact(point, scale = 1) {
    for (let i = 0; i < 13; i++) {
      const a = rng.range(0, Math.PI * 2);
      const sp = rng.range(0.8, 3.1) * scale;
      emit(point.x, point.y + 0.02, point.z, {
        vx: Math.cos(a) * sp,
        vy: rng.range(0.6, 2.6) * scale,
        vz: Math.sin(a) * sp,
        color: '#e8f3ff',
        intensity: 0.8,
        size: rng.range(0.03, 0.09),
        life: rng.range(0.4, 0.95),
        gravity: 3.2,
        drag: 3
      });
    }
  }

  function playerHit(point) {
    for (let i = 0; i < 12; i++) {
      const a = rng.range(0, Math.PI * 2);
      const sp = rng.range(1.5, 5.5);
      emit(point.x, point.y, point.z, {
        vx: Math.cos(a) * sp,
        vy: rng.range(-2, 2),
        vz: Math.sin(a) * sp,
        color: '#ff7a4a',
        intensity: 2.2,
        size: rng.range(0.03, 0.075),
        life: rng.range(0.2, 0.5),
        gravity: 6,
        drag: 2
      });
    }
  }

  // ------------------------------------------------------------- smoke sprites
  const smokePool = [];
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.SpriteMaterial({
      map: libs.glowMap,
      color: '#1c2229',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    group.add(s);
    smokePool.push({ sprite: s, life: 0, max: 2.4, rise: 0, drift: new THREE.Vector3() });
  }
  let smokeCursor = 0;

  function smokePuff(pos, size, scale = 1) {
    const s = smokePool[smokeCursor++ % smokePool.length];
    s.sprite.visible = true;
    s.sprite.position.copy(pos);
    s.max = rng.range(1.5, 2.6);
    s.life = s.max;
    s.baseScale = size;
    s.drift.set(rng.range(-0.5, 0.5) * scale, rng.range(0.35, 0.8), rng.range(-0.5, 0.5) * scale);
    s.sprite.scale.setScalar(size);
    s.sprite.material.opacity = 0.4;
  }

  // ---------------------------------------------------------------- debris pool
  const debrisMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#55606c',
    roughness: 1,
    metalness: 0.7,
    vertexColors: true
  });
  const debrisGeos = [];
  for (let i = 0; i < 5; i++) {
    const g = roundedBox(0.14 + i * 0.03, 0.09 + (i % 2) * 0.05, 0.11 + (i % 3) * 0.025, 0.02, 2);
    paintPatina(g, { wear: 0.5, cavity: 0.35 });
    debrisGeos.push(g);
  }
  const debrisPool = [];
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(debrisGeos[i % debrisGeos.length], debrisMat);
    mesh.visible = false;
    group.add(mesh);
    debrisPool.push({
      mesh,
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      life: 0,
      max: 3
    });
  }
  let debrisCursor = 0;

  // ------------------------------------------------------------- flash lights
  const flashLights = [];
  {
    const light = new THREE.PointLight('#ffb27a', 0, 26, 2);
    group.add(light);
    flashLights.push({ light, intensity: 0 });
  }
  let lightCursor = 0;

  // ------------------------------------------------------------- flash sprite
  const flashPool = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.SpriteMaterial({
      map: libs.glowMap,
      color: '#ffd2a0',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    group.add(s);
    flashPool.push({ sprite: s, life: 0, max: 0.42, size: 5.2 });
  }
  let flashCursor = 0;

  // ---------------------------------------------------------- blast shockwave
  const waveGeo = new THREE.RingGeometry(0.42, 0.5, 48, 1);
  const wavePool = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffcf9e',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(waveGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    wavePool.push({ mesh, life: 0, max: 0.42, size: 1 });
  }
  let waveCursor = 0;

  function droneExplosion(pos, scale = 1) {
    // A camera-facing shockwave ring reads the blast even before the bloom
    // catches up, especially against the bright snowfield.
    const w = wavePool[waveCursor++ % wavePool.length];
    w.mesh.visible = true;
    w.mesh.position.copy(pos);
    if (camera) w.mesh.quaternion.copy(camera.quaternion);
    w.mesh.scale.set(0.6 * scale, 0.6 * scale * 0.82, 1);
    w.life = w.max;
    w.size = 3.8 * scale;
    w.mesh.material.opacity = 0.62;
    const p = pos.clone();
    // flash
    const f = flashPool[flashCursor++ % flashPool.length];
    f.sprite.visible = true;
    f.sprite.position.copy(p);
    f.size = 5.2 * scale;
    f.sprite.scale.setScalar(f.size * 0.5);
    f.life = f.max;
    f.sprite.material.opacity = 1;
    // light
    const L = flashLights[lightCursor++ % flashLights.length];
    L.light.position.copy(p);
    L.intensity = 420 * scale;
    // sparks
    for (let i = 0; i < 64; i++) {
      const a = rng.range(0, Math.PI * 2);
      const el = rng.range(-0.5, 1);
      const sp = rng.range(3.5, 17) * scale;
      emit(p.x, p.y, p.z, {
        vx: Math.cos(a) * sp * Math.cos(el * 0.6),
        vy: Math.sin(el) * sp * 0.9 + 1.5,
        vz: Math.sin(a) * sp * Math.cos(el * 0.6),
        color: rng.next() > 0.72 ? '#9ff4ff' : rng.next() > 0.4 ? '#ffb066' : '#ffe3b8',
        intensity: 2.8,
        size: rng.range(0.035, 0.13),
        life: rng.range(0.3, 1.1),
        gravity: 7,
        drag: 1.4
      });
    }
    for (let i = 0; i < 8; i++) {
      smokePuff(
        _v.set(p.x + rng.range(-0.5, 0.5), p.y + rng.range(-0.3, 0.5), p.z + rng.range(-0.5, 0.5)),
        rng.range(0.7, 1.5) * scale,
        scale
      );
    }
    // debris
    for (let i = 0; i < 7; i++) {
      const d = debrisPool[debrisCursor++ % debrisPool.length];
      d.mesh.visible = true;
      d.mesh.position.set(p.x + rng.range(-0.3, 0.3), p.y + rng.range(-0.2, 0.4), p.z + rng.range(-0.3, 0.3));
      d.mesh.rotation.set(rng.range(0, Math.PI), rng.range(0, Math.PI), rng.range(0, Math.PI));
      d.mesh.scale.setScalar(rng.range(0.7, 1.35));
      d.vel.set(rng.range(-6, 6), rng.range(2.5, 9), rng.range(-6, 6));
      d.spin.set(rng.range(-9, 9), rng.range(-9, 9), rng.range(-9, 9));
      d.max = rng.range(2.4, 3.6);
      d.life = d.max;
    }
  }

  function update(dt) {
    // tracers
    for (const t of tracerPool) {
      if (t.life > 0) {
        t.life -= dt;
        t.mesh.material.opacity = Math.max(0, t.life / t.max) * 0.7;
        if (t.life <= 0) t.mesh.visible = false;
      }
    }

    // particles
    for (let i = 0; i < P_COUNT; i++) {
      if (pLife[i] <= 0) {
        if (pAlpha[i] !== 0) pAlpha[i] = 0;
        continue;
      }
      pLife[i] -= dt;
      const i3 = i * 3;
      const drag = Math.max(0, 1 - pDrag[i] * dt);
      pVel[i3] *= drag;
      pVel[i3 + 1] = pVel[i3 + 1] * drag - pGrav[i] * dt;
      pVel[i3 + 2] *= drag;
      pPos[i3] += pVel[i3] * dt;
      pPos[i3 + 1] += pVel[i3 + 1] * dt;
      pPos[i3 + 2] += pVel[i3 + 2] * dt;
      const u = Math.max(0, pLife[i] / pMax[i]);
      pAlpha[i] = u * u;
      pSize[i] *= 1 + dt * 0.35;
      if (pLife[i] <= 0) pAlpha[i] = 0;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;

    // smoke
    for (const s of smokePool) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const u = Math.max(0, s.life / s.max);
      const age = 1 - u;
      s.sprite.position.addScaledVector(s.drift, dt);
      s.sprite.scale.setScalar(s.baseScale * (0.8 + age * 2.1));
      s.sprite.material.opacity = u * u * 0.34;
      if (s.life <= 0) s.sprite.visible = false;
    }

    // debris
    for (const d of debrisPool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.vel.y -= 16 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      d.mesh.rotation.z += d.spin.z * dt;
      const g = groundY(d.mesh.position.x, d.mesh.position.z);
      if (d.mesh.position.y < g + 0.08) {
        d.mesh.position.y = g + 0.08;
        d.vel.y = Math.abs(d.vel.y) * 0.28;
        d.vel.x *= 0.7;
        d.vel.z *= 0.7;
        d.spin.multiplyScalar(0.6);
        if (Math.abs(d.vel.y) < 0.6) d.vel.y = 0;
      }
      if (d.life <= 0) {
        d.mesh.visible = false;
      }
    }

    // flash sprites
    for (const f of flashPool) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const u = Math.max(0, f.life / f.max);
      f.sprite.material.opacity = u * 0.95;
      f.sprite.scale.setScalar(f.size * (0.55 + (1 - u) * 1.4));
      if (f.life <= 0) f.sprite.visible = false;
    }

    // shockwave rings
    for (const w of wavePool) {
      if (w.life <= 0) continue;
      w.life -= dt;
      const u = Math.max(0, w.life / w.max);
      const age = 1 - u;
      const expand = 1 - Math.pow(1 - age, 3);
      const r = 0.6 + expand * w.size;
      w.mesh.scale.set(r, r * 0.82, 1);
      w.mesh.material.opacity = Math.pow(u, 1.4) * 0.62;
      if (w.life <= 0) w.mesh.visible = false;
    }

    // lights
    for (const L of flashLights) {
      if (L.intensity <= 0) continue;
      L.intensity *= Math.max(0, 1 - dt * 9);
      L.light.intensity = L.intensity;
      if (L.intensity < 0.5) {
        L.intensity = 0;
        L.light.intensity = 0;
      }
    }
  }

  function clear() {
    for (const t of tracerPool) {
      t.life = 0;
      t.mesh.visible = false;
    }
    for (let i = 0; i < P_COUNT; i++) {
      pLife[i] = 0;
      pAlpha[i] = 0;
    }
    for (const s of smokePool) {
      s.life = 0;
      s.sprite.visible = false;
    }
    for (const d of debrisPool) {
      d.life = 0;
      d.mesh.visible = false;
    }
    for (const f of flashPool) {
      f.life = 0;
      f.sprite.visible = false;
    }
    for (const w of wavePool) {
      w.life = 0;
      w.mesh.visible = false;
    }
    for (const L of flashLights) {
      L.intensity = 0;
      L.light.intensity = 0;
    }
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  return {
    group,
    tracer,
    hitSparks,
    snowImpact,
    playerHit,
    droneExplosion,
    update,
    clear,
    getStats: () => ({ activeParticles: pLife.reduce((n, l) => n + (l > 0 ? 1 : 0), 0) })
  };
}
