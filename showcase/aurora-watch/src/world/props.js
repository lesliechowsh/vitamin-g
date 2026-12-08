import * as THREE from 'three';
import { PROPS, PARAPET_BLOCKS, groundY } from '../core/layout.js';
import { patchPBRMaterial } from '../core/atmosphere.js';
import {
  roundedBox, latheProfile, arcTorus, tubeAlong, mergeGeos, paintPatina
} from '../craft/geo.js';

/**
 * Defensive deck props: stencilled supply crates, rusted fuel drums, a low ice
 * parapet with two gaps, lamp posts, a survey tripod, a loaded sledge, a porch
 * barrel and a snow-stuck shovel. All bases sit flush on the snow at y≈0.
 */
export function createProps(libs) {
  const group = new THREE.Group();
  group.name = 'station-deck-props';

  const crateGeos = [];
  const braceGeos = [];
  const drumGeos = [];
  const iceGeos = [];
  const snowGeos = [];
  const barrelWoodGeos = [];
  const stencilMeshes = [];

  const crateMat = new THREE.MeshStandardMaterial({
    map: libs.timber.map,
    normalMap: libs.timber.normalMap,
    roughnessMap: libs.timber.roughnessMap,
    color: '#b49778',
    roughness: 1,
    metalness: 0,
    vertexColors: true
  });
  patchPBRMaterial(crateMat, { patina: true, snowDust: 0.34, fogScale: 1.0 });

  const braceMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#8493a0',
    roughness: 1,
    metalness: 0.7,
    vertexColors: true
  });
  patchPBRMaterial(braceMat, { patina: true, snowDust: 0.22, fogScale: 1.0 });

  const drumMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#a25c3c',
    roughness: 1,
    metalness: 0.5,
    vertexColors: true
  });
  patchPBRMaterial(drumMat, { patina: true, snowDust: 0.3, fogScale: 1.0 });

  const iceMat = new THREE.MeshPhysicalMaterial({
    map: libs.ice.map,
    normalMap: libs.ice.normalMap,
    roughnessMap: libs.ice.roughnessMap,
    color: '#b9d4e1',
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.25
  });
  patchPBRMaterial(iceMat, { snowDust: 0.55, fogScale: 1.0 });

  const woodMat = new THREE.MeshStandardMaterial({
    map: libs.timber.map,
    normalMap: libs.timber.normalMap,
    roughnessMap: libs.timber.roughnessMap,
    color: '#8e6f52',
    roughness: 1,
    metalness: 0,
    vertexColors: true
  });
  patchPBRMaterial(woodMat, { patina: true, snowDust: 0.3, fogScale: 1.0 });

  const snowMat = new THREE.MeshStandardMaterial({
    map: libs.snow.map,
    normalMap: libs.snow.normalMap,
    roughnessMap: libs.snow.roughnessMap,
    color: '#eef5fa',
    roughness: 1,
    metalness: 0
  });
  patchPBRMaterial(snowMat, { fogScale: 1.0, glint: 0.2 });

  const steelProps = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#9fb0be',
    roughness: 1,
    metalness: 0.68,
    vertexColors: true
  });
  patchPBRMaterial(steelProps, { patina: true, snowDust: 0.24, fogScale: 1.0 });

  const copperMat = new THREE.MeshStandardMaterial({
    map: libs.copper.map,
    normalMap: libs.copper.normalMap,
    roughnessMap: libs.copper.roughnessMap,
    color: '#c4d6cb',
    roughness: 1,
    metalness: 0.5,
    vertexColors: true
  });
  patchPBRMaterial(copperMat, { patina: true, snowDust: 0.4, fogScale: 1.0 });

  const stencilMat = new THREE.MeshStandardMaterial({
    map: libs.crateStencilMap,
    roughness: 0.74,
    metalness: 0.05,
    color: '#d8decf',
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  patchPBRMaterial(stencilMat, { fogScale: 1.0 });

  const warmBulbMat = new THREE.MeshStandardMaterial({
    color: '#3c2a18',
    emissive: '#ffc07a',
    emissiveIntensity: 5.5,
    roughness: 0.4
  });

  const put = (list, geo, x, y, z, ry = 0, pat = { wear: 0.3, cavity: 0.3 }) => {
    paintPatina(geo, pat);
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    list.push(geo);
  };

  /** Wooden crate with steel corner straps, snow cap, and a [0,1] stencil plane. */
  function addCrate(x, z, w, h, d, ry, bold = true) {
    const y = h * 0.5;
    const body = roundedBox(w, h, d, 0.055, 2);
    put(crateGeos, body, x, y, z, ry, { wear: 0.4, cavity: 0.34 });

    // corner uprights + top/bottom rails in the crate's local frame
    const local = [
      [-w * 0.5 + 0.05, h * 0.18, d * 0.5 - 0.05], [w * 0.5 - 0.05, h * 0.18, d * 0.5 - 0.05],
      [-w * 0.5 + 0.05, h * 0.18, -d * 0.5 + 0.05], [w * 0.5 - 0.05, h * 0.18, -d * 0.5 + 0.05]
    ];
    for (const [lx, , lz] of local) {
      const strip = roundedBox(0.055, h * 0.94, 0.055, 0.01, 1);
      strip.rotateY(ry);
      const cos = Math.cos(ry), sin = Math.sin(ry);
      strip.translate(x + lx * cos + lz * sin, y, z - lx * sin + lz * cos);
      braceGeos.push(strip);
    }
    for (const sy of [0.08, h - 0.08]) {
      for (const [lz, sw, sd] of [[d * 0.5 - 0.03, w - 0.02, 0.05], [-d * 0.5 + 0.03, w - 0.02, 0.05]]) {
        const rail = roundedBox(sw, 0.055, sd, 0.01, 1);
        rail.rotateY(ry);
        const cos = Math.cos(ry), sin = Math.sin(ry);
        rail.translate(x + lz * sin, sy, z + lz * cos);
        braceGeos.push(rail);
      }
    }

    // snow crust on the lid
    const snow = roundedBox(w * 0.94, 0.055, d * 0.9, 0.04, 2);
    snow.rotateY(ry);
    snow.translate(x, h + 0.005, z);
    snowGeos.push(snow);

    // Raised plank seams, side handles, hinge plates and a lid latch so the
    // cover silhouettes read as built supply crates, not scaled boxes.
    const cos = Math.cos(ry), sin = Math.sin(ry);
    for (const lx of [-w * 0.26, 0, w * 0.26]) {
      for (const lz of [d * 0.5 + 0.002, -d * 0.5 - 0.002]) {
        const seam = roundedBox(0.0075, h * 0.78, 0.006, 0.002, 1);
        paintPatina(seam, { wear: 0.24, cavity: 0.26 });
        seam.rotateY(ry);
        seam.translate(x + lx * cos + lz * sin, y, z - lx * sin + lz * cos);
        barrelWoodGeos.push(seam);
      }
    }
    for (const lz of [d * 0.5 + 0.02, -d * 0.5 - 0.02]) {
      const bar = roundedBox(0.2, 0.026, 0.026, 0.009, 2);
      paintPatina(bar, { wear: 0.5, cavity: 0.3 });
      bar.rotateY(ry);
      bar.translate(x + lz * sin, y + h * 0.42, z + lz * cos);
      braceGeos.push(bar);
      for (const off of [-0.075, 0.075]) {
        const mount = roundedBox(0.024, 0.024, 0.036, 0.007, 1);
        paintPatina(mount, { wear: 0.5, cavity: 0.3 });
        mount.rotateY(ry);
        mount.translate(x + lz * sin + off * cos, y + h * 0.42, z + lz * cos - off * sin);
        braceGeos.push(mount);
      }
    }
    for (const lx of [-w * 0.28, w * 0.28]) {
      const hinge = roundedBox(0.12, 0.03, 0.07, 0.008, 1);
      paintPatina(hinge, { wear: 0.45, cavity: 0.3 });
      hinge.rotateY(ry);
      hinge.translate(x + lx * cos - (d * 0.5 - 0.1) * sin, h + 0.015, z - lx * sin - (d * 0.5 - 0.1) * cos);
      braceGeos.push(hinge);
    }
    const latch = roundedBox(0.1, 0.05, 0.026, 0.006, 1);
    paintPatina(latch, { wear: 0.5, cavity: 0.3 });
    latch.rotateY(ry);
    latch.translate(x + (d * 0.5 + 0.014) * sin, h - 0.025, z + (d * 0.5 + 0.014) * cos);
    braceGeos.push(latch);

    // stencil on the outward face(s)
    if (bold) {
      const faces = [
        { lz: d * 0.5 + 0.004, ang: 0 },
        { lx: -w * 0.5 - 0.004, ang: -Math.PI / 2 }
      ];
      for (const f of faces) {
        const plane = new THREE.PlaneGeometry(Math.min(w, d) * 0.68, Math.min(w, d) * 0.68);
        const mesh = new THREE.Mesh(plane, stencilMat);
        const cos = Math.cos(ry), sin = Math.sin(ry);
        if (f.lz !== undefined) {
          mesh.position.set(x + f.lz * sin, y + h * 0.02, z + f.lz * cos);
        } else {
          mesh.position.set(x + f.lx * cos, y + h * 0.02, z - f.lx * sin);
        }
        mesh.rotation.y = ry + f.ang;
        mesh.name = 'crate-stencil';
        mesh.userData.surface = 'wood';
        stencilMeshes.push(mesh);
      }
    }
  }

  addCrate(PROPS.crateA.x, PROPS.crateA.z, 1.9, 1.15, 1.5, PROPS.crateA.rot);
  addCrate(PROPS.crateA.x + 0.18 * Math.cos(PROPS.crateA.rot), PROPS.crateA.z - 0.18 * Math.sin(PROPS.crateA.rot) - 0.16, 1.24, 0.84, 1.02, PROPS.crateA.rot + 0.12, false);
  addCrate(PROPS.crateB.x, PROPS.crateB.z, 2.0, 1.2, 1.4, PROPS.crateB.rot);
  addCrate(PROPS.crateB.x + 0.9, PROPS.crateB.z - 0.55, 1.15, 0.9, 1.0, PROPS.crateB.rot - 0.5);
  // crate on top of B
  {
    const topGeo = roundedBox(1.22, 0.78, 1.0, 0.05, 2);
    put(crateGeos, topGeo, PROPS.crateB.x - 0.15, 1.2 + 0.39, PROPS.crateB.z + 0.12, PROPS.crateB.rot + 0.2);
    const topSnow = roundedBox(1.14, 0.05, 0.94, 0.035, 2);
    topSnow.translate(PROPS.crateB.x - 0.15, 1.2 + 0.78 + 0.01, PROPS.crateB.z + 0.12);
    topSnow.rotateY(PROPS.crateB.rot + 0.2);
    snowGeos.push(topSnow);
    for (const [lx, lz] of [[-0.56, 0.46], [0.56, 0.46], [-0.56, -0.46], [0.56, -0.46]]) {
      const strip = roundedBox(0.05, 0.72, 0.05, 0.01, 1);
      strip.rotateY(PROPS.crateB.rot + 0.2);
      const cos = Math.cos(PROPS.crateB.rot + 0.2), sin = Math.sin(PROPS.crateB.rot + 0.2);
      strip.translate(PROPS.crateB.x - 0.15 + lx * cos + lz * sin, 1.59, PROPS.crateB.z + 0.12 - lx * sin + lz * cos);
      braceGeos.push(strip);
    }
  }

  // --- Fuel drums ---
  function addDrum(x, z, tint, scale = 1) {
    const r = 0.29 * scale;
    const h = 0.9 * scale;
    const pts = [
      [0, 0], [r * 0.86, 0.012], [r, 0.06], [r, 0.24], [r * 1.02, 0.45], [r, 0.68], [r, 0.84], [r * 0.86, 0.888], [0, h]
    ];
    const geo = latheProfile(pts, 48);
    put(drumGeos, geo, x, 0.0, z, 0, { wear: 0.44, cavity: 0.3 });
    for (const by of [0.24 * scale, 0.66 * scale]) {
      const band = arcTorus(r * 1.015, 0.028 * scale, Math.PI * 2, 48, 8);
      band.rotateX(Math.PI / 2);
      band.translate(x, by, z);
      drumGeos.push(band);
    }
    const bung = new THREE.CylinderGeometry(0.05 * scale, 0.05 * scale, 0.045, 32);
    bung.translate(x + 0.12 * scale, h + 0.01, z);
    drumGeos.push(bung);
    const cap = roundedBox(r * 1.7, 0.05, r * 1.7, 0.03, 2);
    cap.translate(x, h + 0.015, z);
    snowGeos.push(cap);
    void tint;
  }
  addDrum(PROPS.drums.x - 0.34, PROPS.drums.z - 0.12, 0, 1);
  addDrum(PROPS.drums.x + 0.36, PROPS.drums.z - 0.28, 0, 0.94);
  addDrum(PROPS.drums.x + 0.03, PROPS.drums.z + 0.38, 0, 1.02);

  // --- Ice parapet ---
  for (const b of PARAPET_BLOCKS) {
    const block = roundedBox(b.w, b.h, b.d, 0.06, 2);
    paintPatina(block, { wear: 0.46, cavity: 0.3 });
    block.rotateY(b.rot);
    block.translate(b.x, b.h * 0.5 - 0.09, b.z);
    iceGeos.push(block);
    const cap = roundedBox(b.w * 0.92, 0.06, b.d * 0.86, 0.03, 2);
    cap.rotateY(b.rot);
    cap.translate(b.x, b.h - 0.07, b.z);
    snowGeos.push(cap);
    // small snow drift skirt at the base
    const skirt = roundedBox(b.w * 1.15, 0.09, b.d * 1.4, 0.04, 2);
    skirt.rotateY(b.rot);
    skirt.translate(b.x, 0.035, b.z);
    snowGeos.push(skirt);
  }

  // --- Deck lamp post ---
  const lampGlows = [];
  function addLamp(x, z, height, withLight) {
    const base = new THREE.CylinderGeometry(0.2, 0.26, 0.1, 32);
    base.translate(x, 0.05, z);
    braceGeos.push(base);
    const post = latheProfile([[0.11, 0], [0.085, 0.25], [0.06, height - 0.35], [0.075, height - 0.25], [0.04, height - 0.08]], 36);
    post.translate(x, 0, z);
    put(braceGeos, post, 0, 0, 0);
    // lamp head cage
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bar = new THREE.CylinderGeometry(0.012, 0.012, 0.4, 32);
      bar.translate(x + Math.cos(a) * 0.17, height + 0.05, z + Math.sin(a) * 0.17);
      braceGeos.push(bar);
    }
    const ring = arcTorus(0.185, 0.014, Math.PI * 2, 32, 6);
    ring.rotateX(Math.PI / 2);
    ring.translate(x, height - 0.14, z);
    braceGeos.push(ring);
    const ring2 = arcTorus(0.185, 0.014, Math.PI * 2, 32, 6);
    ring2.rotateX(Math.PI / 2);
    ring2.translate(x, height + 0.24, z);
    braceGeos.push(ring2);
    const cap = latheProfile([[0.26, 0], [0.18, 0.05], [0.03, 0.16]], 32);
    cap.translate(x, height + 0.3, z);
    copperGeos.push(cap);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 14), warmBulbMat);
    bulb.position.set(x, height + 0.05, z);
    bulb.name = 'deck-lamp-bulb';
    group.add(bulb);

    // snow cap
    const snow = new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
    snow.translate(x, height + 0.33, z);
    snowGeos.push(snow);

    if (withLight) {
      const light = new THREE.PointLight('#ffb066', 26, 19, 2);
      light.position.set(x, height + 0.02, z);
      group.add(light);
      lampGlows.push(light);
    }
  }
  const copperGeos = [];
  addLamp(PROPS.deckLamp.x, PROPS.deckLamp.z, 4.0, true);
  addLamp(PROPS.portLamp.x, PROPS.portLamp.z, 3.3, false);

  // --- Survey tripod with mast & dipole ---
  {
    const base = new THREE.Vector3(PROPS.tripod.x, 0, PROPS.tripod.z);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const apex = new THREE.Vector3(base.x, 3.35, base.z);
      const foot = new THREE.Vector3(base.x + Math.cos(a) * 1.02, 0.03, base.z + Math.sin(a) * 1.02);
      const legLen = apex.distanceTo(foot);
      const leg = new THREE.CylinderGeometry(0.025, 0.04, legLen, 32);
      const mid = new THREE.Vector3().addVectors(apex, foot).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3().subVectors(foot, apex).normalize()
      );
      leg.applyQuaternion(q);
      leg.translate(mid.x, mid.y, mid.z);
      braceGeos.push(leg);
      // snow foot
      const pad = roundedBox(0.3, 0.07, 0.3, 0.03, 2);
      pad.translate(foot.x, 0.03, foot.z);
      snowGeos.push(pad);
    }
    const mast = new THREE.CylinderGeometry(0.035, 0.05, 1.6, 32);
    mast.translate(base.x, 4.05, base.z);
    braceGeos.push(mast);
    const dipole = roundedBox(1.7, 0.03, 0.03, 0.01, 1);
    dipole.translate(base.x, 4.8, base.z);
    braceGeos.push(dipole);
    const dipole2 = roundedBox(0.03, 0.03, 1.2, 0.01, 1);
    dipole2.translate(base.x, 4.72, base.z);
    braceGeos.push(dipole2);
    const ledMat = new THREE.MeshStandardMaterial({ color: '#240604', emissive: '#ff4030', emissiveIntensity: 4, roughness: 0.4 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), ledMat);
    led.position.set(base.x, 4.86, base.z);
    led.name = 'tripod-led';
    group.add(led);
  }

  // --- Sledge with cargo, half-buried at the parapet ---
  {
    const sx = PROPS.sledge.x;
    const sz = PROPS.sledge.z;
    const ry = 0.42;
    for (const side of [-0.35, 0.35]) {
      const pts = [
        new THREE.Vector3(-1.25, 0.10, side),
        new THREE.Vector3(0.9, 0.10, side),
        new THREE.Vector3(1.28, 0.17, side),
        new THREE.Vector3(1.46, 0.38, side),
        new THREE.Vector3(1.5, 0.55, side)
      ];
      const runner = tubeAlong(pts, 0.032, 24, 8);
      runner.rotateY(ry);
      runner.translate(sx, 0, sz);
      braceGeos.push(runner);
      const strut = (px, hgt) => {
        const g = new THREE.CylinderGeometry(0.022, 0.022, hgt, 32);
        g.translate(px, hgt * 0.5 + 0.1, side);
        g.rotateY(ry);
        g.translate(sx, 0, sz);
        return g;
      };
      braceGeos.push(strut(-1.0, 0.3));
      braceGeos.push(strut(0.6, 0.3));
    }
    for (let i = 0; i < 6; i++) {
      const lx = -1.05 + i * 0.34;
      const slat = roundedBox(0.28, 0.045, 0.94, 0.012, 1);
      slat.rotateY(ry);
      slat.translate(sx + lx * Math.cos(ry), 0.28, sz - lx * Math.sin(ry));
      crateGeos.push(slat);
    }
    const cargo = roundedBox(1.0, 0.62, 0.72, 0.05, 2);
    put(crateGeos, cargo, sx + 0.15, 0.34 + 0.31, sz + 0.05, ry + 0.1);
    const cargoSnow = roundedBox(0.92, 0.05, 0.64, 0.03, 2);
    cargoSnow.rotateY(ry + 0.1);
    cargoSnow.translate(sx + 0.15, 0.34 + 0.62 + 0.005, sz + 0.05);
    snowGeos.push(cargoSnow);
    // rope coil on the cargo
    for (let i = 0; i < 3; i++) {
      const coil = arcTorus(0.16 + i * 0.022, 0.013, Math.PI * 2, 28, 6);
      coil.rotateX(Math.PI / 2);
      coil.translate(sx - 0.22, 0.34 + 0.62 + 0.03 + i * 0.02, sz + 0.05);
      braceGeos.push(coil);
    }
    // snow drift bank under the sledge
    const drift = roundedBox(3.4, 0.16, 1.5, 0.08, 2);
    drift.rotateY(ry);
    drift.translate(sx, 0.06, sz);
    snowGeos.push(drift);
  }

  // --- Porch barrel (wooden, snow-capped) ---
  {
    const bx = PROPS.barrelNearPorch.x;
    const bz = PROPS.barrelNearPorch.z;
    const pts = [[0, 0], [0.26, 0.02], [0.33, 0.2], [0.35, 0.44], [0.33, 0.68], [0.26, 0.84], [0.25, 0.88], [0, 0.88]];
    const barrel = latheProfile(pts, 44);
    put(barrelWoodGeos, barrel, bx, 0, bz, 0, { wear: 0.35, cavity: 0.36 });
    for (const by of [0.18, 0.7]) {
      const band = arcTorus(0.345, 0.022, Math.PI * 2, 44, 6);
      band.rotateX(Math.PI / 2);
      band.translate(bx, by, bz);
      braceGeos.push(band);
    }
    const cap = roundedBox(0.62, 0.06, 0.62, 0.035, 2);
    cap.translate(bx, 0.9, bz);
    snowGeos.push(cap);
    const skirt = roundedBox(0.95, 0.12, 0.95, 0.06, 2);
    skirt.translate(bx, 0.045, bz);
    snowGeos.push(skirt);
  }

  // --- Shovel stuck in a drift ---
  {
    const sx = PROPS.shovel.x;
    const sz = PROPS.shovel.z;
    const drift = roundedBox(1.35, 0.2, 1.1, 0.08, 2);
    drift.translate(sx, 0.08, sz);
    snowGeos.push(drift);
    const shaft = new THREE.CylinderGeometry(0.025, 0.025, 1.25, 32);
    shaft.rotateX(0.18);
    shaft.translate(sx, 0.78, sz);
    barrelWoodGeos.push(shaft);
    const grip = arcTorus(0.09, 0.018, Math.PI, 24, 6);
    grip.rotateX(Math.PI / 2 + 0.18);
    grip.translate(sx, 1.4, sz + 0.1);
    barrelWoodGeos.push(grip);
    const blade = roundedBox(0.3, 0.4, 0.03, 0.04, 2);
    blade.rotateX(0.18);
    blade.translate(sx, 0.22, sz - 0.06);
    put(braceGeos, blade, 0, 0, 0, 0, { wear: 0.45, cavity: 0.3 });
  }

  // --- Merge & add ---
  const merge = (geos, mat, name, cast = true) => {
    if (!geos.length) return null;
    const mesh = new THREE.Mesh(mergeGeos(geos), mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  merge(crateGeos, crateMat, 'prop-crates');
  merge(braceGeos, steelProps, 'prop-steel');
  merge(drumGeos, drumMat, 'prop-drums');
  merge(iceGeos, iceMat, 'prop-ice-parapet');
  merge(snowGeos, snowMat, 'prop-snow');
  merge(barrelWoodGeos, woodMat, 'prop-wood');
  merge(copperGeos, copperMat, 'prop-copper');
  for (const s of stencilMeshes) group.add(s);

  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.includes('ice')) o.userData.surface = 'ice';
    else if (o.name.includes('snow')) o.userData.surface = 'snow';
    else if (o.name.includes('wood') || o.name.includes('crate')) o.userData.surface = 'wood';
    else o.userData.surface = 'metal';
  });

  return { group, lampGlows, stencilMeshes };
}
