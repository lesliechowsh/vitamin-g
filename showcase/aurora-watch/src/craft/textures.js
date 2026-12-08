import * as THREE from 'three';
import { RNG, tileableFbm2 } from '../core/rng.js';

function makeDataTexture(data, size, srgb = false) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.flipY = false;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function heightToNormalData(height, size, strength = 1.35) {
  const out = new Uint8Array(size * size * 4);
  const sample = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const inv = 1 / Math.hypot(dX, dY, nz);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round((-dX * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((-dY * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function buildPBRSet(size, pixelFn, bumpStrength = 1.35) {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const res = pixelFn(u, v);
      const idx = (y * size + x) * 4;
      albedo[idx] = Math.round(Math.max(10, Math.min(232, res.r * 255)));
      albedo[idx + 1] = Math.round(Math.max(10, Math.min(232, res.g * 255)));
      albedo[idx + 2] = Math.round(Math.max(10, Math.min(232, res.b * 255)));
      albedo[idx + 3] = 255;

      const rv = Math.round(Math.max(16, Math.min(246, res.rough * 255)));
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
      height[y * size + x] = res.h;
    }
  }

  return {
    map: makeDataTexture(albedo, size, true),
    roughnessMap: makeDataTexture(rough, size, false),
    normalMap: makeDataTexture(heightToNormalData(height, size, bumpStrength), size, false)
  };
}

export function createPBRTextureLibrary() {
  const S = 512;

  // 1. Wind-packed polar snow: blue-white crust with sastrugi ripples
  const snow = buildPBRSet(S, (u, v) => {
    const n1 = tileableFbm2(u, v, 3, 4, 101);
    const n2 = tileableFbm2(u, v, 10, 4, 509);
    const ripple = Math.sin((u * 5.0 + n1 * 1.6) * Math.PI * 2) * 0.5 + 0.5;
    const crust = Math.max(0, tileableFbm2(u, v, 7, 3, 881)) * 0.5;
    const base = 0.66 + n1 * 0.05 + n2 * 0.035 + ripple * 0.03;
    return {
      r: base * 0.94,
      g: base * 0.975,
      b: base * 1.03 + crust * 0.02,
      rough: 0.58 + n2 * 0.10 + ripple * 0.045,
      h: 0.5 + n1 * 0.18 + ripple * 0.22 + n2 * 0.1
    };
  }, 1.1);

  // 2. Weathered arctic larch cladding (vertical planks, dark seams)
  const timber = buildPBRSet(S, (u, v) => {
    const planks = 5;
    const pv = (u * planks) % 1;
    const plankIdx = Math.floor(u * planks);
    const seam = pv < 0.035 || pv > 0.965 ? 1 : 0;
    const shift = (plankIdx * 0.37) % 1;
    const grain = tileableFbm2((u + shift) * 1.0, v * 4.5, 6, 4, 419 + plankIdx * 17);
    const ring = Math.sin(v * 21 + grain * 2.4) * 0.5 + 0.5;
    const tone = 0.16 + ring * 0.055 + grain * 0.04 - seam * 0.1;
    return {
      r: tone * 1.22,
      g: tone * 0.86,
      b: tone * 0.6,
      rough: seam ? 0.93 : 0.7 - ring * 0.1,
      h: seam ? 0.12 : 0.5 + ring * 0.16 + grain * 0.12
    };
  }, 1.25);

  // 3. Forged dark structural steel (mast, dome ribs, weapon receiver)
  const steel = buildPBRSet(S, (u, v) => {
    const hammer = tileableFbm2(u, v, 9, 3, 773);
    const oxide = Math.max(0, tileableFbm2(u, v, 5, 3, 193) - 0.22);
    const base = 0.115 + hammer * 0.03;
    return {
      r: base + oxide * 0.12,
      g: base + oxide * 0.055,
      b: base * 1.14 + oxide * 0.01,
      rough: 0.44 + oxide * 0.3 - hammer * 0.07,
      h: 0.5 + hammer * 0.2
    };
  }, 1.15);

  // 4. Verdigris copper for the observatory dome and beacon cage
  const copper = buildPBRSet(S, (u, v) => {
    const pat = tileableFbm2(u, v, 5, 4, 941);
    const verdigris = Math.max(0, pat - 0.02) * 1.5;
    const streak = tileableFbm2(u * 1.0, v * 3.0, 7, 3, 331) * 0.07;
    const r = 0.4 * (1 - verdigris * 0.72) + verdigris * 0.14 + streak * 0.6;
    const g = 0.23 * (1 - verdigris * 0.3) + verdigris * 0.34 + streak * 0.7;
    const b = 0.15 * (1 - verdigris * 0.2) + verdigris * 0.3 + streak * 0.6;
    return {
      r, g, b,
      rough: 0.33 + verdigris * 0.42 + streak * 0.4,
      h: 0.5 + pat * 0.16 + streak * 0.4
    };
  }, 1.05);

  // 5. Fractured blue ice (pressure ridges, barricade)
  const ice = buildPBRSet(S, (u, v) => {
    const base = tileableFbm2(u, v, 4, 4, 617) * 0.5 + 0.5;
    const veinField = Math.abs(tileableFbm2(u, v, 6, 3, 977));
    const vein = 1 - Math.min(1, veinField * 5.5);
    const bubble = tileableFbm2(u, v, 14, 2, 233);
    const tone = 0.5 + base * 0.1 - vein * 0.16;
    return {
      r: tone * 0.78 + bubble * 0.03,
      g: tone * 0.93 + bubble * 0.04,
      b: tone * 1.05 + bubble * 0.05,
      rough: 0.24 + vein * 0.3 + base * 0.08,
      h: 0.5 + base * 0.22 - vein * 0.22 + bubble * 0.04
    };
  }, 1.5);

  return {
    snow,
    timber,
    steel,
    copper,
    ice,
    plaqueMap: makeStationPlaqueTexture(),
    crateStencilMap: makeCrateStencilTexture(),
    gaugeMap: makeGaugeTexture(),
    glowMap: makeGlowTexture(),
    stripeMap: makeHazardStripeTexture()
  };
}

/** 1024x256 weathered enamel station plaque. */
export function makeStationPlaqueTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#111b26';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#cfdae2';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  ctx.fillStyle = '#e8eef2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 62px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('HALVORSEN STATION', w * 0.5, 96);
  ctx.fillStyle = '#7fd8d2';
  ctx.font = '500 25px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('POLAR GEOPHYSICAL OBSERVATORY · 78°13′N 16°02′E', w * 0.5, 152);
  ctx.fillStyle = '#9aa8b2';
  ctx.font = '400 19px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('EST. 1974 · ARCTIC MONITORING PROGRAM', w * 0.5, 192);

  const rng = new RNG(0x504c4151);
  ctx.fillStyle = '#59656f';
  for (const [rx, ry] of [[38, 38], [w - 38, 38], [38, h - 38], [w - 38, h - 38]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(30, 24, 20, 0.5)';
  for (let i = 0; i < 38; i++) {
    const cx = rng.range(0, w);
    const cy = rng.next() > 0.5 ? rng.range(0, 18) : rng.range(h - 18, h);
    ctx.fillRect(cx, cy, rng.range(3, 15), rng.range(2, 8));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 512x512 cargo crate stencil. */
export function makeCrateStencilTexture() {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2c3129';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#b8c0b4';
  ctx.lineWidth = 8;
  ctx.strokeRect(26, 26, s - 52, s - 52);

  ctx.fillStyle = '#cfd6c8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 58px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('HALVORSEN', s * 0.5, 96);
  ctx.font = '500 34px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('FIELD SUPPLY', s * 0.5, 156);

  // Up-arrow crate marks
  ctx.strokeStyle = '#c79054';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, 330);
  ctx.lineTo(s * 0.5, 232);
  ctx.moveTo(s * 0.5, 232);
  ctx.lineTo(s * 0.36, 264);
  ctx.moveTo(s * 0.5, 232);
  ctx.lineTo(s * 0.64, 264);
  ctx.stroke();

  ctx.fillStyle = '#9aa393';
  ctx.font = '500 24px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('ARCTIC GRADE · KEEP DRY', s * 0.5, 392);
  ctx.font = '400 19px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('LOT 14-B · 2024', s * 0.5, 432);

  const rng = new RNG(0x43524154);
  ctx.strokeStyle = 'rgba(160, 170, 150, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x0 = rng.range(0, s);
    const y0 = rng.range(0, s);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + rng.range(-30, 30), y0 + rng.range(-30, 30));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 512x512 brass pressure-gauge dial seen through the station window. */
export function makeGaugeTexture() {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  const cx = s * 0.5;
  const cy = s * 0.5;

  ctx.fillStyle = '#0e1418';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#d8cfb4';
  ctx.beginPath();
  ctx.arc(cx, cy, 218, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a3a32';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, 204, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.75 + (i / 20) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? 150 : 168;
    ctx.strokeStyle = '#252520';
    ctx.lineWidth = i % 5 === 0 ? 5 : 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 192, cy + Math.sin(a) * 192);
    ctx.stroke();
  }

  ctx.strokeStyle = '#a23327';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(Math.PI * 1.72) * 142, cy + Math.sin(Math.PI * 1.72) * 142);
  ctx.stroke();
  ctx.fillStyle = '#1e1e1a';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2a2a24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 26px Georgia, serif';
  ctx.fillText('kPa', cx, cy + 92);
  ctx.font = '500 17px Arial, sans-serif';
  ctx.fillText('HALVORSEN 1974', cx, cy + 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Soft radial glow sprite (CanvasTexture used only on Sprites). */
export function makeGlowTexture() {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,244,214,0.75)');
  g.addColorStop(0.6, 'rgba(255,190,120,0.18)');
  g.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Diagonal hazard stripes for the barricade edge trim. */
export function makeHazardStripeTexture() {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#c9a24a';
  ctx.lineWidth = 30;
  for (let i = -s; i < s * 2; i += 78) {
    ctx.beginPath();
    ctx.moveTo(i, -20);
    ctx.lineTo(i + s + 40, s + 20);
    ctx.stroke();
  }
  const rng = new RNG(0x485a52);
  ctx.fillStyle = 'rgba(12, 14, 16, 0.42)';
  for (let i = 0; i < 70; i++) {
    ctx.fillRect(rng.range(0, s), rng.range(0, s), rng.range(2, 14), rng.range(2, 7));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}
