import * as THREE from 'three';
import {
  WORLD, HARP_DEFS, cablePoint, gondolaPose, clamp
} from '../core/layout.js';
import { ATMOSPHERE_UNIFORMS, patchPBRMaterial, createThinGlassMaterial } from '../core/atmosphere.js';
import {
  roundedBox, latheProfile, archRib, catenaryTube, mergeGeos, paintPatina
} from '../craft/geo.js';
import { buildOpenCageLantern } from './station.js';

/**
 * Build the overhead spoked iron bullwheel headframe, guide sheaves,
 * catenary steel haul/track cables, gorge pylon, and docking cradle + brake-clutch.
 */
function buildBullwheelAndCableway(larchMat, ironMat, masonryMat) {
  const group = new THREE.Group();
  group.name = 'bullwheel-cableway-rig';

  const frameWood = [];
  const frameIron = [];

  // Headframe A-frame bents anchored cleanly into front abutment (z = -3.8) and deck posts (z = 0.25)
  for (const sx of [-2.05, 2.05]) {
    const pRear = new THREE.Vector3(sx, 0.0, -3.7);
    const pFront = new THREE.Vector3(sx, 0.0, 0.25);
    const pTop = new THREE.Vector3(sx * 0.72, 4.75, -1.95);
    const pSheave = new THREE.Vector3(sx * 0.45, 4.35, WORLD.SHEAVE_Z);

    const addStrut = (a, b, w = 0.24) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const strut = roundedBox(w, w, len, 0.02, 2);
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
      strut.applyQuaternion(q);
      strut.translate(mid.x, mid.y, mid.z);
      paintPatina(strut, { wear: 0.38, cavity: 0.3 });
      frameWood.push(strut);
    };

    addStrut(pRear, pTop, 0.26);
    addStrut(pFront, pTop, 0.24);
    addStrut(pTop, pSheave, 0.22);
    addStrut(pFront, pSheave, 0.20);

    // Iron base anchor shoes bolted flush to deck
    for (const baseP of [pRear, pFront]) {
      const shoe = roundedBox(0.38, 0.14, 0.38, 0.02, 2);
      shoe.translate(baseP.x, 0.05, baseP.z);
      paintPatina(shoe, { wear: 0.4, cavity: 0.35 });
      frameIron.push(shoe);
    }
  }

  // Crossbeams supporting bullwheel axle & front guide sheaves
  const axleBeam = roundedBox(3.45, 0.28, 0.34, 0.025, 2);
  axleBeam.translate(0, 4.82, -2.05);
  paintPatina(axleBeam, { wear: 0.4, cavity: 0.28 });
  frameWood.push(axleBeam);

  const sheaveBeam = roundedBox(2.35, 0.24, 0.28, 0.02, 2);
  sheaveBeam.translate(0, 4.35, WORLD.SHEAVE_Z);
  paintPatina(sheaveBeam, { wear: 0.4, cavity: 0.28 });
  frameWood.push(sheaveBeam);

  // Twin front guide sheaves (36 segs) at x = ±0.62, y = 4.35, z = 1.85
  const sheaves = [];
  for (const sx of [-WORLD.SHEAVE_HALF_X, WORLD.SHEAVE_HALF_X]) {
    const shGroup = new THREE.Group();
    shGroup.position.set(sx, WORLD.SHEAVE_Y, WORLD.SHEAVE_Z);
    const wheelGeo = latheProfile([
      [0.06, -0.05], [0.36, -0.05], [0.36, -0.025], [0.28, 0.0],
      [0.36, 0.025], [0.36, 0.05], [0.06, 0.05]
    ], 36);
    wheelGeo.rotateZ(Math.PI * 0.5);
    paintPatina(wheelGeo, { wear: 0.55, cavity: 0.25 });
    const shMesh = new THREE.Mesh(wheelGeo, ironMat);
    shMesh.castShadow = true;
    shGroup.add(shMesh);
    group.add(shGroup);
    sheaves.push(shGroup);
  }

  // Main Spoked Iron Bullwheel (48-seg grooved rim + 8 tapered spokes + pillow blocks)
  const bullwheelGroup = new THREE.Group();
  bullwheelGroup.name = 'spoked-iron-bullwheel';
  bullwheelGroup.position.set(...WORLD.BULLWHEEL_POS);
  const bwParts = [];
  const R = WORLD.BULLWHEEL_R;
  const rim = latheProfile([
    [R - 0.12, -0.10], [R, -0.10], [R, -0.04], [R - 0.08, 0.0],
    [R, 0.04], [R, 0.10], [R - 0.12, 0.10], [R - 0.12, -0.10]
  ], 48);
  rim.rotateZ(Math.PI * 0.5); // Rotate so wheel spins in YZ plane (facing sideways, visible from ridge & deck!)
  paintPatina(rim, { wear: 0.62, cavity: 0.25 });
  bwParts.push(rim);

  const hub = latheProfile([
    [0.0, -0.18], [0.24, -0.18], [0.26, -0.10], [0.26, 0.10], [0.24, 0.18], [0.0, 0.18]
  ], 36);
  hub.rotateZ(Math.PI * 0.5);
  paintPatina(hub, { wear: 0.45, cavity: 0.35 });
  bwParts.push(hub);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = roundedBox(0.08, R - 0.16, 0.065, 0.012, 2);
    sp.translate(0, (R - 0.16) * 0.5 + 0.12, 0);
    sp.rotateX(a);
    paintPatina(sp, { wear: 0.48, cavity: 0.28 });
    bwParts.push(sp);
  }
  const bullwheelMesh = new THREE.Mesh(mergeGeos(bwParts), ironMat);
  bullwheelMesh.castShadow = true;
  bullwheelGroup.add(bullwheelMesh);
  group.add(bullwheelGroup);

  // Pillow-block axle housings
  for (const px of [-0.34, 0.34]) {
    const pb = roundedBox(0.16, 0.26, 0.36, 0.02, 2);
    pb.translate(px, WORLD.BULLWHEEL_POS[1], WORLD.BULLWHEEL_POS[2]);
    paintPatina(pb, { wear: 0.4, cavity: 0.35 });
    frameIron.push(pb);
  }

  // Catenary Steel Track & Haul Cables (back anchor -> high over gable ridge -> sheaves -> gorge pylon)
  for (const cx of [-WORLD.SHEAVE_HALF_X, 0.0, WORLD.SHEAVE_HALF_X]) {
    const rad = cx === 0 ? 0.022 : 0.028;
    // Upper rear span clearing gable peak (y = 5.25 at z = -7.4) down to rear masonry anchor
    const rearSlope = catenaryTube(
      [cx, 2.35, -12.1],
      [cx, 5.26, -7.4],
      0.06, rad, 14, 8
    );
    paintPatina(rearSlope, { wear: 0.5, cavity: 0.2 });
    frameIron.push(rearSlope);

    const roofToHeadframe = catenaryTube(
      [cx, 5.26, -7.4],
      [cx, WORLD.SHEAVE_Y, WORLD.SHEAVE_Z],
      0.04, rad, 14, 8
    );
    paintPatina(roofToHeadframe, { wear: 0.5, cavity: 0.2 });
    frameIron.push(roofToHeadframe);

    // Main gorge catenary span from sheave (u=0) to distant valley pylon (u=1)
    const gorgeSpan = catenaryTube(
      [cx, WORLD.SHEAVE_Y, WORLD.SHEAVE_Z],
      [cx, WORLD.GONDOLA_FAR_Y, WORLD.GONDOLA_FAR_Z],
      WORLD.CABLE_SAG, rad, 44, 8
    );
    paintPatina(gorgeSpan, { wear: 0.5, cavity: 0.2 });
    frameIron.push(gorgeSpan);
  }

  // Distant Lower Gorge Steel & Stone Pylon at (0, -22.5, 74)
  const pylonBase = roundedBox(3.4, 14.0, 3.4, 0.08, 2);
  pylonBase.translate(0, -29.8, WORLD.GONDOLA_FAR_Z);
  paintPatina(pylonBase, { wear: 0.3, cavity: 0.4 });
  const pylonMesh = new THREE.Mesh(pylonBase, masonryMat);
  group.add(pylonMesh);

  const pylonHead = roundedBox(2.2, 2.2, 0.6, 0.04, 2);
  pylonHead.translate(0, WORLD.GONDOLA_FAR_Y - 0.8, WORLD.GONDOLA_FAR_Z);
  frameIron.push(pylonHead);

  // Docking Cradle Bumper Jaws integrated directly onto front railing end-posts (x = ±1.65, z = 2.52)
  for (const side of [-1, 1]) {
    const jawPost = roundedBox(0.20, 0.86, 0.22, 0.02, 2);
    jawPost.translate(side * 1.66, 0.18, 2.50);
    paintPatina(jawPost, { wear: 0.45, cavity: 0.3 });
    frameIron.push(jawPost);

    const jaw = roundedBox(0.24, 0.34, 0.56, 0.03, 2);
    jaw.rotateY(side * -0.14);
    jaw.translate(side * 1.58, 0.34, 2.54);
    paintPatina(jaw, { wear: 0.55, cavity: 0.25 });
    frameIron.push(jaw);
  }

  // Brake-Clutch Pedestal at (2.15, 0.0, 1.45)
  const ped = latheProfile([
    [0.0, 0.0], [0.28, 0.0], [0.24, 0.14], [0.16, 0.22],
    [0.14, 0.92], [0.22, 0.98], [0.22, 1.06], [0.0, 1.06]
  ], 32);
  ped.translate(...WORLD.BRAKE_POS);
  paintPatina(ped, { wear: 0.45, cavity: 0.35 });
  frameIron.push(ped);

  const hfWoodMesh = new THREE.Mesh(mergeGeos(frameWood), larchMat);
  hfWoodMesh.name = 'headframe-timber';
  hfWoodMesh.castShadow = true;
  hfWoodMesh.receiveShadow = true;
  group.add(hfWoodMesh);

  const hfIronMesh = new THREE.Mesh(mergeGeos(frameIron), ironMat);
  hfIronMesh.name = 'cableway-iron-cables';
  hfIronMesh.castShadow = true;
  hfIronMesh.receiveShadow = true;
  group.add(hfIronMesh);

  // Articulated Brake-Clutch Lever Arm + Resonance Indicator Bulb
  const brakeLeverPivot = new THREE.Group();
  brakeLeverPivot.position.set(WORLD.BRAKE_POS[0], 1.04, WORLD.BRAKE_POS[2]);
  const armGeo = roundedBox(0.06, 0.68, 0.08, 0.015, 2);
  armGeo.translate(0, 0.32, 0);
  paintPatina(armGeo, { wear: 0.6, cavity: 0.2 });
  const gripGeo = latheProfile([[0.0, 0], [0.045, 0], [0.052, 0.08], [0.042, 0.18], [0.0, 0.20]], 32);
  gripGeo.rotateZ(Math.PI * 0.5);
  gripGeo.translate(0.1, 0.64, 0);
  const leverMesh = new THREE.Mesh(mergeGeos([armGeo, gripGeo]), ironMat);
  leverMesh.castShadow = true;
  brakeLeverPivot.add(leverMesh);
  group.add(brakeLeverPivot);

  const brakeLampMat = new THREE.MeshStandardMaterial({
    color: '#9db4d8',
    emissive: '#3e62a0',
    emissiveIntensity: 1.2,
    roughness: 0.25
  });
  patchPBRMaterial(brakeLampMat, { fogScale: 0.5 });
  const brakeLampCage = buildOpenCageLantern(ironMat, 0.62);
  brakeLampCage.group.position.set(WORLD.BRAKE_POS[0], 1.14, WORLD.BRAKE_POS[2] - 0.16);
  group.add(brakeLampCage.group);
  // Couple lantern bulb material to brake state
  const brakeBulbMat = brakeLampCage.bulbMat;
  void brakeLampMat;

  return { group, bullwheelGroup, sheaves, brakeLeverPivot, brakeLampMat: brakeBulbMat };
}

/**
 * Suspended timber-and-slate valley gondola cabin riding along the catenary cable.
 */
function buildValleyGondola(larchMat, slateMat, ironMat, copperMat, glassMat) {
  const root = new THREE.Group();
  root.name = 'valley-gondola-assembly';

  const ironParts = [];
  const woodParts = [];

  const dockCableY = cablePoint(0.0243, 0)[1]; // ~4.11m hanger drop
  const hangerDrop = dockCableY;

  // 4-wheel carriage bogie riding on the track cables at local y = 0
  const carriageBar = roundedBox(1.42, 0.16, 0.95, 0.025, 2);
  carriageBar.translate(0, 0.04, 0);
  paintPatina(carriageBar, { wear: 0.5, cavity: 0.3 });
  ironParts.push(carriageBar);

  for (const sx of [-WORLD.SHEAVE_HALF_X, WORLD.SHEAVE_HALF_X]) {
    for (const sz of [-0.34, 0.34]) {
      const wheel = latheProfile([
        [0.03, -0.04], [0.15, -0.04], [0.15, -0.02], [0.11, 0],
        [0.15, 0.02], [0.15, 0.04], [0.03, 0.04]
      ], 32);
      wheel.rotateZ(Math.PI * 0.5);
      wheel.translate(sx, 0.0, sz);
      paintPatina(wheel, { wear: 0.6, cavity: 0.2 });
      ironParts.push(wheel);
    }
  }

  // Steel swan-neck suspension arm curving behind/side so cabin interior stays clear
  const hangerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0, -0.65, 0.55),
    new THREE.Vector3(0, -1.35, 0.95),
    new THREE.Vector3(0, -hangerDrop + 2.32, 0.15),
    new THREE.Vector3(0, -hangerDrop + 2.18, 0)
  ]);
  const armGeo = new THREE.TubeGeometry(hangerCurve, 28, 0.065, 12, false);
  paintPatina(armGeo, { wear: 0.45, cavity: 0.3 });
  ironParts.push(armGeo);

  // Cabin floor local Y = -hangerDrop
  const fY = -hangerDrop;
  const cabW = 1.92;
  const cabD = 2.04;
  const cabH = 2.18;

  // Gondola floor & skirt
  const floor = roundedBox(cabW, 0.12, cabD, 0.025, 2);
  floor.translate(0, fY + 0.04, 0);
  paintPatina(floor, { wear: 0.4, cavity: 0.3 });
  woodParts.push(floor);

  // Corner posts (beveled larch)
  for (const px of [-cabW * 0.5 + 0.09, cabW * 0.5 - 0.09]) {
    for (const pz of [-cabD * 0.5 + 0.09, cabD * 0.5 - 0.09]) {
      const post = roundedBox(0.14, cabH, 0.14, 0.02, 2);
      post.translate(px, fY + cabH * 0.5, pz);
      paintPatina(post, { wear: 0.45, cavity: 0.25 });
      woodParts.push(post);
    }
  }

  // Waist panels (lower 0.92m solid, upper 1.15m recessed window bays)
  for (const side of [-1, 1]) {
    const sideLower = roundedBox(0.18, 0.92, cabD - 0.24, 0.02, 2);
    sideLower.translate(side * (cabW * 0.5 - 0.09), fY + 0.48, 0);
    paintPatina(sideLower, { wear: 0.38, cavity: 0.28 });
    woodParts.push(sideLower);

    const sideTop = roundedBox(0.18, 0.22, cabD - 0.24, 0.02, 2);
    sideTop.translate(side * (cabW * 0.5 - 0.09), fY + cabH - 0.11, 0);
    paintPatina(sideTop, { wear: 0.38, cavity: 0.28 });
    woodParts.push(sideTop);

    // Mullions & recessed thin-Fresnel glass on side bays
    const mVert = roundedBox(0.05, 1.05, 0.05, 0.01, 1);
    mVert.translate(side * (cabW * 0.5 - 0.09), fY + 1.46, 0);
    woodParts.push(mVert);

    const gPane = new THREE.Mesh(new THREE.PlaneGeometry(cabD - 0.34, 1.04), glassMat);
    gPane.rotation.y = Math.PI * 0.5;
    gPane.position.set(side * (cabW * 0.5 - 0.09), fY + 1.46, 0);
    root.add(gPane);
  }

  // Gorge-facing front wall (+Z) with recessed window + Rear boarding half-gate (-Z facing dock)
  const frontLower = roundedBox(cabW - 0.24, 0.92, 0.18, 0.02, 2);
  frontLower.translate(0, fY + 0.48, cabD * 0.5 - 0.09);
  paintPatina(frontLower, { wear: 0.4, cavity: 0.28 });
  woodParts.push(frontLower);

  const frontTop = roundedBox(cabW - 0.24, 0.22, 0.18, 0.02, 2);
  frontTop.translate(0, fY + cabH - 0.11, cabD * 0.5 - 0.09);
  woodParts.push(frontTop);

  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(cabW - 0.34, 1.04), glassMat);
  frontGlass.position.set(0, fY + 1.46, cabD * 0.5 - 0.09);
  root.add(frontGlass);

  // Rear boarding bay (-Z) open doorway with wooden bench & supply crate inside
  const bench = roundedBox(0.42, 0.44, cabD - 0.48, 0.02, 2);
  bench.translate(-0.58, fY + 0.26, 0);
  paintPatina(bench, { wear: 0.45, cavity: 0.25 });
  woodParts.push(bench);

  const crate = roundedBox(0.48, 0.42, 0.48, 0.02, 2);
  crate.translate(0.52, fY + 0.28, 0.35);
  paintPatina(crate, { wear: 0.4, cavity: 0.3 });
  woodParts.push(crate);

  // Split-slate hipped gondola roof (32-seg lathe pyramid/cap + copper finial)
  const roofGeo = latheProfile([
    [1.48, 0.0], [1.48, 0.08], [0.85, 0.34], [0.22, 0.54], [0.0, 0.56]
  ], 4); // 4-sided hipped slate cap with beveled overhang!
  roofGeo.rotateY(Math.PI * 0.25);
  roofGeo.translate(0, fY + cabH - 0.04, 0);
  paintPatina(roofGeo, { wear: 0.4, cavity: 0.3 });
  const roofMesh = new THREE.Mesh(roofGeo, slateMat);
  roofMesh.castShadow = true;
  root.add(roofMesh);

  const finial = latheProfile([
    [0.0, 0], [0.14, 0.02], [0.07, 0.12], [0.09, 0.22], [0.0, 0.30]
  ], 32);
  finial.translate(0, fY + cabH + 0.50, 0);
  const finialMesh = new THREE.Mesh(finial, copperMat);
  root.add(finialMesh);

  const gIron = new THREE.Mesh(mergeGeos(ironParts), ironMat);
  gIron.name = 'gondola-carriage-iron';
  gIron.castShadow = true;
  root.add(gIron);

  const gWood = new THREE.Mesh(mergeGeos(woodParts), larchMat);
  gWood.name = 'gondola-timber-body';
  gWood.castShadow = true;
  gWood.receiveShadow = true;
  root.add(gWood);

  // Warm open-cage oil lantern hanging inside the gondola ceiling
  const cabinLamp = buildOpenCageLantern(ironMat, 0.85);
  cabinLamp.group.position.set(0, fY + cabH - 0.28, 0.2);
  root.add(cabinLamp.group);

  const cabinLight = new THREE.PointLight('#ff9c42', 11.0, 12.0, 1.7);
  cabinLight.position.set(0, fY + 1.55, 0.2);
  root.add(cabinLight);

  return { group: root, cabinLight, cabinLamp };
}

/**
 * Three tall vertical copper-and-slate Aeolian Wind-Harp Frames along the ridge.
 * Features vibrating vertex-shader taut strings, Canvas2D resonance gauge, and tuning lever.
 */
function buildAeolianHarps(libs, copperMat, slateMat, ironMat) {
  const harps = [];

  for (const def of HARP_DEFS) {
    const root = new THREE.Group();
    root.name = `aeolian-harp-${def.id}`;
    root.position.set(def.x, def.y, def.z);
    root.rotation.y = def.yaw;

    const slateParts = [];
    const copperParts = [];
    const ironParts = [];

    // Grounded stepped slate plinth (sinks -0.35m into granite so zero floating on slopes)
    const baseSub = roundedBox(1.22, 0.52, 0.92, 0.04, 2);
    baseSub.translate(0, -0.09, 0);
    paintPatina(baseSub, { wear: 0.35, cavity: 0.4 });
    slateParts.push(baseSub);

    const baseCap = roundedBox(1.06, 0.14, 0.78, 0.025, 2);
    baseCap.translate(0, 0.22, 0);
    paintPatina(baseCap, { wear: 0.5, cavity: 0.25 });
    slateParts.push(baseCap);

    // Lower copper resonator soundbox with recessed acoustic slot
    const soundbox = roundedBox(0.86, 0.42, 0.36, 0.03, 2);
    soundbox.translate(0, 0.48, 0);
    paintPatina(soundbox, { wear: 0.48, cavity: 0.3 });
    copperParts.push(soundbox);

    // Twin vertical sculpted verdigris-copper upright stanchions (32-seg lathe)
    for (const sx of [-0.39, 0.39]) {
      const col = latheProfile([
        [0.09, 0.26], [0.09, 0.42], [0.068, 0.48], [0.056, 1.65],
        [0.048, 2.55], [0.072, 2.66], [0.0, 2.74]
      ], 32);
      col.translate(sx, 0, 0);
      paintPatina(col, { wear: 0.52, cavity: 0.28, aniso: 0.8 });
      copperParts.push(col);
    }

    // Upper curved copper crown arch (32-seg archRib) + finial crest
    const crown = archRib(0.88, 0.44, 0.11, 0.14, 32);
    crown.translate(0, 2.58, 0);
    paintPatina(crown, { wear: 0.55, cavity: 0.25 });
    copperParts.push(crown);

    const topFinial = latheProfile([
      [0.0, 0], [0.08, 0.03], [0.04, 0.14], [0.06, 0.22], [0.0, 0.34]
    ], 32);
    topFinial.translate(0, 2.98, 0);
    paintPatina(topFinial, { wear: 0.65, cavity: 0.2 });
    copperParts.push(topFinial);

    // Acoustic bridge bars & tension pins
    for (const by of [0.72, 2.60]) {
      const bridge = roundedBox(0.76, 0.065, 0.12, 0.015, 2);
      bridge.translate(0, by, 0);
      paintPatina(bridge, { wear: 0.55, cavity: 0.25 });
      ironParts.push(bridge);
    }

    // Canvas2D Resonance Gauge Dial mounted on front of soundbox
    const dialBezel = latheProfile([
      [0.12, 0], [0.16, 0], [0.16, 0.05], [0.12, 0.05]
    ], 32);
    dialBezel.rotateX(Math.PI * 0.5);
    dialBezel.translate(0, 0.50, 0.18);
    copperParts.push(dialBezel);

    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.125, 32),
      new THREE.MeshStandardMaterial({ map: libs.dialMap, roughness: 0.45 })
    );
    dialFace.position.set(0, 0.50, 0.21);
    root.add(dialFace);

    const needleGeo = roundedBox(0.012, 0.095, 0.008, 0.002, 1);
    needleGeo.translate(0, 0.038, 0);
    const needle = new THREE.Mesh(needleGeo, ironMat);
    needle.position.set(0, 0.50, 0.218);
    root.add(needle);

    // Waist-height cast-iron Tuning Tension Lever mounted on right stanchion (y ~ 1.05m)
    const leverHub = roundedBox(0.12, 0.14, 0.14, 0.02, 2);
    leverHub.translate(0.46, 0.96, 0);
    ironParts.push(leverHub);

    const leverPivot = new THREE.Group();
    leverPivot.position.set(0.50, 0.96, 0);
    const lArm = roundedBox(0.045, 0.36, 0.05, 0.01, 2);
    lArm.translate(0.04, 0.16, 0);
    const lGrip = latheProfile([[0, 0], [0.038, 0], [0.042, 0.12], [0, 0.14]], 32);
    lGrip.rotateZ(Math.PI * 0.5);
    lGrip.translate(0.06, 0.33, 0);
    const lMesh = new THREE.Mesh(mergeGeos([lArm, lGrip]), ironMat);
    lMesh.castShadow = true;
    leverPivot.add(lMesh);
    root.add(leverPivot);

    // 9 Taut Vibrating Phosphor-Bronze Strings (24 height segments for smooth wave displacement)
    const uHarpResonance = { value: 0.25 };
    const stringGeos = [];
    for (let s = 0; s < 9; s++) {
      const sx = -0.28 + (s / 8) * 0.56;
      const strGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 1.88, 8, 24);
      strGeo.translate(sx, 1.66, 0);
      stringGeos.push(strGeo);
    }
    const stringMat = new THREE.MeshStandardMaterial({
      color: '#e0ad6e',
      emissive: '#e59a4a',
      emissiveIntensity: 0.25,
      roughnessMap: libs.copper.roughnessMap,
      metalness: 0.92,
      roughness: 0.22
    });
    patchPBRMaterial(stringMat, { stringVib: true, uHarpResonance });
    const stringMesh = new THREE.Mesh(mergeGeos(stringGeos), stringMat);
    stringMesh.name = `harp-${def.id}-strings`;
    root.add(stringMesh);

    // Resonance Ember Halo ring at crown base (subtle amber glow when locked!)
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ffd08a',
      emissive: '#ff9635',
      emissiveIntensity: 0.2,
      roughnessMap: libs.copper.roughnessMap,
      roughness: 0.3
    });
    patchPBRMaterial(ringMat, { fogScale: 0.5 });
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 12, 32), ringMat);
    ringMesh.position.set(0, 2.74, 0);
    root.add(ringMesh);

    const slateMesh = new THREE.Mesh(mergeGeos(slateParts), slateMat);
    slateMesh.castShadow = true;
    slateMesh.receiveShadow = true;
    root.add(slateMesh);

    const copperMesh = new THREE.Mesh(mergeGeos(copperParts), copperMat);
    copperMesh.castShadow = true;
    copperMesh.receiveShadow = true;
    root.add(copperMesh);

    const ironMesh = new THREE.Mesh(mergeGeos(ironParts), ironMat);
    ironMesh.castShadow = true;
    root.add(ironMesh);

    harps.push({
      def,
      group: root,
      leverPivot,
      needle,
      uHarpResonance,
      stringMat,
      ringMat
    });
  }

  return harps;
}

export function createMechanismsWorld(libs) {
  const group = new THREE.Group();
  group.name = 'kinetic-mechanisms';

  const larchMat = new THREE.MeshStandardMaterial({
    map: libs.larchWood.map,
    normalMap: libs.larchWood.normalMap,
    roughnessMap: libs.larchWood.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
    vertexColors: true
  });
  patchPBRMaterial(larchMat, { patina: true, frost: 0.2, frostHeight: 0.2 });

  const slateMat = new THREE.MeshStandardMaterial({
    map: libs.slate.map,
    normalMap: libs.slate.normalMap,
    roughnessMap: libs.slate.roughnessMap,
    roughness: 0.65,
    metalness: 0.08,
    vertexColors: true
  });
  patchPBRMaterial(slateMat, { patina: true, frost: 0.45, frostHeight: 1.5 });

  const copperMat = new THREE.MeshStandardMaterial({
    map: libs.copper.map,
    normalMap: libs.copper.normalMap,
    roughnessMap: libs.copper.roughnessMap,
    roughness: 0.42,
    metalness: 0.85,
    vertexColors: true
  });
  patchPBRMaterial(copperMat, { patina: true });

  const ironMat = new THREE.MeshStandardMaterial({
    map: libs.iron.map,
    normalMap: libs.iron.normalMap,
    roughnessMap: libs.iron.roughnessMap,
    roughness: 0.48,
    metalness: 0.88,
    vertexColors: true
  });
  patchPBRMaterial(ironMat, { patina: true });

  const masonryMat = new THREE.MeshStandardMaterial({
    map: libs.masonry.map,
    normalMap: libs.masonry.normalMap,
    roughnessMap: libs.masonry.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
    vertexColors: true
  });
  patchPBRMaterial(masonryMat, { patina: true });

  const glassMat = createThinGlassMaterial();

  const cableRig = buildBullwheelAndCableway(larchMat, ironMat, masonryMat);
  group.add(cableRig.group);

  const gondola = buildValleyGondola(larchMat, slateMat, ironMat, copperMat, glassMat);
  group.add(gondola.group);

  const harps = buildAeolianHarps(libs, copperMat, slateMat, ironMat);
  for (const h of harps) group.add(h.group);

  /**
   * Synchronize all kinetic assemblies deterministically from state:
   * - harpTensions: [0..1, 0..1, 0..1]
   * - gondolaProgress: 0 (gorge) .. 1 (docked)
   * - brakeEngaged: 0..1
   */
  function updateMechanisms(state, time) {
    const gust = ATMOSPHERE_UNIFORMS.uGust.value;
    const gPose = gondolaPose(state.gondolaProgress);

    // Position gondola along true catenary cable + subtle wind sway when suspended over gorge
    const swayAmt = (1.0 - smoothDockFade(state.gondolaProgress)) * (0.018 + 0.038 * gust);
    const swayX = Math.sin(time * 1.15) * swayAmt;
    gondola.group.position.set(gPose.carriage[0], gPose.carriage[1], gPose.carriage[2]);
    gondola.group.rotation.z = swayX;
    gondola.group.rotation.x = Math.cos(time * 0.85) * swayAmt * 0.35;

    // Couple bullwheel & guide-sheave angular rotation directly to haul cable travel distance
    const travelMeters = state.gondolaProgress * 31.2;
    const wheelTheta = -travelMeters / WORLD.BULLWHEEL_R;
    cableRig.bullwheelGroup.rotation.x = wheelTheta;
    for (const sh of cableRig.sheaves) {
      sh.rotation.x = -travelMeters / 0.32;
    }

    // Brake-clutch lever angle & resonance readiness indicator
    const allLocked = state.harpsLocked;
    cableRig.brakeLeverPivot.rotation.x = -0.45 + state.brakeEngaged * 0.92;
    if (state.brakeEngaged > 0.85) {
      cableRig.brakeLampMat.color.set('#ffe4ad');
      cableRig.brakeLampMat.emissive.set('#ff9b38');
      cableRig.brakeLampMat.emissiveIntensity = 2.4;
    } else if (allLocked) {
      const pulse = 1.7 + 0.7 * Math.sin(time * 4.5);
      cableRig.brakeLampMat.color.set('#ffd08a');
      cableRig.brakeLampMat.emissive.set('#ff8f32');
      cableRig.brakeLampMat.emissiveIntensity = pulse;
    } else {
      cableRig.brakeLampMat.color.set('#7b95c4');
      cableRig.brakeLampMat.emissive.set('#385994');
      cableRig.brakeLampMat.emissiveIntensity = 0.9;
    }

    // Update each Aeolian harp's lever, resonance gauge needle, and vibrating string energy
    for (let i = 0; i < harps.length; i++) {
      const h = harps[i];
      const tens = state.harpTensions[i] ?? h.def.initTension;
      const dist = Math.abs(tens - h.def.targetTension);
      const res = clamp(1.0 - dist / 0.38, 0, 1);
      const locked = dist < 0.08;

      h.uHarpResonance.value = res;
      h.leverPivot.rotation.x = -0.55 + tens * 1.1;
      h.needle.rotation.z = (0.5 - res) * 2.1;
      h.stringMat.emissiveIntensity = 0.15 + res * (locked ? 1.45 : 0.65);
      h.ringMat.emissiveIntensity = locked ? 2.8 : 0.18 + res * 0.45;
    }
  }

  return { group, cableRig, gondola, harps, updateMechanisms };
}

function smoothDockFade(p) {
  return clamp((p - 0.85) / 0.15, 0, 1);
}
