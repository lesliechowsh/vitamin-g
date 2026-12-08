import { fbm2, RNG } from './rng.js';

/**
 * Shared coordinate lock (Y-up, meters). Every collider, prop, camera, and
 * gameplay bound derives from these constants so nothing floats or clips.
 */
export const WORLD = {
  EYE_HEIGHT: 1.66,
  // Expanded defended field: the station closes the south edge, the rest is
  // open snow with wind dunes that the controller follows vertically.
  ARENA: { minX: -28, maxX: 28, minZ: -5.0, maxZ: 30 },
  PLAYER_RADIUS: 0.34,

  STATION: {
    centerZ: -9.8,
    frontZ: -6.8,
    backZ: -12.8,
    halfW: 7.0,
    wallTop: 4.15,
    roofPeak: 6.9,
    porchZ: -5.85,
    domeX: 5.2,
    domeZ: -10.6,
    domeR: 3.1,
    domeBaseY: 4.15,
    domeTopY: 7.35,
    mastX: -8.6,
    mastZ: -10.2,
    mastH: 16.4
  },

  SPAWN: [0, 1.66, 5.2],
  SPAWN_YAW: Math.PI,

  DRONE: {
    spawnRadiusMin: 52,
    spawnRadiusMax: 72,
    engageMin: 13,
    engageMax: 27,
    hoverMin: 2.2,
    hoverMax: 6.2
  }
};

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function mix(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(cur, target, lambda, dt) {
  return mix(cur, target, 1 - Math.exp(-lambda * dt));
}

/** Snowfield height: dead-flat defended pad, wind-sculpted drifts beyond. */
export function groundY(x, z) {
  const edgeDist = Math.max(Math.abs(x) - 13.5, z - 11.4, -5.0 - z, 0);
  const m = smoothstep(0, 7, edgeDist);
  if (m <= 0.0001) return 0;

  const dunes =
    fbm2(x * 0.028 + 4.7, z * 0.028 - 2.1, 3, 611) * 1.9 +
    fbm2(x * 0.082 - 1.3, z * 0.082 + 3.8, 3, 917) * 0.55;
  const sastrugi =
    Math.sin(x * 0.34 + z * 0.12 + fbm2(x * 0.06, z * 0.06, 2, 331) * 4.0) * 0.16 +
    Math.sin(z * 0.61 - x * 0.2 + 1.7) * 0.09;
  const radius = Math.hypot(x, z);
  const farRise = smoothstep(46, 150, radius) * (2.4 + fbm2(x * 0.012, z * 0.012, 3, 7331) * 7.5);

  return m * (dunes + sastrugi * smoothstep(0, 3, edgeDist) + farRise);
}

export function surfaceHeight(x, z) {
  return groundY(x, z);
}

/** Deck props: positions shared by builders, colliders, and shaders. */
export const PROPS = {
  crateA: { x: -7.6, z: 0.7, rot: 0.22 },
  crateB: { x: 7.9, z: 6.0, rot: -0.4 },
  drums: { x: 5.1, z: -1.5 },
  deckLamp: { x: 10.4, z: 1.6 },
  portLamp: { x: -10.6, z: -0.4 },
  tripod: { x: -9.8, z: 5.8 },
  sledge: { x: 2.6, z: 10.2 },
  barrelNearPorch: { x: -5.9, z: -4.6 },
  shovel: { x: 6.6, z: -4.4 }
};

/** Low ice parapet blocks with two walkable gaps. */
export const PARAPET_BLOCKS = [];
{
  let seed = 0x1ceb10c;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 13; i++) {
    const x = -10.8 + i * 1.8;
    if (Math.abs(x + 1.4) < 1.15 || Math.abs(x - 4.2) < 1.25) continue;
    const z = 8.9 + 0.0016 * x * x;
    PARAPET_BLOCKS.push({
      x,
      z,
      w: 1.52 + rnd() * 0.22,
      d: 0.72 + rnd() * 0.12,
      h: 0.92 + rnd() * 0.18,
      rot: (rnd() - 0.5) * 0.09
    });
  }
}

/**
 * Large pressure-ridge crags. Terrain renders this table and the player
 * collider list derives from it, so meshes and collision cannot drift apart.
 */
export const ICE_CRAGS = (() => {
  const rng = new RNG(0x43524147);
  const list = [];
  for (let i = 0; i < 20; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(21, 74);
    const x = Math.cos(angle) * radius;
    const z = 4 + Math.sin(angle) * radius;
    if (Math.abs(x) < 17 && z > -8 && z < 15) continue;
    if (z < -16 && Math.abs(x) < 14) continue;
    list.push({
      x,
      z,
      s: rng.range(1.1, 2.8),
      rot: rng.range(0, Math.PI * 2),
      tilt: rng.range(-0.12, 0.12),
      v: rng.int(0, 2)
    });
  }
  return list;
})();

/** Axis-separated player colliders (movement only; bullets raycast real meshes). */
export const PLAYER_COLLIDERS = [
  { minX: -8.8, maxX: -6.4, minZ: -0.5, maxZ: 1.9, label: 'crate-a' },
  { minX: 6.6, maxX: 9.2, minZ: 4.7, maxZ: 7.3, label: 'crate-b' },
  { minX: 3.9, maxX: 6.3, minZ: -2.6, maxZ: -0.4, label: 'fuel-drums' },
  { minX: 10.1, maxX: 10.7, minZ: 1.3, maxZ: 1.9, label: 'deck-lamp' },
  { minX: -10.9, maxX: -10.3, minZ: -0.9, maxZ: 0.1, label: 'port-lamp' },
  { minX: -10.7, maxX: -8.9, minZ: 4.9, maxZ: 6.7, label: 'antenna-tripod' },
  { minX: 1.4, maxX: 3.9, minZ: 9.7, maxZ: 10.8, label: 'sledge' },
  { minX: -6.5, maxX: -5.3, minZ: -5.0, maxZ: -4.2, label: 'porch-barrel' },
  { minX: 6.1, maxX: 7.1, minZ: -4.8, maxZ: -4.0, label: 'shovel' },
  ...PARAPET_BLOCKS.map((b, i) => ({
    minX: b.x - b.w * 0.5,
    maxX: b.x + b.w * 0.5,
    minZ: b.z - b.d * 0.5,
    maxZ: b.z + b.d * 0.5,
    label: `ice-parapet-${i}`
  })),
  // Only the crags inside the expanded field need ground collision; the
  // distant ring stays scenic. The box approximates the rock core.
  ...ICE_CRAGS
    .filter((c) => c.x > WORLD.ARENA.minX - 4 && c.x < WORLD.ARENA.maxX + 4 &&
      c.z > WORLD.ARENA.minZ - 4 && c.z < WORLD.ARENA.maxZ + 4)
    .map((c, i) => {
      const half = 1.35 * c.s;
      return {
        minX: c.x - half,
        maxX: c.x + half,
        minZ: c.z - half,
        maxZ: c.z + half,
        label: `ice-crag-${i}`
      };
    })
];

/** Clamp player position to the defended pad with axis-separated slide. */
export function clampPlayerToArena(x, z, radius = WORLD.PLAYER_RADIUS) {
  const A = WORLD.ARENA;
  let nx = clamp(x, A.minX, A.maxX);
  let nz = clamp(z, A.minZ, A.maxZ);

  for (const box of PLAYER_COLLIDERS) {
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

/** Random spawn point over the northern ice field. */
export function droneSpawnPoint(rng) {
  const theta = rng.range(-1.12, 1.12);
  const radius = rng.range(WORLD.DRONE.spawnRadiusMin, WORLD.DRONE.spawnRadiusMax);
  const x = Math.sin(theta) * radius;
  const z = 5.0 + Math.cos(theta) * radius;
  const y = rng.range(8.0, 17.0);
  return [x, y, z];
}
