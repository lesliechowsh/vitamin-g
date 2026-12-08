import * as THREE from 'three';
import { RNG, fbm2 } from '../core/rng.js';
import { groundY, ICE_CRAGS, WORLD } from '../core/layout.js';
import { patchPBRMaterial } from '../core/atmosphere.js';
import { latheProfile, displaceVertices, SD, paintPatina } from '../craft/geo.js';

/**
 * Polar snowfield: a radially warped 72k-tri snow sheet, SDF pressure-ridge
 * crags, drift hummocks, and a smooth distant mountain ring. Everything derives
 * from groundY() so props and the mesh agree to the millimetre.
 */
export function createTerrain(libs) {
  const group = new THREE.Group();
  group.name = 'polar-snowfield';

  const snowMat = new THREE.MeshStandardMaterial({
    map: libs.snow.map,
    normalMap: libs.snow.normalMap,
    roughnessMap: libs.snow.roughnessMap,
    color: '#eef5fb',
    roughness: 1,
    metalness: 0
  });
  snowMat.normalScale.set(0.55, 0.55);
  patchPBRMaterial(snowMat, { fogScale: 1.0, glint: 0.32 });

  // --- Snow sheet with denser sampling toward the defended pad ---
  const SIZE = 420;
  const SEG = 190;
  const sheet = new THREE.PlaneGeometry(1, 1, SEG, SEG);
  sheet.rotateX(-Math.PI / 2);
  {
    const pos = sheet.attributes.position;
    const uv = sheet.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i) * 2;
      const uz = pos.getZ(i) * 2;
      const wx = SIZE * (0.34 * ux + 0.66 * ux * ux * ux) * 0.5;
      const wz = SIZE * (0.34 * uz + 0.66 * uz * uz * uz) * 0.5;
      const wy = groundY(wx, wz);
      pos.setXYZ(i, wx, wy, wz);
      uv.setXY(i, wx / 6.4, wz / 6.4);
    }
    sheet.computeVertexNormals();
    sheet.computeBoundingBox();
    sheet.computeBoundingSphere();
  }
  const snowMesh = new THREE.Mesh(sheet, snowMat);
  snowMesh.name = 'snow-sheet';
  snowMesh.receiveShadow = true;
  group.add(snowMesh);

  // --- Distant mountain ring (smooth silhouettes under the aurora) ---
  const mountainMat = new THREE.MeshStandardMaterial({
    map: libs.snow.map,
    normalMap: libs.snow.normalMap,
    color: '#5c6f82',
    roughness: 0.96,
    metalness: 0
  });
  mountainMat.normalScale.set(0.35, 0.35);
  patchPBRMaterial(mountainMat, { fogScale: 1.0 });
  group.add(createMountainRing(mountainMat));

  // --- SDF pressure-ridge crags ---
  const cragVariants = [];
  for (let v = 0; v < 3; v++) {
    const seed = 91 + v * 47;
    const sdf = (x, y, z) => {
      let d = SD.box(x, y + 0.4, z, 0.85 + v * 0.12, 1.4 + v * 0.24, 0.62);
      d = SD.smin(d, SD.sphere(x - 0.42, y - 0.28, z + 0.18, 0.78), 0.42);
      d = SD.smin(d, SD.sphere(x + 0.52, y - 0.85, z - 0.24, 0.58), 0.32);
      d = SD.smin(d, SD.sphere(x - 0.1, y - 1.6, z + 0.1, 0.42), 0.26);
      const n = fbm2(x * 0.5 + seed, z * 0.42 - y * 0.34, 3, 910 + seed) * 0.2;
      return d + n;
    };
    cragVariants.push(SD.mesh(sdf, { min: [-1.9, -0.8, -1.5], max: [1.9, 2.9, 1.5] }, 32));
  }

  const iceMat = new THREE.MeshPhysicalMaterial({
    map: libs.ice.map,
    normalMap: libs.ice.normalMap,
    roughnessMap: libs.ice.roughnessMap,
    color: '#c7dde8',
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.35
  });
  patchPBRMaterial(iceMat, { snowDust: 0.52, fogScale: 1.0 });

  const cragPlacements = ICE_CRAGS;

  for (const [vi, geo] of cragVariants.entries()) {
    const list = cragPlacements.filter((c) => c.v === vi);
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(geo, iceMat, list.length);
    inst.name = `ice-crag-${vi}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    list.forEach((c, i) => {
      dummy.position.set(c.x, groundY(c.x, c.z) - 0.45 * c.s, c.z);
      dummy.rotation.set(c.tilt, c.rot, c.tilt * 0.6);
      dummy.scale.setScalar(c.s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // --- Low drift hummocks framing the pad (never inside the walkable arena) ---
  const driftProfile = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    driftProfile.push([Math.sin(t * Math.PI * 0.5) * 1.0, t * 0.42]);
  }
  const driftGeo = displaceVertices(
    latheProfile(driftProfile, 40),
    (x, y, z) => fbm2(x * 1.3 + 2.2, z * 1.3 - 1.4, 2, 313) * 0.12 * (y + 0.1)
  );
  paintPatina(driftGeo, { wear: 0.3, cavity: 0.2 });
  const driftMat = new THREE.MeshStandardMaterial({
    map: libs.snow.map,
    normalMap: libs.snow.normalMap,
    roughnessMap: libs.snow.roughnessMap,
    color: '#eaf2f9',
    roughness: 0.72,
    metalness: 0
  });
  patchPBRMaterial(driftMat, { fogScale: 1.0, snowDust: 0.2, glint: 0.25 });

  const driftRng = new RNG(0x44524946);
  for (let i = 0; i < 16; i++) {
    const angle = driftRng.range(-0.2, Math.PI + 0.2);
    const radius = driftRng.range(22, 50);
    const x = Math.cos(angle) * radius;
    const z = 2 + Math.sin(angle) * radius;
    if (Math.abs(x) < 31 && z > -10 && z < 33) continue;
    const m = new THREE.Mesh(driftGeo, driftMat);
    m.position.set(x, groundY(x, z) - 0.04, z);
    m.rotation.y = driftRng.range(0, Math.PI * 2);
    m.scale.set(driftRng.range(3.2, 7.2), driftRng.range(0.7, 1.5), driftRng.range(2.4, 5.4));
    m.receiveShadow = true;
    group.add(m);
  }

  return { group, snowMesh };
}

function createMountainRing(mat) {
  const ANG = 288;
  const rows = [
    { r: 108, h: -2 },
    { r: 142, h: 17 },
    { r: 182, h: 34 },
    { r: 236, h: 22 },
    { r: 312, h: -6 }
  ];
  const ph1 = 0.7;
  const ph2 = 2.9;
  const ph3 = 5.1;
  const pos = [];
  const idx = [];
  for (let a = 0; a <= ANG; a++) {
    const th = (a / ANG) * Math.PI * 2;
    const ridge =
      7.5 +
      10.5 * Math.abs(Math.sin(th * 3 + ph1)) +
      7.0 * Math.abs(Math.sin(th * 7 + ph2)) +
      4.2 * Math.abs(Math.sin(th * 13 + ph3)) +
      fbm2(th * 2.4, 0.7, 3, 5150) * 5.5;
    for (const row of rows) {
      const r = row.r + fbm2(th * 1.7, row.r * 0.05, 2, 7200) * 9.0;
      const height = row.h < 0 ? row.h : row.h * (0.32 + ridge / 20) * 1.25;
      pos.push(Math.cos(th) * r, height, Math.sin(th) * r);
    }
  }
  const cols = rows.length;
  for (let a = 0; a < ANG; a++) {
    for (let r = 0; r < cols - 1; r++) {
      const i0 = a * cols + r;
      const i1 = (a + 1) * cols + r;
      idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) {
    uv[i * 2] = pos[i * 3] / 22;
    uv[i * 2 + 1] = pos[i * 3 + 1] / 22;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'distant-mountain-ring';
  mesh.receiveShadow = false;
  return mesh;
}
