import { fbm2 } from './rng.js';

export const WORLD = {
  FILM_DURATION: 32.0,
  FPS: 30,
  EYE_HEIGHT: 1.66,
  DECK_Y: 0.0,
  DECK_Z_MIN: -4.2,
  DECK_Z_MAX: 2.6,
  DECK_HALF_W: 4.6,
  DOCK_GAP_HALF_W: 1.65,
  CABIN_HALF_W: 4.2,
  CABIN_Z_MIN: -10.6,
  CABIN_Z_MAX: -4.2,
  WALL_THICK: 0.36,
  DOOR_HALF_W: 0.85,
  DOOR_HEIGHT: 2.25,
  ROOF_EAVE_Y: 3.15,
  ROOF_PEAK_Y: 5.05,
  BULLWHEEL_POS: [0, 4.85, -2.05],
  BULLWHEEL_R: 1.45,
  SHEAVE_Z: 1.85,
  SHEAVE_Y: 4.35,
  SHEAVE_HALF_X: 0.62,
  GONDOLA_DOCK_Z: 3.65,
  GONDOLA_FAR_Z: 74.0,
  GONDOLA_FAR_Y: -22.5,
  CABLE_SAG: 3.35,
  BRAKE_POS: [2.15, 0.0, 1.75]
};

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mix(a, b, t) {
  return a + (b - a) * t;
}

export function damp(cur, target, lambda, dt) {
  return mix(cur, target, 1 - Math.exp(-lambda * dt));
}

/**
 * Monotone Fritsch-Carlson cubic interpolation for non-overshooting cinema camera splines.
 */
export function evalFritschCarlson(keys, t) {
  const n = keys.length;
  if (t <= keys[0].t) return keys[0].v;
  if (t >= keys[n - 1].t) return keys[n - 1].v;

  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i++;

  const h = [];
  const d = [];
  for (let k = 0; k < n - 1; k++) {
    const hk = Math.max(1e-5, keys[k + 1].t - keys[k].t);
    h.push(hk);
    d.push((keys[k + 1].v - keys[k].v) / hk);
  }
  const m = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) {
      m[k] = 0;
    } else {
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
    }
  }

  const hk = h[i];
  const s = (t - keys[i].t) / hk;
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  return h00 * keys[i].v + h10 * hk * m[i] + h01 * keys[i + 1].v + h11 * hk * m[i + 1];
}

export function evalVec3Spline(keys, t) {
  return [
    evalFritschCarlson(keys.map((k) => ({ t: k.t, v: k.p[0] })), t),
    evalFritschCarlson(keys.map((k) => ({ t: k.t, v: k.p[1] })), t),
    evalFritschCarlson(keys.map((k) => ({ t: k.t, v: k.p[2] })), t)
  ];
}

/** Ridge centerline X offset along Z approach (-28..-4) */
export function ridgePathX(z) {
  if (z >= -10.5) return 0.0;
  const d = (-10.5 - z) * 0.08;
  return -0.85 * Math.sin(d * 1.45);
}

/**
 * Shared ground heightfield ridgeY(x, z) (Y-up meters).
 * Station pad around (x in [-5,5], z in [-11.5,-3.6]) sits near y = -0.04 so stone floor/deck at y = 0.0 sits flush.
 * Ridge path rises gently behind station; steep granite cliffs drop into glacial gorge for z > -2.5 and |x| > 6.
 */
export function ridgeY(x, z) {
  // Base slope into the gorge toward +Z
  const gorgeDrop = smoothstep(-3.4, 24.0, z) * 28.0 + smoothstep(24.0, 62.0, z) * 10.0;

  // Lateral ridge profile narrowing toward the cliff edge
  const cx = ridgePathX(Math.min(z, -4.0));
  const dx = Math.abs(x - cx);
  const ridgeHalf = z < -10.5 ? 5.6 : mix(5.8, 4.4, smoothstep(-10.5, -3.5, z));
  const sideDrop = smoothstep(ridgeHalf, ridgeHalf + 15.0, dx) * 19.5;

  // Gentle rise up the back ridge path (z < -11)
  const backRise = smoothstep(-11.0, -30.0, z) * 1.45;

  // Multi-scale granite crag sculpting, suppressed along walkable path & station pad
  const padMask =
    (1.0 - smoothstep(4.2, 7.2, Math.abs(x))) *
    (1.0 - smoothstep(-11.2, -13.5, -z)) *
    (1.0 - smoothstep(-3.2, -1.5, z));
  const walkRibbon = (1.0 - smoothstep(1.9, 4.2, dx)) * smoothstep(-2.8, -11.5, z);
  const flatFactor = clamp(Math.max(padMask, walkRibbon * 0.88), 0, 1);

  const cragNoise =
    fbm2(x * 0.085 + 3.1, z * 0.085 - 1.7, 4, 4101) * 3.4 +
    Math.abs(fbm2(x * 0.21 - 2.3, z * 0.21 + 4.9, 3, 7309)) * 1.6;

  // Flanking crag peaks left/right of the gorge mouth for dramatic parallax
  const leftPeak =
    Math.exp(-((x + 19.5) ** 2 / 78 + (z - 8.5) ** 2 / 110)) * 12.5;
  const rightPeak =
    Math.exp(-((x - 21.0) ** 2 / 86 + (z - 12.0) ** 2 / 120)) * 14.0;
  const backPeak =
    Math.exp(-((x + 12.0) ** 2 / 130 + (z + 32.0) ** 2 / 90)) * 9.5;

  let y = -0.05 + backRise - gorgeDrop - sideDrop + (1.0 - flatFactor) * cragNoise + leftPeak + rightPeak + backPeak;

  // Keep station terrace strictly below deck/floor so terrain never pokes through floorboards
  if (Math.abs(x) < 5.0 && z > -11.2 && z < -3.4) {
    y = Math.min(y, -0.07);
  }
  if (Math.abs(x) < 5.4 && z >= -3.4 && z <= 4.0) {
    y = Math.min(y, -1.2 - smoothstep(-3.4, 3.0, z) * 4.5);
  }
  return y;
}

/** Catenary cable point for u in [0, 1]: u=0 at upper sheave (z=1.85, y=4.35), u=1 at gorge pylon (z=74, y=-22.5) */
export function cablePoint(u, xOffset = 0) {
  const z0 = WORLD.SHEAVE_Z;
  const y0 = WORLD.SHEAVE_Y;
  const z1 = WORLD.GONDOLA_FAR_Z;
  const y1 = WORLD.GONDOLA_FAR_Y;
  const z = mix(z0, z1, u);
  const y = mix(y0, y1, u) - 4 * WORLD.CABLE_SAG * u * (1 - u);
  return [xOffset, y, z];
}

export function cableTangent(u) {
  const du = 0.002;
  const u0 = clamp(u - du, 0, 1);
  const u1 = clamp(u + du, 0, 1);
  const p0 = cablePoint(u0, 0);
  const p1 = cablePoint(u1, 0);
  const dz = p1[2] - p0[2];
  const dy = p1[1] - p0[1];
  const len = Math.hypot(dz, dy) || 1;
  return [0, dy / len, dz / len];
}

/**
 * Gondola position along cable u in [uDocked, uFar].
 * At uDocked (~0.025, z=3.65), gondola rear touches docking bay edge cleanly and cabin floor matches DECK_Y.
 */
export const GONDOLA_U_DOCKED = (WORLD.GONDOLA_DOCK_Z - WORLD.SHEAVE_Z) / (WORLD.GONDOLA_FAR_Z - WORLD.SHEAVE_Z);
export const GONDOLA_U_START = 0.44; // ~33.5m out over misty gorge at start

export function gondolaPose(progress01) {
  const u = mix(GONDOLA_U_START, GONDOLA_U_DOCKED, clamp(progress01, 0, 1));
  const carriage = cablePoint(u, 0);
  // Hanger drops 4.35m from upper sheave Y down to cabin floor at y = 0 when docked
  const dockCableY = cablePoint(GONDOLA_U_DOCKED, 0)[1];
  const hangerDrop = dockCableY; // ~4.11m so cabin floor sits at y = 0.00m when docked!
  return {
    u,
    carriage,
    cabinFloorY: carriage[1] - hangerDrop,
    cabinCenterZ: carriage[2],
    tangent: cableTangent(u)
  };
}

// Three Aeolian Harps positioned along ridge shoulders & overlook, grounded flush on ridgeY
export const HARP_DEFS = [
  {
    id: 0,
    name: 'Harp I · Western Cairn',
    x: -2.55,
    z: -18.4,
    yaw: 0.34,
    baseNote: 146.83, // D3
    targetTension: 0.72,
    initTension: 0.28
  },
  {
    id: 1,
    name: 'Harp II · Ridge Saddle',
    x: 2.35,
    z: -14.6,
    yaw: -0.32,
    baseNote: 220.0, // A3
    targetTension: 0.78,
    initTension: 0.34
  },
  {
    id: 2,
    name: 'Harp III · Gorge Overlook',
    x: -3.55,
    z: -11.8,
    yaw: 0.48,
    baseNote: 293.66, // D4
    targetTension: 0.75,
    initTension: 0.24
  }
].map((h) => ({ ...h, y: ridgeY(h.x, h.z) }));

// Solid AABB colliders for first-person player traversal (minX, maxX, minZ, maxZ, label)
export const SOLID_COLLIDERS = [
  // Station West Wall (x = -4.2, z in [-10.6, -4.2], solid except window wall itself)
  { minX: -4.42, maxX: -3.98, minZ: -10.75, maxZ: -4.05, label: 'station-west-wall' },
  // Station East Wall
  { minX: 3.98, maxX: 4.42, minZ: -10.75, maxZ: -4.05, label: 'station-east-wall' },
  // Station Rear Wall left/right of rear doorway (|x| > 0.85)
  { minX: -4.42, maxX: -0.85, minZ: -10.82, maxZ: -10.38, label: 'station-rear-left' },
  { minX: 0.85, maxX: 4.42, minZ: -10.82, maxZ: -10.38, label: 'station-rear-right' },
  // Station Front Wall left/right of front doorway (|x| > 0.85)
  { minX: -4.42, maxX: -0.85, minZ: -4.42, maxZ: -3.98, label: 'station-front-left' },
  { minX: 0.85, maxX: 4.42, minZ: -4.42, maxZ: -3.98, label: 'station-front-right' },
  // Interior hearth stove (east side) & workbench (west side)
  { minX: 2.05, maxX: 3.75, minZ: -8.65, maxZ: -6.75, label: 'interior-hearth' },
  { minX: -3.75, maxX: -2.25, minZ: -8.55, maxZ: -6.55, label: 'interior-workbench' },
  // Cantilevered Deck Side Railings
  { minX: -4.8, maxX: -4.42, minZ: -4.2, maxZ: 2.75, label: 'deck-rail-west' },
  { minX: 4.42, maxX: 4.8, minZ: -4.2, maxZ: 2.75, label: 'deck-rail-east' },
  // Deck Front Railings left/right of docking bay (|x| > 1.65)
  { minX: -4.8, maxX: -1.55, minZ: 2.42, maxZ: 2.82, label: 'deck-rail-front-west' },
  { minX: 1.55, maxX: 4.8, minZ: 2.42, maxZ: 2.82, label: 'deck-rail-front-east' },
  // Brake-clutch pedestal
  { minX: 1.85, maxX: 2.45, minZ: 1.18, maxZ: 1.72, label: 'brake-pedestal' },
  // Three Aeolian Harp stone plinths
  ...HARP_DEFS.map((h, i) => ({
    minX: h.x - 0.58,
    maxX: h.x + 0.58,
    minZ: h.z - 0.45,
    maxZ: h.z + 0.45,
    label: `harp-${i}`
  }))
];

// Walkable cliff perimeter check (prevents falling off the granite ridge or through open docking bay)
export function clampPlayerToWalkable(x, z, radius = 0.34, docked = false) {
  let nx = x;
  let nz = z;

  // Hard ridge outer bounds
  nz = clamp(nz, -24.5, docked ? 4.35 : 2.25);

  // If past deck front (into docked gondola cabin), clamp within gondola interior width
  if (nz > 2.32 && docked) {
    nx = clamp(nx, -0.95, 0.95);
  }

  // On deck or cabin
  if (nz >= -10.8 && nz <= 2.45) {
    // Allow west stone bypass path down to x = -6.0
    const maxW = nz < -3.6 ? 6.1 : 4.35;
    const minW = -maxW;
    nx = clamp(nx, minW, 4.35);
  } else if (nz < -10.8) {
    // Along ridge trail behind station: follow ridgePathX within safe stone crest width
    const cx = ridgePathX(nz);
    const halfTrail = mix(4.6, 3.3, smoothstep(-11.0, -24.0, nz));
    nx = clamp(nx, cx - halfTrail, cx + halfTrail);
  }

  // Axis-separated AABB resolution against SOLID_COLLIDERS
  for (const box of SOLID_COLLIDERS) {
    const eMinX = box.minX - radius;
    const eMaxX = box.maxX + radius;
    const eMinZ = box.minZ - radius;
    const eMaxZ = box.maxZ + radius;
    if (nx > eMinX && nx < eMaxX && nz > eMinZ && nz < eMaxZ) {
      const dl = nx - eMinX;
      const dr = eMaxX - nx;
      const db = nz - eMinZ;
      const df = eMaxZ - nz;
      const m = Math.min(dl, dr, db, df);
      if (m === dl) nx = eMinX;
      else if (m === dr) nx = eMaxX;
      else if (m === db) nz = eMinZ;
      else nz = eMaxZ;
    }
  }

  return [nx, nz];
}

export function surfaceTypeAt(x, z) {
  if (z >= -10.5 && z <= 2.65 && Math.abs(x) <= 4.55) {
    return 'timber';
  }
  if (z > 2.65) return 'timber'; // inside docked gondola
  return 'granite';
}

export function floorHeightAt(x, z) {
  if (z >= -10.65 && z <= 2.65 && Math.abs(x) <= 4.65) {
    return WORLD.DECK_Y;
  }
  if (z > 2.65 && Math.abs(x) <= 1.2) {
    return WORLD.DECK_Y;
  }
  return ridgeY(x, z);
}
