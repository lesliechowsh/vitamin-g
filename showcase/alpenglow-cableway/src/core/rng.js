/**
 * Seeded Mulberry32 PRNG + pre-integrated wind phase tables for deterministic
 * cinema seeking (f(t)) and live gameplay. Zero Math.random() anywhere.
 */
export class RNG {
  constructor(seed = 0x414c5045) {
    this.state = seed >>> 0;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  int(min, maxInclusive) {
    return Math.floor(this.range(min, maxInclusive + 0.999999));
  }

  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  fork(label) {
    let h = this.state ^ 0x9e3779b9;
    for (let i = 0; i < label.length; i++) {
      h = Math.imul(h ^ label.charCodeAt(i), 0x85ebca6b);
      h ^= h >>> 13;
    }
    return new RNG(h >>> 0);
  }
}

export function hash2(ix, iz, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function smoothValueNoise2(x, z, seed = 1337) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz;
}

export function fbm2(x, z, octaves = 4, seed = 1337) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (smoothValueNoise2(x * freq, z * freq, seed + i * 97) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export function tileableFbm2(u, v, baseFreq = 4, octaves = 4, seed = 1337) {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const p = Math.max(1, Math.round(freq));
    const x = u * p;
    const y = v * p;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const wrap = (k) => ((k % p) + p) % p;
    const x0 = wrap(ix);
    const x1 = wrap(ix + 1);
    const y0 = wrap(iy);
    const y1 = wrap(iy + 1);
    const s = seed + o * 131;
    const a = hash2(x0, y0, s);
    const b = hash2(x1, y0, s);
    const c = hash2(x0, y1, s);
    const d = hash2(x1, y1, s);
    const n = (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    sum += amp * (n * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

// Pre-integrated gust & wind phase lookup table (0..120s @ 60Hz)
// Guarantees stateless random-access windPhase(t) for cinema seeking & Halton shutter jitter.
const TABLE_FPS = 60;
const TABLE_SECS = 120;
const TABLE_LEN = TABLE_FPS * TABLE_SECS + 2;
const _gustTable = new Float32Array(TABLE_LEN);
const _phaseTable = new Float32Array(TABLE_LEN);

{
  let phase = 0;
  const dt = 1 / TABLE_FPS;
  for (let i = 0; i < TABLE_LEN; i++) {
    const t = i * dt;
    const g1 = 0.5 + 0.5 * Math.sin(t * 0.43 - 0.8);
    const g2 = 0.5 + 0.5 * Math.sin(t * 1.13 + 1.4);
    const g3 = 0.5 + 0.5 * Math.sin(t * 0.19 + 0.2);
    const gust = 0.24 + 0.44 * Math.pow(g1, 1.8) * (0.65 + 0.35 * g3) + 0.22 * Math.pow(g2, 2.4);
    _gustTable[i] = Math.min(1.0, Math.max(0.15, gust));
    const speed = 1.35 + 2.45 * _gustTable[i];
    _phaseTable[i] = phase;
    phase += speed * dt;
  }
}

function sampleTable(arr, t) {
  const wt = ((t % TABLE_SECS) + TABLE_SECS) % TABLE_SECS;
  const idxF = wt * TABLE_FPS;
  const i0 = Math.floor(idxF);
  const f = idxF - i0;
  return arr[i0] * (1 - f) + arr[i0 + 1] * f;
}

export function gustEnvelope(t) {
  return sampleTable(_gustTable, t);
}

export function windPhase(t) {
  const wraps = Math.floor(t / TABLE_SECS);
  const rem = t - wraps * TABLE_SECS;
  return wraps * _phaseTable[TABLE_FPS * TABLE_SECS] + sampleTable(_phaseTable, rem);
}
