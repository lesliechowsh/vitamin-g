import * as THREE from 'three';
import { WORLD } from '../core/layout.js';
import { patchPBRMaterial, createThinGlassMaterial } from '../core/atmosphere.js';
import {
  roundedBox, latheProfile, catenaryTube, tubeAlong, arcTorus, mergeGeos, paintPatina
} from '../craft/geo.js';

/**
 * Halvorsen Station: timber hut with a real interior behind recessed glass,
 * riveted copper observatory dome with slit housing, guyed radio mast with an
 * exposed beacon cage, maintenance catwalk, sweeping searchlight, porch, snow.
 * Static parts are merged per material; practicals stay separate for animation.
 */
export function createStation(libs) {
  const group = new THREE.Group();
  group.name = 'halvorsen-station';

  const T = [];    // timber
  const S = [];    // steel
  const C = [];    // copper
  const K = [];    // stone plinth
  const SN = [];   // snow
  const IC = [];   // icicles
  const WARM = []; // warm emissive optics
  const GLASS = []; // thin window panes

  function push(list, geo, x, y, z, rot = null, pat = null) {
    if (rot) {
      if (rot.rx) geo.rotateX(rot.rx);
      if (rot.ry) geo.rotateY(rot.ry);
      if (rot.rz) geo.rotateZ(rot.rz);
    }
    if (pat) paintPatina(geo, pat);
    geo.translate(x, y, z);
    list.push(geo);
    return geo;
  }

  function tBox(w, h, d, x, y, z, r = 0.025, pat = { wear: 0.3, cavity: 0.3 }, rot = null) {
    return push(T, roundedBox(w, h, d, r, 2), x, y, z, rot, pat);
  }
  function sBox(w, h, d, x, y, z, r = 0.02, rot = null) {
    return push(S, roundedBox(w, h, d, r, 2), x, y, z, rot, { wear: 0.36, cavity: 0.3 });
  }
  function cBox(w, h, d, x, y, z, r = 0.03, rot = null) {
    return push(C, roundedBox(w, h, d, r, 2), x, y, z, rot, { wear: 0.3, cavity: 0.28 });
  }
  function snowBox(w, h, d, x, y, z, r = 0.04, rot = null) {
    return push(SN, roundedBox(w, h, d, r, 2), x, y, z, rot, null);
  }

  const ST = WORLD.STATION;

  // ------------------------------------------------------------------
  // Materials
  // ------------------------------------------------------------------
  const timberMat = new THREE.MeshStandardMaterial({
    map: libs.timber.map,
    normalMap: libs.timber.normalMap,
    roughnessMap: libs.timber.roughnessMap,
    color: '#c8b6a2',
    roughness: 1,
    metalness: 0,
    vertexColors: true
  });
  patchPBRMaterial(timberMat, { patina: true, snowDust: 0.38, fogScale: 1.0 });

  const steelMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#b9c9d8',
    roughness: 1,
    metalness: 0.78,
    vertexColors: true
  });
  patchPBRMaterial(steelMat, { patina: true, snowDust: 0.26, fogScale: 1.0 });

  const copperMat = new THREE.MeshStandardMaterial({
    map: libs.copper.map,
    normalMap: libs.copper.normalMap,
    roughnessMap: libs.copper.roughnessMap,
    color: '#cfe0d5',
    roughness: 1,
    metalness: 0.55,
    vertexColors: true
  });
  patchPBRMaterial(copperMat, { patina: true, snowDust: 0.62, fogScale: 1.0 });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#6f7a83',
    roughness: 1,
    metalness: 0.05
  });
  patchPBRMaterial(stoneMat, { snowDust: 0.42, fogScale: 1.0 });

  const snowMat = new THREE.MeshStandardMaterial({
    map: libs.snow.map,
    normalMap: libs.snow.normalMap,
    roughnessMap: libs.snow.roughnessMap,
    color: '#f0f6fb',
    roughness: 1,
    metalness: 0
  });
  snowMat.normalScale.set(0.4, 0.4);
  patchPBRMaterial(snowMat, { snowDust: 0.1, fogScale: 1.0, glint: 0.2 });

  const iceMat = new THREE.MeshPhysicalMaterial({
    map: libs.ice.map,
    normalMap: libs.ice.normalMap,
    color: '#bcd6e2',
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.2
  });
  patchPBRMaterial(iceMat, { snowDust: 0.2, fogScale: 1.0 });

  const glassMat = createThinGlassMaterial();

  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: '#3a2412',
    emissive: '#ffb469',
    emissiveIntensity: 5.2,
    roughness: 0.35,
    metalness: 0.1
  });
  patchPBRMaterial(warmGlassMat, { fogScale: 0.9 });

  // ------------------------------------------------------------------
  // Foundation, walls, walls' battens
  // ------------------------------------------------------------------
  const baseGeo = roundedBox(15.6, 0.5, 7.6, 0.06, 2);
  paintPatina(baseGeo, { wear: 0.2, cavity: 0.3 });
  baseGeo.translate(0, 0.05, ST.centerZ);
  K.push(baseGeo);

  const HUT_L = -7.0;
  const HUT_R = 3.8;
  const HUT_FRONT = -7.0;
  const HUT_BACK = -12.8;
  const WALL_T = 0.32;
  const FLOOR_Y = 0.35;
  const WALL_TOP = 4.15;
  const WALL_MID = ST.centerZ;
  const deckTop = 0.34;

  // Side walls (solid) + rear wall
  tBox(0.3, WALL_TOP - FLOOR_Y, 5.8, HUT_L + 0.15, (FLOOR_Y + WALL_TOP) / 2, -9.9, 0.04);
  tBox(0.3, WALL_TOP - FLOOR_Y, 5.8, HUT_R - 0.15, (FLOOR_Y + WALL_TOP) / 2, -9.9, 0.04);
  tBox(HUT_R - HUT_L, WALL_TOP - FLOOR_Y, 0.3, (HUT_L + HUT_R) / 2, (FLOOR_Y + WALL_TOP) / 2, HUT_BACK + 0.15, 0.04);

  // Front wall segments around a recessed window and door
  const WIN = { x0: -5.2, x1: -2.0, y0: 1.35, y1: 2.75 };
  const DOOR = { x0: 0.4, x1: 2.0, y0: FLOOR_Y, y1: 2.55 };
  const zf = HUT_FRONT + WALL_T * 0.5;
  const addWall = (x0, x1, y0, y1) => {
    if (x1 - x0 < 0.04 || y1 - y0 < 0.04) return;
    tBox(x1 - x0, y1 - y0, WALL_T, (x0 + x1) / 2, (y0 + y1) / 2, zf, 0.035);
  };
  addWall(HUT_L, WIN.x0, FLOOR_Y, WALL_TOP);
  addWall(WIN.x1, DOOR.x0, FLOOR_Y, WALL_TOP);
  addWall(DOOR.x1, HUT_R, FLOOR_Y, WALL_TOP);
  addWall(WIN.x0, WIN.x1, WIN.y1, WALL_TOP);
  addWall(WIN.x0, WIN.x1, FLOOR_Y, WIN.y0); // below window (0.35..1.35)
  addWall(DOOR.x0, DOOR.x1, DOOR.y1, WALL_TOP);

  // Vertical battens & horizontal belt rails (craft, snow-catching ledges)
  for (let x = HUT_L + 0.35; x < HUT_R - 0.1; x += 0.54) {
    tBox(0.07, WALL_TOP - FLOOR_Y - 0.12, 0.055, x, (FLOOR_Y + WALL_TOP) / 2 + 0.04, HUT_FRONT - 0.01, 0.015);
  }
  for (let x = HUT_L + 0.35; x < HUT_R - 0.1; x += 0.62) {
    tBox(0.07, WALL_TOP - FLOOR_Y - 0.1, 0.055, x, (FLOOR_Y + WALL_TOP) / 2, HUT_BACK + 0.03, 0.015);
  }
  tBox(HUT_R - HUT_L, 0.14, 0.08, (HUT_L + HUT_R) / 2, 1.05, HUT_FRONT - 0.02, 0.02);
  tBox(HUT_R - HUT_L, 0.14, 0.08, (HUT_L + HUT_R) / 2, 3.62, HUT_FRONT - 0.02, 0.02);
  // Corner posts
  tBox(0.22, WALL_TOP - FLOOR_Y + 0.1, 0.22, HUT_L + 0.12, (FLOOR_Y + WALL_TOP) / 2, HUT_FRONT - 0.06, 0.03);
  tBox(0.22, WALL_TOP - FLOOR_Y + 0.1, 0.22, HUT_R - 0.12, (FLOOR_Y + WALL_TOP) / 2, HUT_FRONT - 0.06, 0.03);

  // ------------------------------------------------------------------
  // Recessed window with mullions, glass, sill and interior depth
  // ------------------------------------------------------------------
  const winCX = (WIN.x0 + WIN.x1) / 2;
  const winCY = (WIN.y0 + WIN.y1) / 2;
  // frame
  sBox(0.09, WIN.y1 - WIN.y0 + 0.16, 0.12, WIN.x0 - 0.045, winCY, HUT_FRONT + 0.03);
  sBox(0.09, WIN.y1 - WIN.y0 + 0.16, 0.12, WIN.x1 + 0.045, winCY, HUT_FRONT + 0.03);
  sBox(WIN.x1 - WIN.x0 + 0.18, 0.09, 0.12, winCX, WIN.y0 - 0.045, HUT_FRONT + 0.03);
  sBox(WIN.x1 - WIN.x0 + 0.18, 0.1, 0.16, winCX, WIN.y1 + 0.05, HUT_FRONT + 0.035);
  // mullions inside the recess
  sBox(0.055, WIN.y1 - WIN.y0, 0.06, winCX, winCY, HUT_FRONT + 0.26);
  sBox(WIN.x1 - WIN.x0, 0.05, 0.06, winCX, winCY, HUT_FRONT + 0.26);
  // thin glass behind the mullions, deep in the reveal
  {
    const glass = new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0);
    glass.translate(winCX, winCY, HUT_FRONT + 0.30);
    GLASS.push(glass);
    glassMat.side = THREE.DoubleSide;
  }
  // stone sill + snow crest
  sBox(WIN.x1 - WIN.x0 + 0.5, 0.12, 0.34, winCX, WIN.y0 - 0.1, HUT_FRONT + 0.09);
  snowBox(WIN.x1 - WIN.x0 + 0.34, 0.07, 0.26, winCX, WIN.y0 - 0.02, HUT_FRONT + 0.1);
  // open copper shutter on the left jamb
  cBox(0.08, WIN.y1 - WIN.y0 - 0.04, (WIN.y1 - WIN.y0) * 0.5, WIN.x0 - 0.45, winCY, HUT_FRONT - 0.12, 0.02, { ry: 0.65 });

  // Interior room shell (visible through window and ajar door)
  const ROOM = { x0: -6.7, x1: 2.7, z0: -9.55, z1: HUT_FRONT + 0.32, y0: FLOOR_Y, y1: 2.98 };
  tBox(ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0, 0.1, (ROOM.x0 + ROOM.x1) / 2, (ROOM.y0 + ROOM.y1) / 2, ROOM.z0, 0.02);
  tBox(0.1, ROOM.y1 - ROOM.y0, ROOM.z1 - ROOM.z0, ROOM.x0, (ROOM.y0 + ROOM.y1) / 2, (ROOM.z0 + ROOM.z1) / 2, 0.02);
  tBox(0.1, ROOM.y1 - ROOM.y0, ROOM.z1 - ROOM.z0, ROOM.x1, (ROOM.y0 + ROOM.y1) / 2, (ROOM.z0 + ROOM.z1) / 2, 0.02);
  // floor & ceiling
  tBox(ROOM.x1 - ROOM.x0, 0.1, ROOM.z1 - ROOM.z0, (ROOM.x0 + ROOM.x1) / 2, ROOM.y0 - 0.05, (ROOM.z0 + ROOM.z1) / 2, 0.02);
  tBox(ROOM.x1 - ROOM.x0, 0.1, ROOM.z1 - ROOM.z0, (ROOM.x0 + ROOM.x1) / 2, ROOM.y1 + 0.05, (ROOM.z0 + ROOM.z1) / 2, 0.02);

  // Interior back-wall gauge plaque (dedicated [0,1] plane, never on box UVs)
  {
    const gaugePlane = new THREE.PlaneGeometry(0.95, 0.95);
    const gaugeMat = new THREE.MeshStandardMaterial({
      map: libs.gaugeMap,
      roughness: 0.7,
      metalness: 0.05,
      emissive: '#3a2412',
      emissiveIntensity: 0.5
    });
    patchPBRMaterial(gaugeMat, { fogScale: 0.8 });
    const gaugeMesh = new THREE.Mesh(gaugePlane, gaugeMat);
    gaugeMesh.name = 'station-gauge';
    gaugeMesh.position.set(-3.6, 2.05, ROOM.z0 + 0.055);
    group.add(gaugeMesh);
    // brass rim
    push(C, arcTorus(0.5, 0.022, Math.PI * 2, 40, 8), -3.6, 2.05, ROOM.z0 + 0.05, null, { wear: 0.4, cavity: 0.2 });
  }

  // Interior desk, shelf, stove silhouettes
  tBox(2.6, 0.08, 0.72, -4.0, 1.12, -9.05, 0.02);
  tBox(0.08, 0.75, 0.66, -5.2, 0.77, -9.05, 0.02);
  tBox(0.08, 0.75, 0.66, -2.8, 0.77, -9.05, 0.02);
  tBox(0.7, 0.55, 0.5, -4.9, 1.42, -9.2, 0.02);
  tBox(1.3, 0.06, 0.34, 0.9, 2.0, -9.3, 0.02);
  for (const bx of [-0.3, 0.9, 2.0]) {
    tBox(0.06, 0.28, 0.3, bx, 2.16, -9.28, 0.015);
  }
  // little stove in the door-side corner
  sBox(0.8, 0.9, 0.6, 2.1, 0.86, -8.9, 0.05);
  push(S, new THREE.CylinderGeometry(0.09, 0.09, 2.1, 24), 2.1, 2.3, -8.9);
  {
    const stoveDoor = roundedBox(0.34, 0.26, 0.035, 0.015, 2);
    stoveDoor.translate(2.1, 0.9, -8.58);
    WARM.push(stoveDoor);
  }
  // desk lamp shade (warm optic inside an open cage)
  push(WARM, latheProfile([[0.02, 0], [0.16, 0.02], [0.17, 0.06], [0.05, 0.12]], 36), -4.75, 1.52, -9.1);
  push(S, new THREE.CylinderGeometry(0.015, 0.015, 1.5, 12), -4.75, 1.9, -9.1);

  // Hanging interior work lamp
  {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 20, 14),
      warmGlassMat
    );
    bulb.position.set(-3.65, 2.42, -8.9);
    bulb.name = 'interior-bulb';
    group.add(bulb);
    push(S, arcTorus(0.13, 0.012, Math.PI * 2, 32, 6), -3.65, 2.57, -8.9);
    push(S, new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), -3.65, 2.8, -8.9);
  }

  // ------------------------------------------------------------------
  // Door: recessed frame, ajar timber slab, hinges, handle
  // ------------------------------------------------------------------
  const doorCX = (DOOR.x0 + DOOR.x1) / 2;
  const doorW = DOOR.x1 - DOOR.x0;
  const doorH = DOOR.y1 - DOOR.y0;
  sBox(0.1, doorH + 0.14, 0.14, DOOR.x0 - 0.05, DOOR.y0 + doorH / 2, HUT_FRONT + 0.03);
  sBox(0.1, doorH + 0.14, 0.14, DOOR.x1 + 0.05, DOOR.y0 + doorH / 2, HUT_FRONT + 0.03);
  sBox(doorW + 0.24, 0.12, 0.16, doorCX, DOOR.y1 + 0.06, HUT_FRONT + 0.04);
  tBox(doorW + 0.1, 0.06, 0.3, doorCX, DOOR.y0 - 0.02, HUT_FRONT + 0.18, 0.01);
  {
    // Ajar door slab, hinged on its left jamb (pivot at x0, z inside reveal)
    const hinge = new THREE.Group();
    hinge.position.set(DOOR.x0 + 0.03, DOOR.y0, HUT_FRONT + 0.30);
    hinge.rotation.y = 0.5;
    const doorGeo = roundedBox(doorW - 0.05, doorH - 0.04, 0.07, 0.02, 2);
    paintPatina(doorGeo, { wear: 0.42, cavity: 0.32 });
    doorGeo.translate((doorW - 0.05) / 2, (doorH - 0.04) / 2, -0.035);
    const doorMesh = new THREE.Mesh(doorGeo, timberMat);
    doorMesh.castShadow = true;
    doorMesh.receiveShadow = true;
    hinge.add(doorMesh);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 16), steelMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(doorW - 0.22, doorH * 0.52, -0.09);
    hinge.add(handle);
    const hingeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 12), steelMat);
    hingeBar.rotation.z = Math.PI / 2;
    hingeBar.position.set(0.06, doorH * 0.82, -0.075);
    hinge.add(hingeBar);
    group.add(hinge);
    // warm light strip under the door
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(doorW - 0.3, 0.03),
      new THREE.MeshBasicMaterial({ color: '#ffbe7d', transparent: true, opacity: 0.65 })
    );
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(doorCX, deckTop + 0.005, -6.5);
    spill.name = 'door-light-spill';
    group.add(spill);
  }

  // Porch plaque above the door — dedicated [0,1] plane on a beveled frame
  cBox(1.62, 0.46, 0.06, doorCX, 3.32, HUT_FRONT - 0.02, 0.015);
  {
    const plaqueGeo = new THREE.PlaneGeometry(1.5, 0.375);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: libs.plaqueMap,
      roughness: 0.62,
      metalness: 0.1,
      emissive: '#16242a',
      emissiveIntensity: 0.35
    });
    patchPBRMaterial(plaqueMat, { fogScale: 0.9 });
    const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaque.name = 'station-plaque';
    plaque.position.set(doorCX, 3.32, HUT_FRONT + 0.015);
    group.add(plaque);
  }

  // ------------------------------------------------------------------
  // Roof: gabled timber slabs, snow layer, gable cheeks, purlins, chimney
  // ------------------------------------------------------------------
  const ROOF = {
    eaveY: 4.02,
    peakY: 6.5,
    eaveFrontZ: -6.15,
    eaveBackZ: -13.45,
    ridgeZ: -9.8,
    x0: -7.6,
    x1: 4.6
  };
  const roofWidth = ROOF.x1 - ROOF.x0;
  const roofCX = (ROOF.x0 + ROOF.x1) / 2;
  const slope = Math.atan2(ROOF.peakY - ROOF.eaveY, (ROOF.eaveFrontZ - ROOF.ridgeZ));
  const slopeLen = Math.hypot(ROOF.peakY - ROOF.eaveY, ROOF.eaveFrontZ - ROOF.ridgeZ) + 0.28;

  for (const side of [1, -1]) {
    const zMid = ROOF.ridgeZ + side * (ROOF.eaveFrontZ - ROOF.ridgeZ) * 0.5;
    const yMid = (ROOF.eaveY + ROOF.peakY) / 2;
    const rz = side * slope;
    const roofGeo = roundedBox(roofWidth, 0.17, slopeLen, 0.03, 2);
    paintPatina(roofGeo, { wear: 0.25, cavity: 0.35 });
    roofGeo.rotateX(rz);
    roofGeo.translate(roofCX, yMid, zMid);
    T.push(roofGeo);

    const snowGeo = roundedBox(roofWidth + 0.08, 0.09, slopeLen + 0.05, 0.045, 2);
    snowGeo.rotateX(rz);
    snowGeo.translate(roofCX, yMid + 0.13, zMid - side * 0.02);
    SN.push(snowGeo);

    // Eave purlins sized strictly to the roof span
    sBox(roofWidth + 0.1, 0.12, 0.14, roofCX, ROOF.eaveY - 0.06, side > 0 ? ROOF.eaveFrontZ + 0.04 : ROOF.eaveBackZ - 0.04);
  }
  // Ridge beam + snow crest
  tBox(roofWidth + 0.2, 0.16, 0.2, roofCX, ROOF.peakY + 0.02, ROOF.ridgeZ, 0.03);
  snowBox(roofWidth + 0.15, 0.1, 0.3, roofCX, ROOF.peakY + 0.12, ROOF.ridgeZ);

  // Gable cheeks (extruded triangle prisms)
  for (const gx of [ROOF.x0 + 0.09, ROOF.x1 - 0.09]) {
    const shape = new THREE.Shape();
    shape.moveTo(HUT_BACK, FLOOR_Y + 0.02);
    shape.lineTo(HUT_FRONT, FLOOR_Y + 0.02);
    shape.lineTo(ST.centerZ, ROOF.peakY - 0.05);
    shape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 4 });
    paintPatina(gGeo, { wear: 0.28, cavity: 0.32 });
    gGeo.rotateY(-Math.PI / 2);
    gGeo.translate(gx, 0, 0);
    T.push(gGeo);
  }

  // Chimney with copper hood, snow cap, and stovepipe
  {
    const chimX = -5.4;
    const chimZ = -8.7;
    tBox(1.05, 2.5, 1.0, chimX, 6.2, chimZ, 0.04);
    sBox(1.15, 0.16, 1.1, chimX, 7.5, chimZ, 0.03);
    push(C, latheProfile([[0.52, 0], [0.52, 0.18], [0.38, 0.42], [0.06, 0.52]], 40), chimX, 7.58, chimZ);
    snowBox(1.1, 0.1, 1.05, chimX, 7.52, chimZ);
    push(S, new THREE.CylinderGeometry(0.11, 0.11, 0.5, 20), chimX + 0.1, 8.12, chimZ - 0.05);
  }

  // Icicles under both eaves
  for (let i = 0; i < 14; i++) {
    const x = -6.9 + (i * 0.78 + (i % 3) * 0.17) % 10.9;
    const z = i % 2 === 0 ? ROOF.eaveFrontZ + 0.02 : ROOF.eaveBackZ - 0.02;
    const len = 0.18 + ((i * 37) % 11) * 0.045;
    const r = 0.028 + ((i * 13) % 7) * 0.004;
    const ico = latheProfile([[0.004, 0], [r, -0.06], [r * 0.55, -len * 0.6], [0.002, -len]], 24);
    ico.translate(x, ROOF.eaveY - 0.1, z);
    IC.push(ico);
  }

  // Wind vane at the ridge
  const vane = new THREE.Group();
  vane.name = 'wind-vane';
  vane.position.set(-2.2, ROOF.peakY + 0.35, ROOF.ridgeZ);
  {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 12), steelMat);
    post.position.y = 0.1;
    vane.add(post);
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-0.34, 0);
    arrowShape.lineTo(0.18, 0.09);
    arrowShape.lineTo(0.18, 0.02);
    arrowShape.lineTo(0.42, 0.02);
    arrowShape.lineTo(0.42, -0.02);
    arrowShape.lineTo(0.18, -0.02);
    arrowShape.lineTo(0.18, -0.09);
    arrowShape.closePath();
    const arrow = new THREE.Mesh(new THREE.ExtrudeGeometry(arrowShape, { depth: 0.02, bevelEnabled: false }), steelMat);
    arrow.position.y = 0.42;
    vane.add(arrow);
    const crossA = new THREE.Mesh(roundedBox(0.44, 0.015, 0.015, 0.006, 1), steelMat);
    crossA.position.y = 0.36;
    vane.add(crossA);
    const crossB = new THREE.Mesh(roundedBox(0.015, 0.015, 0.44, 0.006, 1), steelMat);
    crossB.position.y = 0.36;
    vane.add(crossB);
  }
  group.add(vane);

  // ------------------------------------------------------------------
  // Porch deck, steps, rails, porch lanterns
  // ------------------------------------------------------------------
  tBox(10.4, 0.18, 1.25, -1.55, deckTop - 0.09, -6.35, 0.03);
  for (const px of [-6.2, -2.0, 2.2, 3.1]) {
    tBox(0.16, deckTop, 0.16, px, deckTop / 2, -5.82, 0.02);
  }
  // steps down to snow
  tBox(2.1, 0.1, 0.38, 1.2, 0.26, -5.66, 0.015);
  tBox(2.3, 0.1, 0.4, 1.2, 0.14, -5.28, 0.015);
  // rails only at the outer ends so the door and plaque read cleanly
  for (const [rx0, rx1] of [[-6.5, -4.4], [2.5, 3.55]]) {
    const cx = (rx0 + rx1) / 2;
    const w = rx1 - rx0;
    tBox(w, 0.06, 0.08, cx, deckTop + 0.92, -5.9, 0.02);
    tBox(w, 0.04, 0.05, cx, deckTop + 0.5, -5.9, 0.015);
    for (let bx = rx0 + 0.18; bx <= rx1 - 0.1; bx += 0.24) {
      tBox(0.035, 0.92, 0.035, bx, deckTop + 0.46, -5.9, 0.01);
    }
  }
  // snow bank along the front of the porch (outside walkable pad)
  snowBox(9.8, 0.16, 0.32, -1.6, 0.08, -5.72, 0.07);

  // Porch lantern (right of the steps): open cage, warm optic
  const porchLampPos = new THREE.Vector3(3.05, 0.34, -5.9);
  {
    const lampG = new THREE.Group();
    lampG.name = 'porch-lantern';
    lampG.position.copy(porchLampPos);
    const stem = new THREE.Mesh(latheProfile([[0.09, 0], [0.07, 0.1], [0.045, 1.45], [0.07, 1.58], [0.02, 1.66]], 32), steelMat);
    lampG.add(stem);
    const cage = new THREE.Mesh(arcTorus(0.19, 0.015, Math.PI * 2, 36, 8), steelMat);
    cage.rotation.x = Math.PI / 2;
    cage.position.y = 1.74;
    lampG.add(cage);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 10), steelMat);
      post.position.set(Math.cos(a) * 0.17, 1.94, Math.sin(a) * 0.17);
      lampG.add(post);
    }
    const cap = new THREE.Mesh(latheProfile([[0.26, 0], [0.2, 0.05], [0.05, 0.18]], 36), copperMat);
    cap.position.y = 2.14;
    lampG.add(cap);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), warmGlassMat);
    bulb.position.y = 1.94;
    bulb.name = 'porch-bulb';
    lampG.add(bulb);
    group.add(lampG);
  }

  // ------------------------------------------------------------------
  // Observatory tower + copper dome + slit housing
  // ------------------------------------------------------------------
  const tower = new THREE.Group();
  tower.name = 'observatory-tower';
  const TX = 6.0;
  const TZ = -10.0;
  {
    const bodyProfile = [
      [2.78, 0.28], [2.72, 0.55], [2.66, 4.6], [2.6, 6.1], [2.66, 6.35], [2.6, 6.6]
    ];
    const bodyGeo = latheProfile(bodyProfile, 64);
    paintPatina(bodyGeo, { wear: 0.34, cavity: 0.34 });
    bodyGeo.translate(TX, 0, TZ);
    C.push(bodyGeo);

    // Riveted copper bands
    for (const [y, r] of [[1.15, 2.7], [3.55, 2.64], [5.55, 2.6]]) {
      const band = arcTorus(r, 0.045, Math.PI * 2, 64, 8);
      band.rotateX(Math.PI / 2);
      band.translate(TX, y, TZ);
      C.push(band);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const rivet = new THREE.SphereGeometry(0.026, 8, 6);
        rivet.translate(TX + Math.cos(a) * r, y, TZ + Math.sin(a) * r);
        C.push(rivet);
      }
    }

    // Recessed warm slit windows around the tower
    for (let i = 0; i < 4; i++) {
      const a = -0.45 + i * (Math.PI / 2);
      const wx = TX + Math.cos(a) * 2.62;
      const wz = TZ + Math.sin(a) * 2.62;
      sBox(0.5, 0.26, 0.08, wx, 4.35, wz, 0.01, { ry: -a + Math.PI / 2 });
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.16), warmGlassMat);
      slit.position.set(TX + Math.cos(a) * 2.585, 4.35, TZ + Math.sin(a) * 2.585);
      slit.rotation.y = -a + Math.PI / 2;
      group.add(slit);
    }

    // Dome
    const domePts = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 0.5;
      domePts.push([Math.cos(a) * 2.62, Math.sin(a) * 1.85]);
    }
    const domeGeo = latheProfile(domePts, 64);
    paintPatina(domeGeo, { wear: 0.32, cavity: 0.22 });
    domeGeo.translate(TX, 6.62, TZ);
    C.push(domeGeo);

    // Meridian ribs
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const t = (k / 12) * Math.PI * 0.5;
        const rr = 2.66 + 0.02;
        pts.push([TX + Math.cos(a) * Math.cos(t) * rr, 6.62 + Math.sin(t) * 1.87, TZ + Math.sin(a) * Math.cos(t) * rr]);
      }
      push(C, tubeAlong(pts, 0.028, 20, 8), 0, 0, 0, null, { wear: 0.4, cavity: 0.2 });
    }

    // Slit housing facing the deck (+Z): dark recess, two cover leaves, telescope hint
    const slitCenter = new THREE.Vector3(TX, 7.05, TZ + 2.0);
    const recess = new THREE.Mesh(roundedBox(0.62, 1.35, 0.5, 0.03, 2), new THREE.MeshStandardMaterial({
      color: '#0a0d10', roughness: 0.9, metalness: 0.2
    }));
    recess.position.copy(slitCenter);
    recess.rotation.x = -0.42;
    group.add(recess);
    const coverL = cBox(0.34, 1.5, 0.1, TX - 0.5, 7.02, TZ + 2.1, 0.02, { rx: -0.42, ry: 0.3 });
    const coverR = cBox(0.34, 1.5, 0.1, TX + 0.5, 7.02, TZ + 2.1, 0.02, { rx: -0.42, ry: -0.3 });
    void coverL; void coverR;
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.0, 28), steelMat);
    scope.position.set(TX, 7.12, TZ + 1.35);
    scope.rotation.x = Math.PI / 2 - 0.38;
    group.add(scope);
    const scopeRing = new THREE.Mesh(arcTorus(0.16, 0.02, Math.PI * 2, 32, 6), copperMat);
    scopeRing.position.set(TX, 7.42, TZ + 2.32);
    scopeRing.rotation.x = Math.PI / 2 - 0.38;
    group.add(scopeRing);

    // Catwalk on the front face with railing
    sBox(3.5, 0.08, 1.05, TX - 0.3, 5.42, TZ + 3.05, 0.01);
    for (const cx of [TX - 2.0, TX + 1.4]) {
      sBox(0.07, 1.0, 0.07, cx, 5.96, TZ + 3.5, 0.012);
    }
    sBox(3.6, 0.05, 0.06, TX - 0.3, 6.42, TZ + 3.5, 0.012);
    sBox(3.6, 0.04, 0.05, TX - 0.3, 6.02, TZ + 3.5, 0.01);
    for (let bx = TX - 2.0; bx <= TX + 1.4; bx += 0.3) {
      sBox(0.028, 0.98, 0.028, bx, 5.94, TZ + 3.5, 0.008);
    }
  }
  group.add(tower);

  // ------------------------------------------------------------------
  // Radio mast with beacon cage, cross-arms, dish, guys
  // ------------------------------------------------------------------
  const mast = new THREE.Group();
  mast.name = 'radio-mast';
  const MX = ST.mastX;
  const MZ = ST.mastZ;
  const MH = ST.mastH;
  {
    const mastGeo = latheProfile([
      [0.3, 0], [0.24, 0.5], [0.15, MH * 0.55], [0.1, MH * 0.9], [0.075, MH]
    ], 32);
    mastGeo.translate(MX, 0, MZ);
    paintPatina(mastGeo, { wear: 0.38, cavity: 0.3 });
    S.push(mastGeo);

    // Base plate & bolts
    cBox(1.15, 0.16, 1.15, MX, 0.08, MZ, 0.03);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bolt = new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10);
      bolt.translate(MX + Math.cos(a) * 0.46, 0.2, MZ + Math.sin(a) * 0.46);
      S.push(bolt);
    }

    // Cross-arms with insulators and short antenna rods
    for (const [ay, armW] of [[MH * 0.58, 2.4], [MH * 0.78, 1.8]]) {
      sBox(armW, 0.1, 0.12, MX, ay, MZ, 0.02);
      for (const sx of [-1, 1]) {
        const ins = latheProfile([[0.045, 0], [0.085, 0.06], [0.05, 0.14], [0.07, 0.2], [0.02, 0.26]], 32);
        ins.translate(MX + sx * armW * 0.42, ay + 0.08, MZ);
        C.push(ins);
        const rod = new THREE.CylinderGeometry(0.012, 0.012, 1.15, 10);
        rod.rotateZ(Math.PI / 2);
        rod.translate(MX + sx * (armW * 0.42 + 0.6), ay + 0.3, MZ);
        S.push(rod);
      }
    }

    // Parabolic dish on a bracket, angled skyward
    const dishPts = [];
    for (let i = 0; i <= 10; i++) {
      const rr = (i / 10) * 0.92;
      dishPts.push([rr, (rr * rr) * 0.28]);
    }
    const dishGeo = latheProfile(dishPts, 48);
    paintPatina(dishGeo, { wear: 0.3, cavity: 0.25 });
    dishGeo.rotateX(-1.05);
    dishGeo.translate(MX + 0.55, MH * 0.42, MZ + 0.55);
    S.push(dishGeo);
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 12), steelMat);
    feed.position.set(MX + 0.55, MH * 0.42 + 0.28, MZ + 0.86);
    feed.rotation.x = 0.55;
    group.add(feed);

    // Guy cables to ground anchors and signal cable to the dome
    const top = [MX, MH - 0.25, MZ];
    const anchors = [
      [MX - 4.2, 0.05, MZ + 3.1],
      [MX + 4.6, 0.05, MZ + 1.4],
      [MX - 1.2, 0.05, MZ - 4.4]
    ];
    for (const a of anchors) {
      push(S, catenaryTube(top, a, 0.55, 0.018, 30, 8), 0, 0, 0, null, { wear: 0.3, cavity: 0.2 });
      sBox(0.18, 0.32, 0.18, a[0], 0.16, a[2], 0.02);
      // turnbuckle
      const tb = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 32);
      tb.translate(a[0], 0.5, a[2]);
      S.push(tb);
    }
    push(S, catenaryTube([MX, MH * 0.72, MZ], [TX - 1.4, 6.35, TZ + 0.6], 0.35, 0.016, 26, 8), 0, 0, 0, null, { wear: 0.28, cavity: 0.2 });

    // Beacon cage, exposed red optic inside
    const beaconY = MH + 0.12;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const post = new THREE.CylinderGeometry(0.012, 0.012, 0.52, 32);
      post.translate(MX + Math.cos(a) * 0.17, beaconY + 0.24, MZ + Math.sin(a) * 0.17);
      S.push(post);
    }
    for (const ry of [0.06, 0.46]) {
      const ring = arcTorus(0.17, 0.012, Math.PI * 2, 32, 6);
      ring.rotateX(Math.PI / 2);
      ring.translate(MX, beaconY + ry, MZ);
      S.push(ring);
    }
    const cap = latheProfile([[0.24, 0], [0.18, 0.04], [0.04, 0.14]], 32);
    cap.translate(MX, beaconY + 0.52, MZ);
    S.push(cap);
    const beaconGeo = new THREE.SphereGeometry(0.085, 20, 14);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#3a0a06',
      emissive: '#ff2f24',
      emissiveIntensity: 8,
      roughness: 0.4
    });
    patchPBRMaterial(beaconMat, { fogScale: 0.8 });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.name = 'mast-beacon';
    beacon.position.set(MX, beaconY + 0.3, MZ);
    group.add(beacon);
    mast.userData.beaconMat = beaconMat;
  }
  group.add(mast);

  // Glow sprites for all exposed optics (sprites are not Meshes -> not audited as signage)
  const spriteGlow = (color, scale, x, y, z, opacity) => {
    const mat = new THREE.SpriteMaterial({
      map: libs.glowMap,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(scale);
    group.add(sp);
    return sp;
  };
  spriteGlow('#ffb066', 1.6, 3.05, 2.28, -5.9, 0.55);
  spriteGlow('#ffb066', 0.9, -3.65, 2.42, -8.9, 0.5);
  const beaconSprite = spriteGlow('#ff3324', 2.8, MX, MH + 0.42, MZ, 0.6);

  // ------------------------------------------------------------------
  // Searchlight on the catwalk
  // ------------------------------------------------------------------
  const search = { group: new THREE.Group(), spot: null, target: null, lens: null, beam: null, dir: new THREE.Vector3(0, 0.25, 1).normalize() };
  {
    const sg = search.group;
    sg.name = 'searchlight';
    sg.position.set(TX - 0.3, 5.62, TZ + 3.0);

    const yoke = new THREE.Group();
    const drum = new THREE.Mesh(latheProfile([[0.22, -0.34], [0.26, -0.3], [0.3, 0], [0.26, 0.3], [0.22, 0.34]], 48), steelMat);
    drum.rotation.x = Math.PI / 2;
    yoke.add(drum);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.26, 40), new THREE.MeshStandardMaterial({
      color: '#fff3d8',
      emissive: '#ffd9a0',
      emissiveIntensity: 6,
      roughness: 0.2
    }));
    lens.position.z = 0.35;
    yoke.add(lens);
    search.lens = lens;
    sg.add(yoke);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 16), steelMat);
    stem.position.y = -0.35;
    sg.add(stem);
    group.add(sg);

    search.yoke = yoke;

    const target = new THREE.Object3D();
    target.position.set(0, 2.0, 40);
    group.add(target);
    const spot = new THREE.SpotLight('#ffd9a6', 900, 130, 0.16, 0.65, 1.6);
    spot.position.set(TX - 0.3, 5.62, TZ + 3.0);
    spot.target = target;
    spot.castShadow = false;
    group.add(spot);
    search.spot = spot;
    search.target = target;

    // Subtle volumetric cone, apex at the housing
    const beamGeo = new THREE.ConeGeometry(3.1, 34, 36, 1, true);
    beamGeo.translate(0, -17, 0);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#ffe2b0') },
        uOpacity: { value: 0.05 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          float axial = smoothstep(0.02, 0.3, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
          float a = uOpacity * axial * (0.3 + 0.7 * edge);
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.copy(sg.position);
    beam.frustumCulled = false;
    group.add(beam);
    search.beam = beam;
  }

  // Practical lights (kept to 3 point lights + searchlight)
  const porchLight = new THREE.PointLight('#ffb066', 34, 22, 2);
  porchLight.position.set(3.05, 2.35, -5.85);
  group.add(porchLight);

  const interiorLight = new THREE.PointLight('#ffb877', 12, 8.5, 2);
  interiorLight.position.set(-3.65, 2.4, -8.9);
  group.add(interiorLight);

  // Fog-breathing chimney smoke (5 soft sprites rising; cheap and alive)
  const smokeSprites = [];
  const smokeMat = new THREE.SpriteMaterial({
    map: libs.glowMap,
    color: '#8e9ca6',
    transparent: true,
    depthWrite: false,
    opacity: 0.055
  });
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Sprite(smokeMat.clone());
    sp.scale.setScalar(0.9);
    sp.position.set(-5.4, 8.3, -8.7);
    group.add(sp);
    smokeSprites.push(sp);
  }

  // ------------------------------------------------------------------
  // Merge static geometry per material
  // ------------------------------------------------------------------
  const mergeInto = (list, mat, name, castShadow = true) => {
    if (!list.length) return null;
    const geo = mergeGeos(list);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  mergeInto(T, timberMat, 'station-timber');
  mergeInto(S, steelMat, 'station-steel');
  mergeInto(C, copperMat, 'station-copper');
  mergeInto(K, stoneMat, 'station-plinth');
  mergeInto(SN, snowMat, 'station-snow');
  mergeInto(IC, iceMat, 'station-icicles', false);
  mergeInto(WARM, warmGlassMat, 'station-warm-optics', false);

  const glassGroup = new THREE.Group();
  glassGroup.name = 'station-glass';
  for (const g of GLASS) {
    const m = new THREE.Mesh(g, glassMat);
    m.name = 'station-window-glass';
    glassGroup.add(m);
  }
  group.add(glassGroup);

  // Surface tags for impact foley
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.startsWith('station-snow')) o.userData.surface = 'snow';
    else if (o.name.includes('timber')) o.userData.surface = 'wood';
    else if (o.name.includes('ice')) o.userData.surface = 'ice';
    else if (o.name.includes('glass')) o.userData.surface = 'glass';
    else o.userData.surface = 'metal';
  });

  // Deterministic animation: lamp flicker, beacon blink, vane, searchlight, smoke
  function updateStation(t, gust = 0.4) {
    const flicker = 1 + 0.055 * Math.sin(t * 7.1) + 0.035 * Math.sin(t * 13.7 + 0.8);
    porchLight.intensity = 34 * flicker;
    warmGlassMat.emissiveIntensity = 5.2 * (0.94 + 0.06 * Math.sin(t * 6.3));
    interiorLight.intensity = 12 * (1 + 0.04 * Math.sin(t * 5.2 + 2.1));

    // Beacon: 1.5 s period, short bright pulse
    const phase = ((t % 1.5) + 1.5) % 1.5;
    const pulse = phase < 0.16 ? Math.sin((phase / 0.16) * Math.PI) : 0;
    mast.userData.beaconMat.emissiveIntensity = 1.5 + pulse * 12;
    beaconSprite.material.opacity = 0.12 + pulse * 0.85;
    beaconSprite.scale.setScalar(2.2 + pulse * 2.2);

    // Wind vane swings with gust
    vane.rotation.y = Math.sin(t * 0.37 + 1.2) * 0.6 + gust * 0.5;

    // Searchlight sweep across the ice field
    const sweep = Math.sin(t * 0.16) * 0.72;
    const tx = Math.sin(sweep) * 34;
    const tz = 26 + Math.cos(sweep) * 20;
    search.target.position.set(tx, 1.2 + Math.sin(t * 0.21) * 0.8, tz);
    search.spot.target.updateMatrixWorld();

    const dir = new THREE.Vector3().subVectors(search.target.position, search.group.position).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    search.yoke.quaternion.copy(q);
    search.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    search.beam.position.copy(search.group.position);
    search.beam.material.uniforms.uOpacity.value = 0.03 + gust * 0.035;

    // Chimney smoke
    for (let i = 0; i < smokeSprites.length; i++) {
      const ph = ((t * 0.09 + i / smokeSprites.length) % 1);
      const sp = smokeSprites[i];
      sp.position.set(
        -5.4 + Math.sin(t * 0.4 + i * 2.1) * 0.5 + ph * 1.6,
        8.2 + ph * 4.4,
        -8.7 + Math.cos(t * 0.33 + i * 1.3) * 0.4 + ph * 0.8
      );
      sp.scale.setScalar(0.7 + ph * 2.2);
      sp.material.opacity = 0.075 * Math.sin(ph * Math.PI) * (1 - ph);
    }
  }

  // Landmark boxes for QA LOS
  function landmarkTargets() {
    const box = (obj) => {
      const b = new THREE.Box3().setFromObject(obj);
      return {
        min: [b.min.x, b.min.y, b.min.z],
        max: [b.max.x, b.max.y, b.max.z],
        center: [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2]
      };
    };
    return {
      observatoryDome: {
        min: [TX - 2.7, 6.6, TZ - 2.7],
        max: [TX + 2.7, 8.5, TZ + 2.7],
        center: [TX, 7.4, TZ]
      },
      radioMast: box(mast)
    };
  }

  return {
    group,
    updateStation,
    landmarkTargets,
    search,
    porchLight,
    interiorLight,
    mastTop: new THREE.Vector3(MX, MH, MZ),
    towerCenter: new THREE.Vector3(TX, 6.6, TZ)
  };
}
