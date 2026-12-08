import * as THREE from 'three';
import { hash2, tileableFbm2, RNG } from '../core/rng.js';

function makeDataTexture(data, size, srgb = false) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared 256x256 RGBA8 tiling noise atlas:
 * R = fbmA, G = fbmB, B = Worley F1, A = white hash
 */
export function makeNoiseAtlas() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const cells = 8;
  const pts = [];
  const rng = new RNG(0x71a2b3c4);
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      pts.push([x + rng.next(), y + rng.next()]);
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fbmA = tileableFbm2(u, v, 4, 4, 101) * 0.5 + 0.5;
      const fbmB = tileableFbm2(u, v, 8, 4, 307) * 0.5 + 0.5;

      // Tileable Worley F1
      const gx = u * cells;
      const gy = v * cells;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      let minD = 99;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((ix + ox) % cells + cells) % cells;
          const cy = ((iy + oy) % cells + cells) % cells;
          const p = pts[cy * cells + cx];
          const px = p[0] + (ix + ox - cx);
          const py = p[1] + (iy + oy - cy);
          const d = Math.hypot(gx - px, gy - py);
          if (d < minD) minD = d;
        }
      }
      const worley = Math.min(1, minD / 1.15);
      const white = hash2(x, y, 919);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(Math.max(0, Math.min(1, fbmA)) * 255);
      data[idx + 1] = Math.round(Math.max(0, Math.min(1, fbmB)) * 255);
      data[idx + 2] = Math.round(worley * 255);
      data[idx + 3] = Math.round(white * 255);
    }
  }
  return makeDataTexture(data, size, false);
}

/**
 * 3x3 Sobel normal map synthesis from a scalar heightfield [0..1] (512x512).
 * Restrained bump scale (1.1..2.0) prevents moire shimmer.
 */
function heightToNormalData(height, size, strength = 1.45) {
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

function buildPBRSet(size, pixelFn, bumpStrength = 1.45, repeat = [1, 1]) {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const res = pixelFn(u, v);
      const idx = (y * size + x) * 4;
      albedo[idx] = Math.round(Math.max(12, Math.min(225, res.r * 255)));
      albedo[idx + 1] = Math.round(Math.max(12, Math.min(225, res.g * 255)));
      albedo[idx + 2] = Math.round(Math.max(12, Math.min(225, res.b * 255)));
      albedo[idx + 3] = 255;

      const rv = Math.round(Math.max(18, Math.min(248, res.rough * 255)));
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
      height[y * size + x] = res.h;
    }
  }

  const map = makeDataTexture(albedo, size, true);
  const roughnessMap = makeDataTexture(rough, size, false);
  const normalMap = makeDataTexture(heightToNormalData(height, size, bumpStrength), size, false);
  for (const t of [map, roughnessMap, normalMap]) {
    t.repeat.set(repeat[0], repeat[1]);
  }
  return { map, roughnessMap, normalMap };
}

export function createPBRTextureLibrary() {
  const S = 512;

  // 1. Subalpine Granite + Lichen speckles (pure multi-scale FBM, zero contour bands)
  const granite = buildPBRSet(S, (u, v) => {
    const n1 = tileableFbm2(u, v, 3, 4, 211);
    const n2 = tileableFbm2(u, v, 9, 4, 509);
    const n3 = tileableFbm2(u, v, 21, 3, 719);
    const lichen = Math.max(0, tileableFbm2(u, v, 4, 3, 881) - 0.24) * 0.95;
    const base = 0.25 + n1 * 0.08 + n2 * 0.045 + n3 * 0.025;
    const r = base * 0.94 + lichen * 0.12;
    const g = base * 0.96 + lichen * 0.15;
    const b = base * 1.04 + lichen * 0.04;
    return {
      r, g, b,
      rough: 0.89 - n2 * 0.04 + lichen * 0.06,
      h: 0.5 + n1 * 0.26 + n2 * 0.14 + n3 * 0.08
    };
  }, 1.25, [3, 3]);

  // 2. Weathered Larch Timber (warm amber-brown planks + dark grain & joints)
  const larchWood = buildPBRSet(S, (u, v) => {
    const planks = 4;
    const pv = (v * planks) % 1;
    const plankIdx = Math.floor(v * planks);
    const seam = pv < 0.032 || pv > 0.968 ? 1 : 0;
    const shift = (plankIdx * 0.37) % 1;
    const grain = tileableFbm2((u + shift) * 1.0, v * 5.5, 6, 4, 419 + plankIdx * 17);
    const ring = Math.sin((v * 24 + grain * 2.2) * Math.PI * 2) * 0.5 + 0.5;
    const tone = 0.23 + ring * 0.08 + grain * 0.05 - seam * 0.14;
    return {
      r: tone * 1.18,
      g: tone * 0.82,
      b: tone * 0.58,
      rough: seam ? 0.92 : 0.72 - ring * 0.12,
      h: seam ? 0.12 : 0.5 + ring * 0.18 + grain * 0.12
    };
  }, 1.35, [2, 2]);

  // 3. Split Alpine Slate & Roof Shingles
  const slate = buildPBRSet(S, (u, v) => {
    const rows = 8;
    const cols = 4;
    const rv = (v * rows) % 1;
    const rowIdx = Math.floor(v * rows);
    const cu = ((u + (rowIdx % 2) * 0.5 / cols) * cols) % 1;
    const gap = rv < 0.04 || cu < 0.025 ? 1 : 0;
    const n = tileableFbm2(u, v, 8, 3, 613);
    const vShade = 0.16 + n * 0.05 + (rowIdx % 3) * 0.015 - gap * 0.09;
    return {
      r: vShade * 0.92,
      g: vShade * 0.98,
      b: vShade * 1.15,
      rough: gap ? 0.9 : 0.64 - n * 0.12,
      h: gap ? 0.15 : 0.45 + (1 - rv) * 0.35 + n * 0.12
    };
  }, 1.45, [2, 2]);

  // 4. Aged Verdigris & Burnished Copper (for Aeolian harp frames)
  const copper = buildPBRSet(S, (u, v) => {
    const pat = tileableFbm2(u, v, 5, 4, 941);
    const verdigris = Math.max(0, pat - 0.06) * 1.45;
    const streak = tileableFbm2(u * 1.0, v * 3.0, 7, 3, 331) * 0.08;
    const r = 0.54 * (1 - verdigris * 0.65) + verdigris * 0.16 + streak;
    const g = 0.28 * (1 - verdigris * 0.35) + verdigris * 0.42 + streak;
    const b = 0.18 * (1 - verdigris * 0.25) + verdigris * 0.36;
    return {
      r, g, b,
      rough: 0.34 + verdigris * 0.42,
      h: 0.5 + pat * 0.18 + streak * 0.5
    };
  }, 1.15, [1, 1]);

  // 5. Forged Wrought Iron (bullwheel, tie-rods, docking jaws)
  const iron = buildPBRSet(S, (u, v) => {
    const hammer = tileableFbm2(u, v, 9, 3, 773);
    const oxide = Math.max(0, tileableFbm2(u, v, 5, 3, 193) - 0.18);
    const base = 0.15 + hammer * 0.04;
    return {
      r: base + oxide * 0.16,
      g: base + oxide * 0.08,
      b: base * 1.12 + oxide * 0.02,
      rough: 0.46 + oxide * 0.32 - hammer * 0.08,
      h: 0.5 + hammer * 0.22
    };
  }, 1.25, [2, 2]);

  // 6. Dry-Stone Ashlar Masonry (retaining buttresses & station chimney wall)
  const masonry = buildPBRSet(S, (u, v) => {
    const rows = 6;
    const rowIdx = Math.floor(v * rows);
    const rv = (v * rows) % 1;
    const cols = 3;
    const cu = ((u + (rowIdx % 2) * 0.5 / cols) * cols) % 1;
    const mortar = rv < 0.065 || cu < 0.04 ? 1 : 0;
    const n = tileableFbm2(u, v, 7, 4, 809);
    const blockTint = ((Math.floor(u * cols) * 13 + rowIdx * 7) % 5) * 0.018;
    const val = mortar ? 0.12 : 0.24 + blockTint + n * 0.06;
    return {
      r: val * 0.96,
      g: val * 0.95,
      b: val * 1.02,
      rough: mortar ? 0.94 : 0.84 - n * 0.08,
      h: mortar ? 0.1 : 0.58 + n * 0.24
    };
  }, 1.65, [2, 2]);

  return {
    noiseAtlas: makeNoiseAtlas(),
    granite,
    larchWood,
    slate,
    copper,
    iron,
    masonry,
    pineAtlas: makePineAtlas(),
    plaqueMap: makeStationPlaqueTexture(),
    dialMap: makeGaugeDialTexture()
  };
}

/**
 * 512x512 alpha-cutout krummholz pine needle spray atlas (Canvas2D).
 */
export function makePineAtlas() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const rng = new RNG(0x50494e45);

  // Central woody shoot & lateral twiglets
  ctx.strokeStyle = '#3d2d22';
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.95);
  ctx.quadraticCurveTo(size * 0.48, size * 0.52, size * 0.5, size * 0.14);
  ctx.stroke();

  const twigs = [
    [0.5, 0.72, 0.2, 0.52],
    [0.5, 0.70, 0.8, 0.50],
    [0.49, 0.48, 0.18, 0.28],
    [0.5, 0.46, 0.82, 0.26],
    [0.5, 0.28, 0.30, 0.10],
    [0.5, 0.28, 0.70, 0.10]
  ];
  ctx.lineWidth = 5;
  for (const [x0, y0, x1, y1] of twigs) {
    ctx.beginPath();
    ctx.moveTo(x0 * size, y0 * size);
    ctx.lineTo(x1 * size, y1 * size);
    ctx.stroke();
  }

  // Dense clusters of pine needles radiating from twigs + upper frost highlights
  const drawNeedleFan = (cx, cy, baseAng, count, len) => {
    for (let i = 0; i < count; i++) {
      const a = baseAng + rng.range(-0.92, 0.92);
      const l = len * rng.range(0.68, 1.15);
      const ex = cx + Math.cos(a) * l;
      const ey = cy + Math.sin(a) * l;
      const g = Math.floor(rng.range(48, 86));
      const r = Math.floor(g * 0.56);
      const b = Math.floor(g * 0.62);
      const frostTip = rng.next() > 0.72;
      ctx.strokeStyle = frostTip ? `rgb(${r + 58},${g + 64},${b + 78})` : `rgb(${r},${g},${b})`;
      ctx.lineWidth = rng.range(2.2, 3.6);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  };

  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const cy = size * (0.86 - t * 0.72);
    const cx = size * (0.5 + Math.sin(t * 4) * 0.02);
    drawNeedleFan(cx, cy, -Math.PI * 0.5, 22, 68 * (1.05 - t * 0.35));
  }
  for (const [x0, y0, x1, y1] of twigs) {
    for (let s = 0.35; s <= 1.0; s += 0.32) {
      const cx = (x0 + (x1 - x0) * s) * size;
      const cy = (y0 + (y1 - y0) * s) * size;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      drawNeedleFan(cx, cy, ang, 20, 56);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 1024x256 weathered enamel station board with crisp Canvas2D typography.
 */
export function makeStationPlaqueTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep slate-navy alpine enamel
  ctx.fillStyle = '#151d2e';
  ctx.fillRect(0, 0, w, h);

  // Cream border rule
  ctx.strokeStyle = '#dfd3be';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Typography
  ctx.fillStyle = '#efe5d4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 64px Georgia, "Times New Roman", serif';
  ctx.fillText('KRONGRAT BAHN', w * 0.5, 104);

  ctx.fillStyle = '#dca16d';
  ctx.font = '500 26px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('BERGSTATION · 2,480 M · SEILBAHN', w * 0.5, 166);

  // Subtle corner rivets & weathered edge chips
  const rng = new RNG(0x504c4151);
  ctx.fillStyle = '#5f6775';
  for (const [rx, ry] of [[42, 42], [w - 42, 42], [42, h - 42], [w - 42, h - 42]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(42, 34, 28, 0.55)';
  for (let i = 0; i < 45; i++) {
    const cx = rng.range(0, w);
    const cy = rng.next() > 0.5 ? rng.range(0, 22) : rng.range(h - 22, h);
    ctx.fillRect(cx, cy, rng.range(4, 18), rng.range(3, 9));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 512x512 Aeolian resonance gauge dial texture.
 */
export function makeGaugeDialTexture() {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  const cx = s * 0.5;
  const cy = s * 0.5;

  ctx.fillStyle = '#eae0cf';
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2c2520';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 226, 0, Math.PI * 2);
  ctx.stroke();

  // Resonance lock arc zone (top right sector)
  ctx.strokeStyle = '#b95c2d';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, 186, -Math.PI * 0.35, -Math.PI * 0.12);
  ctx.stroke();

  // Tick marks
  for (let i = 0; i <= 24; i++) {
    const a = (-Math.PI * 1.25) + (i / 24) * (Math.PI * 1.5);
    const inner = i % 4 === 0 ? 156 : 174;
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = i % 4 === 0 ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 204, cy + Math.sin(a) * 204);
    ctx.stroke();
  }

  ctx.fillStyle = '#2c2520';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('AEOLIAN', cx, cy + 88);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('Hz LOCK', cx, cy + 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
