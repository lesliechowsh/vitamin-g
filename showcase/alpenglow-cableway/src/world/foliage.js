import * as THREE from 'three';
import { RNG } from '../core/rng.js';
import { ridgeY, ridgePathX, HARP_DEFS } from '../core/layout.js';
import { patchPBRMaterial } from '../core/atmosphere.js';
import { mergeGeos, paintPatina } from '../craft/geo.js';

/**
 * Build a tapered organic CatmullRom branch tube for wind-sculpted dwarf krummholz pines.
 */
function buildTaperedBranch(points, rStart, rEnd, steps = 10, radSegs = 7) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(steps, false);
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const pt = curve.getPointAt(u);
    const r = rStart + (rEnd - rStart) * u;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = N.x * ca + B.x * sa;
      const ny = N.y * ca + B.y * sa;
      const nz = N.z * ca + B.z * sa;
      pos.push(pt.x + nx * r, pt.y + ny * r, pt.z + nz * r);
      nor.push(nx, ny, nz);
      uv.push(j / radSegs, u * 2.0);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  paintPatina(geo, { wear: 0.25, cavity: 0.4 });
  return geo;
}

/**
 * Wind-sculpted dwarf krummholz pines:
 * Branching CatmullRomCurve3 woody skeletons + InstancedMesh alpha-cutout pine needle cards.
 * Zero Sphere/Cone/Icosahedron blob canopies!
 */
export function createKrummholzFoliage(libs, isolateSingle = false) {
  const rng = new RNG(0x4b52554d);
  const group = new THREE.Group();
  group.name = 'krummholz-pines';

  // Placement sites strictly outside station ([-5.2, 5.2] x [-11.5, 3.0]), path, and harp clear zones
  const sites = isolateSingle
    ? [{ x: 0, z: 0, y: 0, scale: 1.2, leanX: 0.6, leanZ: 0.2 }]
    : [
        { x: -6.1, z: -17.2, scale: 1.05 },
        { x: 4.5, z: -17.8, scale: 0.92 },
        { x: -5.6, z: -13.6, scale: 1.12 },
        { x: 5.2, z: -12.6, scale: 0.88 },
        { x: -7.2, z: -8.2, scale: 1.18 },
        { x: 6.4, z: -7.4, scale: 1.02 },
        { x: -6.9, z: -4.2, scale: 0.95 },
        { x: 6.1, z: -3.9, scale: 0.90 },
        { x: -5.2, z: -21.4, scale: 1.15 },
        { x: 4.1, z: -21.0, scale: 1.05 },
        { x: -8.8, z: -11.4, scale: 1.25 },
        { x: 8.1, z: -10.2, scale: 1.15 }
      ].map((s) => ({
        ...s,
        y: ridgeY(s.x, s.z),
        leanX: s.x < 0 ? rng.range(0.35, 0.75) : rng.range(0.2, 0.55),
        leanZ: rng.range(0.15, 0.45)
      }));

  const trunkGeos = [];
  const cardTransforms = [];
  const cardColors = [];

  for (const s of sites) {
    // Safety verify not inside station or path or near harps
    if (!isolateSingle) {
      if (Math.abs(s.x) < 4.9 && s.z > -11.2 && s.z < 3.2) continue;
      if (Math.abs(s.x - ridgePathX(s.z)) < 2.2 && s.z < -10.5) continue;
      if (HARP_DEFS.some((h) => Math.hypot(h.x - s.x, h.z - s.z) < 1.9)) continue;
    }

    const sc = s.scale;
    const base = new THREE.Vector3(s.x, s.y - 0.14, s.z);
    // Wind-swept krummholz trunk leaning downslope/leeward
    const p1 = base.clone().add(new THREE.Vector3(s.leanX * 0.4 * sc, 0.48 * sc, s.leanZ * 0.25 * sc));
    const p2 = base.clone().add(new THREE.Vector3(s.leanX * 0.95 * sc, 0.95 * sc, s.leanZ * 0.55 * sc));
    const p3 = base.clone().add(new THREE.Vector3(s.leanX * 1.45 * sc, 1.32 * sc, s.leanZ * 0.85 * sc));
    trunkGeos.push(buildTaperedBranch([base, p1, p2, p3], 0.12 * sc, 0.032 * sc, 10, 7));

    // 4 gnarled secondary limbs
    const anchors = [p1, p2, p2, p3];
    for (let b = 0; b < 4; b++) {
      const a0 = anchors[b].clone();
      const ang = (b / 4) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const len = rng.range(0.65, 1.05) * sc;
      const mid = a0.clone().add(new THREE.Vector3(Math.cos(ang) * len * 0.5 + s.leanX * 0.2, 0.22 * sc, Math.sin(ang) * len * 0.5));
      const tip = a0.clone().add(new THREE.Vector3(Math.cos(ang) * len + s.leanX * 0.35, 0.34 * sc, Math.sin(ang) * len));
      trunkGeos.push(buildTaperedBranch([a0, mid, tip], 0.055 * sc, 0.015 * sc, 6, 5));

      // Place crossed alpha-cutout pine spray cards around mid & tip with negative sky space
      for (const node of [mid, tip]) {
        const sprays = 4;
        for (let k = 0; k < sprays; k++) {
          const m = new THREE.Matrix4();
          const pos = node.clone().add(new THREE.Vector3(
            rng.range(-0.22, 0.22) * sc,
            rng.range(-0.08, 0.18) * sc,
            rng.range(-0.22, 0.22) * sc
          ));
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
            rng.range(-0.75, -0.22),
            rng.range(0, Math.PI * 2),
            rng.range(-0.35, 0.35)
          ));
          const cardS = rng.range(0.46, 0.68) * sc;
          m.compose(pos, q, new THREE.Vector3(cardS, cardS, cardS));
          cardTransforms.push(m);

          const c = new THREE.Color().setHSL(
            rng.range(0.28, 0.35),
            rng.range(0.22, 0.36),
            rng.range(0.24, 0.38)
          );
          cardColors.push(c);
        }
      }
    }
  }

  const barkGeo = mergeGeos(trunkGeos);
  const barkMat = new THREE.MeshStandardMaterial({
    map: libs.larchWood.map,
    normalMap: libs.larchWood.normalMap,
    roughnessMap: libs.larchWood.roughnessMap,
    color: '#7e6a5c',
    roughness: 0.9,
    metalness: 0.02,
    vertexColors: true
  });
  patchPBRMaterial(barkMat, { patina: true, frost: 0.35, frostHeight: -2.0, windSway: 0.025 });
  const barkMesh = new THREE.Mesh(barkGeo, barkMat);
  barkMesh.name = 'krummholz-trunks';
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  group.add(barkMesh);

  // Alpha-cutout instanced pine needle cards (crossed quads per spray)
  const q1 = new THREE.PlaneGeometry(0.95, 0.95);
  const q2 = new THREE.PlaneGeometry(0.95, 0.95);
  q2.rotateY(Math.PI * 0.48);
  const cardGeo = mergeGeos([q1, q2]);

  const cardMat = new THREE.MeshStandardMaterial({
    map: libs.pineAtlas,
    alphaTest: 0.42,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0
  });
  patchPBRMaterial(cardMat, { windSway: 0.085, frost: 0.25, frostHeight: -2.0 });

  const inst = new THREE.InstancedMesh(cardGeo, cardMat, cardTransforms.length);
  inst.name = 'krummholz-needle-cards';
  inst.castShadow = true;
  inst.receiveShadow = true;
  for (let i = 0; i < cardTransforms.length; i++) {
    inst.setMatrixAt(i, cardTransforms[i]);
    inst.setColorAt(i, cardColors[i]);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  return group;
}
