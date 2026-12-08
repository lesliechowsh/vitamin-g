import * as THREE from 'three';
import { WORLD, ridgeY } from '../core/layout.js';
import { patchPBRMaterial, createThinGlassMaterial } from '../core/atmosphere.js';
import { roundedBox, latheProfile, mergeGeos, paintPatina } from '../craft/geo.js';

/**
 * Open-cage hanging iron oil lantern (un-occluded glowing flame bulb inside 4-pillar cage + cap).
 */
export function buildOpenCageLantern(ironMat, scale = 1.0) {
  const g = new THREE.Group();
  const frameGeos = [];

  // Top hanging ring & conical weather hood (32 segs)
  const hood = latheProfile([
    [0.01, 0.24], [0.05, 0.21], [0.16, 0.11], [0.17, 0.09], [0.04, 0.09]
  ], 32);
  paintPatina(hood, { wear: 0.4, cavity: 0.3 });
  frameGeos.push(hood);

  // Base saucer
  const base = latheProfile([
    [0.0, -0.14], [0.11, -0.14], [0.12, -0.11], [0.09, -0.09], [0.0, -0.09]
  ], 32);
  paintPatina(base, { wear: 0.35, cavity: 0.35 });
  frameGeos.push(base);

  // 4 open cage guard struts
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const strut = roundedBox(0.014, 0.21, 0.014, 0.004, 1);
    strut.translate(Math.cos(a) * 0.095, -0.01, Math.sin(a) * 0.095);
    paintPatina(strut, { wear: 0.45, cavity: 0.2 });
    frameGeos.push(strut);
  }

  const cage = new THREE.Mesh(mergeGeos(frameGeos), ironMat);
  cage.castShadow = true;
  g.add(cage);

  // Exposed warm glowing oil-lamp mantle (32 segs, warm amber)
  const bulbGeo = latheProfile([
    [0.0, -0.08], [0.045, -0.06], [0.052, -0.01], [0.036, 0.05], [0.0, 0.075]
  ], 32);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ffcf88',
    emissive: '#ff9635',
    emissiveIntensity: 3.4,
    roughnessMap: ironMat.roughnessMap || null,
    roughness: 0.25,
    metalness: 0.0
  });
  patchPBRMaterial(bulbMat, { fogScale: 0.5 });
  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.name = 'lantern-optic';
  g.add(bulb);

  g.scale.setScalar(scale);
  return { group: g, bulbMat };
}

/**
 * Helper to build a recessed wall panel with a centered opening (window or doorway),
 * guaranteeing >= 0.36m recess depth, timber mullions, sill, and thin-Fresnel glass.
 */
function buildRecessedWallWithOpening({
  totalW, totalH, thick, openW, openH, sillY,
  timberMat, glassMat, hasGlass = true, addMullions = true, orientation = 'z'
}) {
  const group = new THREE.Group();
  const timberParts = [];

  const leftW = (totalW - openW) * 0.5;
  const rightW = leftW;
  const topH = totalH - (sillY + openH);

  // Left & Right piers
  if (leftW > 0.01) {
    const pL = roundedBox(leftW, totalH, thick, 0.025, 2);
    pL.translate(-openW * 0.5 - leftW * 0.5, totalH * 0.5, 0);
    paintPatina(pL, { wear: 0.3, cavity: 0.25 });
    timberParts.push(pL);

    const pR = roundedBox(rightW, totalH, thick, 0.025, 2);
    pR.translate(openW * 0.5 + rightW * 0.5, totalH * 0.5, 0);
    paintPatina(pR, { wear: 0.3, cavity: 0.25 });
    timberParts.push(pR);
  }

  // Knee-wall below sill
  if (sillY > 0.01) {
    const knee = roundedBox(openW + 0.04, sillY, thick, 0.025, 2);
    knee.translate(0, sillY * 0.5, 0);
    paintPatina(knee, { wear: 0.28, cavity: 0.3 });
    timberParts.push(knee);

    // Protruding weathered sill lip
    const sill = roundedBox(openW + 0.16, 0.07, thick + 0.10, 0.015, 2);
    sill.translate(0, sillY + 0.02, 0);
    paintPatina(sill, { wear: 0.55, cavity: 0.2 });
    timberParts.push(sill);
  }

  // Lintel above opening
  if (topH > 0.01) {
    const lintel = roundedBox(openW + 0.18, topH, thick, 0.025, 2);
    lintel.translate(0, sillY + openH + topH * 0.5, 0);
    paintPatina(lintel, { wear: 0.32, cavity: 0.25 });
    timberParts.push(lintel);
  }

  // Deep jamb casing & cross mullions inside recess
  if (addMullions) {
    const mullionV = roundedBox(0.055, openH, 0.06, 0.01, 1);
    mullionV.translate(0, sillY + openH * 0.5, 0);
    paintPatina(mullionV, { wear: 0.4, cavity: 0.25 });
    timberParts.push(mullionV);

    const mullionH = roundedBox(openW, 0.055, 0.06, 0.01, 1);
    mullionH.translate(0, sillY + openH * 0.54, 0);
    paintPatina(mullionH, { wear: 0.4, cavity: 0.25 });
    timberParts.push(mullionH);
  }

  const wallMesh = new THREE.Mesh(mergeGeos(timberParts), timberMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  if (hasGlass) {
    const glassGeo = new THREE.PlaneGeometry(openW - 0.02, openH - 0.02);
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.set(0, sillY + openH * 0.5, 0);
    glassMesh.name = 'recessed-window-glass';
    group.add(glassMesh);
  }

  if (orientation === 'x') {
    group.rotation.y = Math.PI * 0.5;
  }
  return group;
}

export function createTerminusStation(libs) {
  const group = new THREE.Group();
  group.name = 'cableway-terminus-station';

  // Shared PBR Materials
  const larchMat = new THREE.MeshStandardMaterial({
    map: libs.larchWood.map,
    normalMap: libs.larchWood.normalMap,
    roughnessMap: libs.larchWood.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
    vertexColors: true
  });
  patchPBRMaterial(larchMat, { patina: true, frost: 0.22, frostHeight: 0.2 });

  const masonryMat = new THREE.MeshStandardMaterial({
    map: libs.masonry.map,
    normalMap: libs.masonry.normalMap,
    roughnessMap: libs.masonry.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
    vertexColors: true
  });
  patchPBRMaterial(masonryMat, { patina: true, frost: 0.42, frostHeight: -2.5 });

  const slateMat = new THREE.MeshStandardMaterial({
    map: libs.slate.map,
    normalMap: libs.slate.normalMap,
    roughnessMap: libs.slate.roughnessMap,
    roughness: 0.68,
    metalness: 0.06,
    vertexColors: true
  });
  patchPBRMaterial(slateMat, { patina: true, frost: 0.65, frostHeight: 2.8 });

  const ironMat = new THREE.MeshStandardMaterial({
    map: libs.iron.map,
    normalMap: libs.iron.normalMap,
    roughnessMap: libs.iron.roughnessMap,
    roughness: 0.52,
    metalness: 0.84,
    vertexColors: true
  });
  patchPBRMaterial(ironMat, { patina: true });

  const glassMat = createThinGlassMaterial();

  // =========================================================================
  // 1. DRY-STONE RETAINING MASONRY & CLIFF BUTTRESSES
  // =========================================================================
  const stoneGeos = [];
  // Main stone plinth under cabin extending deep below terrain so zero air gaps
  const plinth = roundedBox(8.9, 4.4, 7.1, 0.06, 2);
  plinth.translate(0, -2.26, -7.45);
  paintPatina(plinth, { wear: 0.3, cavity: 0.45, heightCav: true });
  stoneGeos.push(plinth);

  // 3 stepped cliff-edge retaining buttresses under cantilevered abutment (z = -4.0)
  for (const bx of [-3.6, 0.0, 3.6]) {
    const b1 = roundedBox(1.25, 5.2, 1.35, 0.05, 2);
    b1.translate(bx, -2.7, -3.95);
    paintPatina(b1, { wear: 0.35, cavity: 0.4, heightCav: true });
    stoneGeos.push(b1);

    const cap = roundedBox(1.42, 0.28, 1.52, 0.035, 2);
    cap.translate(bx, -0.22, -3.95);
    paintPatina(cap, { wear: 0.5, cavity: 0.25 });
    stoneGeos.push(cap);
  }

  // Stone entry threshold steps at rear door (z = -10.95)
  const step = roundedBox(2.2, 0.34, 0.85, 0.03, 2);
  const stepGroundY = ridgeY(0, -11.0);
  step.translate(0, Math.min(-0.15, stepGroundY * 0.5) - 0.02, -10.95);
  paintPatina(step, { wear: 0.5, cavity: 0.3 });
  stoneGeos.push(step);

  // Interior stone hearth pad (east side inside cabin)
  const hearthPad = roundedBox(1.55, 0.14, 1.75, 0.03, 2);
  hearthPad.translate(2.85, 0.03, -7.7);
  paintPatina(hearthPad, { wear: 0.35, cavity: 0.3 });
  stoneGeos.push(hearthPad);

  const masonryMesh = new THREE.Mesh(mergeGeos(stoneGeos), masonryMat);
  masonryMesh.name = 'terminus-stone-masonry';
  masonryMesh.castShadow = true;
  masonryMesh.receiveShadow = true;
  group.add(masonryMesh);

  // =========================================================================
  // 2. CANTILEVERED TIMBER TRESTLE DECK, KNEE BRACES & RAILINGS
  // =========================================================================
  const timberGeos = [];
  const ironGeos = [];

  // Heavy deck ledger beam & 4 cantilever stringers
  const ledger = roundedBox(9.2, 0.34, 0.36, 0.025, 2);
  ledger.translate(0, -0.24, -4.12);
  paintPatina(ledger, { wear: 0.35, cavity: 0.3 });
  timberGeos.push(ledger);

  for (const sx of [-3.8, -1.55, 1.55, 3.8]) {
    const beam = roundedBox(0.28, 0.34, 6.85, 0.025, 2);
    beam.translate(sx, -0.24, -0.82);
    paintPatina(beam, { wear: 0.35, cavity: 0.3 });
    timberGeos.push(beam);

    // Diagonal trestle knee-brace anchored cleanly into stone abutment -> beam underside
    const pBot = new THREE.Vector3(sx, -2.55, -3.75);
    const pTop = new THREE.Vector3(sx, -0.32, 1.45);
    const dir = new THREE.Vector3().subVectors(pTop, pBot);
    const len = dir.length();
    const brace = roundedBox(0.24, 0.24, len, 0.02, 2);
    const mid = new THREE.Vector3().addVectors(pBot, pTop).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    brace.applyQuaternion(q);
    brace.translate(mid.x, mid.y, mid.z);
    paintPatina(brace, { wear: 0.32, cavity: 0.32 });
    timberGeos.push(brace);
  }

  // Front deck edge rim joist (split around docking bay? Keep continuous beam slightly recessed at z=2.50, y=-0.22)
  const frontRim = roundedBox(9.24, 0.28, 0.24, 0.02, 2);
  frontRim.translate(0, -0.22, 2.52);
  paintPatina(frontRim, { wear: 0.45, cavity: 0.25 });
  timberGeos.push(frontRim);

  // Individual chamfered deck planks (top surface flush at y = 0.00m)
  for (let z = -4.08; z <= 2.56; z += 0.28) {
    const plank = roundedBox(9.2, 0.075, 0.245, 0.012, 1);
    plank.translate(0, -0.038, z);
    paintPatina(plank, { wear: 0.45, cavity: 0.22 });
    timberGeos.push(plank);
  }

  // Cabin interior floorboards (flush at y = 0.00m)
  for (let x = -4.0; x <= 4.0; x += 0.34) {
    const fb = roundedBox(0.31, 0.08, 6.4, 0.01, 1);
    fb.translate(x, -0.04, -7.4);
    paintPatina(fb, { wear: 0.32, cavity: 0.28 });
    timberGeos.push(fb);
  }

  // Cantilevered Deck Railings (height 1.00m)
  const addRailSegment = (x0, z0, x1, z1, postsCount = 3) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;

    for (const ry of [0.96, 0.50]) {
      const rail = roundedBox(0.085, 0.085, len + 0.06, 0.015, 2);
      rail.rotateY(ang);
      rail.translate(mx, ry, mz);
      paintPatina(rail, { wear: 0.52, cavity: 0.2 });
      timberGeos.push(rail);
    }
    for (let i = 0; i < postsCount; i++) {
      const u = postsCount === 1 ? 0.5 : i / (postsCount - 1);
      const px = x0 + dx * u;
      const pz = z0 + dz * u;
      const post = roundedBox(0.11, 1.04, 0.11, 0.018, 2);
      post.translate(px, 0.50, pz);
      paintPatina(post, { wear: 0.45, cavity: 0.25 });
      timberGeos.push(post);
    }
  };
  // West, East, and Front left/right wings (leaving central docking bay [-1.65, 1.65] open)
  addRailSegment(-4.52, -4.05, -4.52, 2.52, 4);
  addRailSegment(4.52, -4.05, 4.52, 2.52, 4);
  addRailSegment(-4.52, 2.52, -1.65, 2.52, 3);
  addRailSegment(1.65, 2.52, 4.52, 2.52, 3);

  // Iron tie-rods & star anchor plates bolting abutment & beams
  for (const tx of [-3.8, -1.55, 1.55, 3.8]) {
    const plate = roundedBox(0.28, 0.28, 0.04, 0.01, 1);
    plate.translate(tx, -0.24, 2.64);
    paintPatina(plate, { wear: 0.4, cavity: 0.35 });
    ironGeos.push(plate);

    const bolt = latheProfile([[0.0, 0], [0.055, 0], [0.055, 0.05], [0.0, 0.06]], 32);
    bolt.rotateX(Math.PI * 0.5);
    bolt.translate(tx, -0.24, 2.66);
    ironGeos.push(bolt);
  }
  for (const bx of [-3.6, 0.0, 3.6]) {
    const anchorPlate = roundedBox(0.36, 0.36, 0.05, 0.012, 1);
    anchorPlate.translate(bx, -1.65, -3.26);
    paintPatina(anchorPlate, { wear: 0.35, cavity: 0.4 });
    ironGeos.push(anchorPlate);
  }

  // =========================================================================
  // 3. CABIN WALLS WITH RECESSED OPENINGS (>= 0.36m DEPTH)
  // =========================================================================
  const wallH = WORLD.ROOF_EAVE_Y; // 3.15m
  const thick = WORLD.WALL_THICK; // 0.36m

  // Front Wall (z = -4.2) split cleanly around open doorway [-0.85, 0.85] + left/right recessed windows
  const frontLeftPanel = buildRecessedWallWithOpening({
    totalW: 3.35, totalH: wallH, thick, openW: 1.45, openH: 1.25, sillY: 0.88,
    timberMat: larchMat, glassMat, hasGlass: true, addMullions: true
  });
  frontLeftPanel.position.set(-2.525, 0, -4.2);
  group.add(frontLeftPanel);

  const frontRightPanel = buildRecessedWallWithOpening({
    totalW: 3.35, totalH: wallH, thick, openW: 1.45, openH: 1.25, sillY: 0.88,
    timberMat: larchMat, glassMat, hasGlass: true, addMullions: true
  });
  frontRightPanel.position.set(2.525, 0, -4.2);
  group.add(frontRightPanel);

  // Front doorway lintel & flanking timber jamb posts
  const frontDoorLintel = roundedBox(1.88, wallH - WORLD.DOOR_HEIGHT, thick, 0.025, 2);
  frontDoorLintel.translate(0, WORLD.DOOR_HEIGHT + (wallH - WORLD.DOOR_HEIGHT) * 0.5, -4.2);
  paintPatina(frontDoorLintel, { wear: 0.35, cavity: 0.25 });
  timberGeos.push(frontDoorLintel);

  // Rear Wall (z = -10.6) with walk-through open doorway [-0.85, 0.85]
  const rearWall = buildRecessedWallWithOpening({
    totalW: 8.4, totalH: wallH, thick, openW: 1.70, openH: WORLD.DOOR_HEIGHT, sillY: 0.0,
    timberMat: larchMat, glassMat, hasGlass: false, addMullions: false
  });
  rearWall.position.set(0, 0, -10.6);
  group.add(rearWall);

  // West & East Side Walls (x = -4.2, +4.2) with recessed paned windows
  const westWall = buildRecessedWallWithOpening({
    totalW: 6.4, totalH: wallH, thick, openW: 2.0, openH: 1.25, sillY: 0.88,
    timberMat: larchMat, glassMat, hasGlass: true, addMullions: true, orientation: 'x'
  });
  westWall.position.set(-4.2, 0, -7.4);
  group.add(westWall);

  const eastWall = buildRecessedWallWithOpening({
    totalW: 6.4, totalH: wallH, thick, openW: 2.0, openH: 1.25, sillY: 0.88,
    timberMat: larchMat, glassMat, hasGlass: true, addMullions: true, orientation: 'x'
  });
  eastWall.position.set(4.2, 0, -7.4);
  group.add(eastWall);

  // Gable triangular fill walls at z = -4.2 and z = -10.6 (y from 3.15 to 5.05)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-4.38, 0);
  gableShape.lineTo(4.38, 0);
  gableShape.lineTo(0, WORLD.ROOF_PEAK_Y - WORLD.ROOF_EAVE_Y);
  gableShape.closePath();
  for (const gz of [-10.6, -4.2]) {
    const gGeo = new THREE.ExtrudeGeometry(gableShape, { depth: thick, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    gGeo.translate(0, wallH, gz - thick * 0.5);
    const uv = gGeo.attributes.uv;
    const pos = gGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.4, pos.getY(i) * 0.4);
    paintPatina(gGeo, { wear: 0.3, cavity: 0.25 });
    timberGeos.push(gGeo);
  }

  // Interior Ceiling Trusses & Strictly Span-Bounded Purlins (zero overhanging stubs!)
  const purlinZSpan = 6.32; // strictly bounded between z = -10.56 and z = -4.24
  for (const px of [-2.4, 0, 2.4]) {
    const py = WORLD.ROOF_PEAK_Y - Math.abs(px) * ((WORLD.ROOF_PEAK_Y - WORLD.ROOF_EAVE_Y) / 4.38) - 0.18;
    const purlin = roundedBox(0.16, 0.20, purlinZSpan, 0.015, 2);
    purlin.translate(px, py, -7.4);
    paintPatina(purlin, { wear: 0.25, cavity: 0.3 });
    timberGeos.push(purlin);
  }
  for (const tz of [-9.4, -7.4, -5.4]) {
    const tieBeam = roundedBox(8.2, 0.22, 0.18, 0.018, 2);
    tieBeam.translate(0, wallH - 0.12, tz);
    paintPatina(tieBeam, { wear: 0.25, cavity: 0.3 });
    timberGeos.push(tieBeam);

    const kingPost = roundedBox(0.18, WORLD.ROOF_PEAK_Y - wallH - 0.15, 0.18, 0.015, 2);
    kingPost.translate(0, wallH + (WORLD.ROOF_PEAK_Y - wallH) * 0.5 - 0.1, tz);
    paintPatina(kingPost, { wear: 0.25, cavity: 0.3 });
    timberGeos.push(kingPost);
  }

  // Interior Workbench (west side inside cabin) + Bench
  const wbTop = roundedBox(0.85, 0.09, 2.1, 0.015, 2);
  wbTop.translate(-3.15, 0.84, -7.55);
  paintPatina(wbTop, { wear: 0.55, cavity: 0.2 });
  timberGeos.push(wbTop);
  for (const [lx, lz] of [[-3.48, -8.45], [-2.82, -8.45], [-3.48, -6.65], [-2.82, -6.65]]) {
    const leg = roundedBox(0.1, 0.82, 0.1, 0.01, 1);
    leg.translate(lx, 0.41, lz);
    paintPatina(leg, { wear: 0.3, cavity: 0.35 });
    timberGeos.push(leg);
  }

  // =========================================================================
  // 4. SHINGLED GABLE ROOF + SNOW GUARDS
  // =========================================================================
  const slateGeos = [];
  const roofAngle = Math.atan2(WORLD.ROOF_PEAK_Y - WORLD.ROOF_EAVE_Y, 4.38);
  const slopeLen = Math.hypot(4.85, WORLD.ROOF_PEAK_Y - WORLD.ROOF_EAVE_Y + 0.15);
  const roofZSpan = 7.15; // z in [-10.98, -3.83]

  for (const side of [-1, 1]) {
    const roofSlab = roundedBox(slopeLen, 0.14, roofZSpan, 0.025, 2);
    roofSlab.rotateZ(-side * roofAngle);
    roofSlab.translate(side * 2.40, WORLD.ROOF_PEAK_Y - 0.96, -7.4);
    paintPatina(roofSlab, { wear: 0.38, cavity: 0.28 });
    slateGeos.push(roofSlab);

    // Iron snow-guard brackets & twin snow-arrestor bars along lower eaves
    for (let sz = -10.4; sz <= -4.4; sz += 1.5) {
      const brk = roundedBox(0.05, 0.18, 0.06, 0.008, 1);
      brk.rotateZ(-side * roofAngle);
      brk.translate(side * 3.85, WORLD.ROOF_EAVE_Y + 0.34, sz);
      paintPatina(brk, { wear: 0.4, cavity: 0.3 });
      ironGeos.push(brk);
    }
    const arrestBar = roundedBox(0.045, 0.055, roofZSpan - 0.3, 0.01, 1);
    arrestBar.rotateZ(-side * roofAngle);
    arrestBar.translate(side * 3.82, WORLD.ROOF_EAVE_Y + 0.41, -7.4);
    paintPatina(arrestBar, { wear: 0.45, cavity: 0.25 });
    ironGeos.push(arrestBar);
  }
  // Ridge cap beam
  const ridgeCap = roundedBox(0.32, 0.16, roofZSpan + 0.06, 0.025, 2);
  ridgeCap.translate(0, WORLD.ROOF_PEAK_Y + 0.06, -7.4);
  paintPatina(ridgeCap, { wear: 0.48, cavity: 0.25 });
  slateGeos.push(ridgeCap);

  const roofMesh = new THREE.Mesh(mergeGeos(slateGeos), slateMat);
  roofMesh.name = 'terminus-slate-roof';
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // =========================================================================
  // 5. INTERIOR HEARTH STOVE, COILED CABLE & CANVAS2D STATION PLAQUE
  // =========================================================================
  // Hearth stove (32-seg lathe firebox + stovepipe rising through roof)
  const stoveBody = latheProfile([
    [0.0, 0.10], [0.42, 0.10], [0.44, 0.18], [0.38, 0.24],
    [0.38, 1.05], [0.42, 1.12], [0.22, 1.24], [0.11, 1.32],
    [0.11, 4.15], [0.15, 4.22], [0.0, 4.28]
  ], 32);
  stoveBody.translate(2.85, 0.0, -7.7);
  paintPatina(stoveBody, { wear: 0.4, cavity: 0.4 });
  ironGeos.push(stoveBody);

  // Coiled spare steel cable on workbench
  const coil = new THREE.TorusGeometry(0.28, 0.048, 14, 36);
  coil.rotateX(Math.PI * 0.5);
  coil.translate(-3.1, 0.94, -7.9);
  paintPatina(coil, { wear: 0.45, cavity: 0.35 });
  ironGeos.push(coil);

  const timberMesh = new THREE.Mesh(mergeGeos(timberGeos), larchMat);
  timberMesh.name = 'terminus-larch-timber';
  timberMesh.castShadow = true;
  timberMesh.receiveShadow = true;
  group.add(timberMesh);

  const ironMesh = new THREE.Mesh(mergeGeos(ironGeos), ironMat);
  ironMesh.name = 'terminus-iron-hardware';
  ironMesh.castShadow = true;
  ironMesh.receiveShadow = true;
  group.add(ironMesh);

  // Glowing Hearth Ember Grate (warm amber heart inside the cabin)
  const emberGeo = roundedBox(0.32, 0.24, 0.12, 0.02, 2);
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#ffb05c',
    emissive: '#ff6c1e',
    emissiveIntensity: 3.6,
    roughness: 0.4
  });
  patchPBRMaterial(emberMat, { fogScale: 0.4 });
  const emberMesh = new THREE.Mesh(emberGeo, emberMat);
  emberMesh.position.set(2.54, 0.52, -7.7);
  emberMesh.rotation.y = -Math.PI * 0.5;
  emberMesh.name = 'hearth-ember-grate';
  group.add(emberMesh);

  // Crisp Canvas2D Enamel Station Plaque ("KRONGRAT BAHN") above front doorway
  const plaqueFrameGeo = roundedBox(2.08, 0.54, 0.05, 0.015, 2);
  const plaqueFrameMesh = new THREE.Mesh(plaqueFrameGeo, ironMat);
  plaqueFrameMesh.position.set(0, 2.74, -3.98);
  plaqueFrameMesh.name = 'station-enamel-plaque-frame';
  group.add(plaqueFrameMesh);

  const plaqueFaceGeo = new THREE.PlaneGeometry(2.0, 0.5);
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: libs.plaqueMap,
    roughness: 0.42,
    metalness: 0.25
  });
  patchPBRMaterial(plaqueMat);
  const plaqueMesh = new THREE.Mesh(plaqueFaceGeo, plaqueMat);
  plaqueMesh.position.set(0, 2.74, -3.98 + 0.027);
  plaqueMesh.name = 'station-enamel-plaque';
  group.add(plaqueMesh);

  // =========================================================================
  // 6. WARM AMBER OIL-LAMP PRACTICALS & OPEN-CAGE LANTERNS
  // =========================================================================
  // Interior warm amber PointLights (radiate through recessed doorway & windows)
  const hearthLight = new THREE.PointLight('#ff8f3a', 14.0, 14.5, 1.7);
  hearthLight.position.set(1.9, 1.55, -7.5);
  hearthLight.name = 'station-hearth-light';
  group.add(hearthLight);

  const benchLamp = buildOpenCageLantern(ironMat, 0.85);
  benchLamp.group.position.set(-3.05, 1.03, -6.95);
  group.add(benchLamp.group);

  const benchLight = new THREE.PointLight('#ff9e46', 7.5, 9.5, 1.8);
  benchLight.position.set(-2.75, 1.35, -6.95);
  group.add(benchLight);

  // Two open-cage hanging dock lanterns mounted cleanly on front timber eaves
  const dockLanterns = [];
  for (const lx of [-2.05, 2.05]) {
    const l = buildOpenCageLantern(ironMat, 1.15);
    l.group.position.set(lx, 2.68, -3.65);
    group.add(l.group);

    const pt = new THREE.PointLight('#ff9a42', 8.5, 11.5, 1.75);
    pt.position.set(lx, 2.52, -3.45);
    group.add(pt);
    dockLanterns.push({ ...l, light: pt });
  }

  return {
    group,
    hearthLight,
    benchLight,
    dockLanterns,
    emberMat
  };
}
