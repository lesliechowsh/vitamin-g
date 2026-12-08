import * as THREE from 'three';
import { RNG } from '../core/rng.js';
import { WORLD, clamp, damp, groundY } from '../core/layout.js';
import { patchPBRMaterial } from '../core/atmosphere.js';
import {
  roundedBox, latheProfile, arcTorus, tubeAlong, mergeGeos, paintPatina
} from '../craft/geo.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

/** Ray vs sphere. Returns nearest positive t, or null. */
function raySphere(origin, dir, center, radius) {
  _v1.subVectors(origin, center);
  const b = _v1.dot(dir);
  const c = _v1.lengthSq() - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = -b - sq;
  if (t < 0) t = -b + sq;
  if (t < 0) return null;
  return t;
}

let PARTS = null;

/**
 * Shared Warden geometry/material cache. All drones reuse the same buffers,
 * only the optic glow material and sprites are per-unit.
 */
function buildParts(libs) {
  if (PARTS) return PARTS;

  const hullGeos = [];
  const copperGeos = [];
  const darkGeos = [];
  const plateGeos = [];
  const thrusterGeos = [];

  const hullMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#8e9dab',
    roughness: 1,
    metalness: 0.85,
    vertexColors: true
  });
  patchPBRMaterial(hullMat, { patina: true, snowDust: 0.18, fogScale: 1.0, glint: 0.12 });

  const darkMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#424c57',
    roughness: 1,
    metalness: 0.6,
    vertexColors: true
  });
  patchPBRMaterial(darkMat, { patina: true, fogScale: 1.0 });

  const copperMat = new THREE.MeshStandardMaterial({
    map: libs.copper.map,
    normalMap: libs.copper.normalMap,
    roughnessMap: libs.copper.roughnessMap,
    color: '#c9b28d',
    roughness: 1,
    metalness: 0.65,
    vertexColors: true
  });
  patchPBRMaterial(copperMat, { patina: true, fogScale: 1.0, glint: 0.1 });

  const plateMat = new THREE.MeshStandardMaterial({
    map: libs.steel.map,
    normalMap: libs.steel.normalMap,
    roughnessMap: libs.steel.roughnessMap,
    color: '#6f7d8a',
    roughness: 1,
    metalness: 0.82,
    vertexColors: true
  });
  patchPBRMaterial(plateMat, { patina: true, snowDust: 0.12, fogScale: 1.0 });

  const thrusterMat = new THREE.MeshBasicMaterial({
    color: '#7ff3ff',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const put = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0, pat = { wear: 0.4, cavity: 0.3 }) => {
    paintPatina(geo, pat);
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    list.push(geo);
  };

  // Lower armored pod
  put(hullGeos, latheProfile([
    [0, 0], [0.2, 0.015], [0.34, 0.07], [0.44, 0.16], [0.46, 0.28], [0.4, 0.36]
  ], 40), 0, -0.32, 0);
  // Upper shell, slightly offset to leave a shadowed equator seam
  put(hullGeos, latheProfile([
    [0.39, 0.36], [0.44, 0.44], [0.41, 0.53], [0.3, 0.62], [0.13, 0.68], [0, 0.69]
  ], 40), 0, -0.32, 0);
  // dark inner ring visible through the seam
  put(darkGeos, new THREE.CylinderGeometry(0.4, 0.4, 0.14, 32), 0, 0.06, 0);
  // copper equator band
  {
    const band = arcTorus(0.465, 0.026, Math.PI * 2, 48, 8);
    band.rotateX(Math.PI / 2);
    band.translate(0, 0.055, 0);
    copperGeos.push(band);
  }
  // Armor plates around the upper shell
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.25 + (i / 4) * Math.PI * 2;
    const plate = roundedBox(0.34, 0.19, 0.05, 0.016, 2);
    plate.rotateX(-0.42);
    plate.rotateY(a);
    plate.translate(Math.sin(a) * 0.36, 0.18, Math.cos(a) * 0.36);
    plateGeos.push(plate);
    const rivet = new THREE.SphereGeometry(0.017, 10, 8);
    rivet.translate(Math.sin(a) * 0.46, 0.24, Math.cos(a) * 0.46);
    copperGeos.push(rivet);
  }
  // Lower hull keel + vents
  put(darkGeos, latheProfile([[0, 0.04], [0.18, 0.02], [0.24, -0.02], [0.28, 0]], 28), 0, -0.36, 0);
  for (let i = 0; i < 3; i++) {
    const a = -0.7 + i * 0.7;
    put(darkGeos, roundedBox(0.1, 0.05, 0.04, 0.008, 1), Math.sin(a) * 0.3, -0.22, Math.cos(a) * 0.3);
  }

  // Recessed optic housing on +Z
  {
    const cowl = new THREE.CylinderGeometry(0.17, 0.2, 0.18, 32, 1, true);
    cowl.rotateX(Math.PI / 2);
    put(darkGeos, cowl, 0, 0.02, 0.4);
    const lip = arcTorus(0.178, 0.022, Math.PI * 2, 36, 8);
    lip.translate(0, 0.02, 0.487);
    copperGeos.push(lip);
    const hood = roundedBox(0.38, 0.09, 0.16, 0.03, 2);
    hood.rotateX(0.12);
    hood.translate(0, 0.16, 0.4);
    plateGeos.push(hood);
    for (const sx of [-1, 1]) {
      put(darkGeos, roundedBox(0.05, 0.13, 0.15, 0.016, 2), sx * 0.165, 0.03, 0.4, 0, 0, sx * 0.12);
    }
  }

  // Three curved arms ending in hover nacelles
  const armAngles = [Math.PI * 0.5, Math.PI * 1.16, Math.PI * 1.84];
  for (const a of armAngles) {
    const pts = [
      new THREE.Vector3(Math.sin(a) * 0.34, 0.02, Math.cos(a) * 0.34),
      new THREE.Vector3(Math.sin(a) * 0.62, 0.015, Math.cos(a) * 0.62),
      new THREE.Vector3(Math.sin(a) * 0.86, -0.04, Math.cos(a) * 0.86),
      new THREE.Vector3(Math.sin(a) * 0.96, -0.1, Math.cos(a) * 0.96)
    ];
    const arm = tubeAlong(pts, 0.05, 20, 8);
    paintPatina(arm, { wear: 0.42, cavity: 0.3 });
    hullGeos.push(arm);
    // knuckle
    const knuckle = new THREE.SphereGeometry(0.075, 16, 12);
    knuckle.translate(pts[2].x, pts[2].y, pts[2].z);
    copperGeos.push(knuckle);
    // nacelle
    const nx = Math.sin(a) * 1.02;
    const nz = Math.cos(a) * 1.02;
    put(hullGeos, latheProfile([
      [0, 0], [0.09, 0.01], [0.12, 0.06], [0.11, 0.2], [0.075, 0.24]
    ], 32), nx, -0.32, nz);
    put(copperGeos, latheProfile([[0.075, 0.24], [0.1, 0.27], [0.06, 0.3], [0, 0.3]], 32), nx, -0.32, nz);
    // downward thruster ring
    const ring = arcTorus(0.078, 0.016, Math.PI * 2, 32, 6);
    ring.rotateX(Math.PI / 2);
    ring.translate(nx, -0.335, nz);
    thrusterGeos.push(ring);
    const disc = new THREE.CircleGeometry(0.066, 32);
    disc.rotateX(Math.PI / 2);
    disc.translate(nx, -0.336, nz);
    thrusterGeos.push(disc);
    // greeble fins
    const fin = roundedBox(0.16, 0.02, 0.07, 0.006, 1);
    fin.rotateY(a);
    fin.rotateZ(0.2);
    fin.translate(nx * 1.08, 0.03, nz * 1.08);
    plateGeos.push(fin);
  }

  // Tail spine + antenna
  put(darkGeos, roundedBox(0.06, 0.06, 0.24, 0.02, 2), 0, 0.06, -0.46);
  for (const [ax, az, h] of [[-0.09, -0.3, 0.34], [0.09, -0.34, 0.26]]) {
    const pts = [
      new THREE.Vector3(ax, 0.2, az),
      new THREE.Vector3(ax * 1.5, 0.2 + h * 0.55, az - 0.05),
      new THREE.Vector3(ax * 1.9, 0.2 + h, az - 0.12)
    ];
    const ant = tubeAlong(pts, 0.007, 10, 5);
    darkGeos.push(ant);
    const tip = new THREE.SphereGeometry(0.014, 10, 8);
    tip.translate(ax * 1.9, 0.2 + h, az - 0.12);
    thrusterGeos.push(tip);
  }
  // Underside sensor bulbs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const bulb = new THREE.SphereGeometry(0.035, 12, 10);
    bulb.translate(Math.sin(a) * 0.22, -0.28, Math.cos(a) * 0.22);
    darkGeos.push(bulb);
  }

  const parts = {
    hullGeo: mergeGeos(hullGeos),
    copperGeo: mergeGeos(copperGeos),
    darkGeo: mergeGeos(darkGeos),
    plateGeo: mergeGeos(plateGeos),
    thrusterGeo: mergeGeos(thrusterGeos),
    hullMat, copperMat, darkMat, plateMat, thrusterMat,
    ringGeometry: new THREE.TorusGeometry(0.66, 0.018, 8, 56),
    ringGeometry2: new THREE.TorusGeometry(0.54, 0.014, 8, 48),
    lensGeometry: new THREE.SphereGeometry(0.105, 24, 16),
    glowMap: libs.glowMap
  };
  PARTS = parts;
  return parts;
}

export class DroneManager {
  constructor(scene, libs, opts = {}) {
    this.scene = scene;
    this.vfx = opts.vfx || null;
    this.audio = opts.audio || null;
    this.onPlayerHit = opts.onPlayerHit || null;
    this.onKill = opts.onKill || null;
    this.onShotFired = opts.onShotFired || null;
    this.parts = buildParts(libs);
    this.root = new THREE.Group();
    this.root.name = 'warden-drones';
    scene.add(this.root);
    this.drones = [];
    this.bolts = [];
    this.boltPool = [];
    this.rng = new RNG(0x57415244);
    this.wave = 1;
    this.active = false;
    this.frozen = false;
    this.time = 0;

    for (let i = 0; i < 26; i++) this.boltPool.push(this._makeBolt());
  }

  _makeBolt() {
    const group = new THREE.Group();
    group.visible = false;
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffcf9a',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), coreMat);
    group.add(core);
    const trail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.055, 0.85, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ff8a4a',
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    trail.position.y = -0.42;
    group.add(trail);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.parts.glowMap,
      color: '#ff9f62',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.9
    }));
    glow.scale.setScalar(0.85);
    group.add(glow);
    this.scene.add(group);
    return { group, core, trail, glow, velocity: new THREE.Vector3(), life: 0, alive: false };
  }

  _spawnBolt(from, to, speed, damage) {
    const b = this.boltPool.find((x) => !x.alive) || this.boltPool[0];
    b.alive = true;
    b.life = 7;
    b.damage = damage;
    b.group.visible = true;
    b.group.position.copy(from);
    b.velocity.copy(to).sub(from).normalize().multiplyScalar(speed);
    b.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.velocity.clone().normalize());
    return b;
  }

  setActive(flag) {
    this.active = flag;
    if (!flag) {
      this.clearBolts();
      for (const d of this.drones) if (d.beam) d.beam.visible = false;
    }
  }

  setWave(wave) {
    this.wave = wave;
  }

  setFrozen(flag) {
    this.frozen = Boolean(flag);
    if (this.frozen) {
      for (const d of this.drones) if (d.beam) d.beam.visible = false;
    }
  }

  spawnAt(x, y, z, tier = 0) {
    const P = this.parts;
    const drone = {
      group: new THREE.Group(),
      body: new THREE.Group(),
      tier,
      wave: this.wave,
      hp: 5 + Math.floor(this.wave / 3) + tier,
      maxHp: 5 + Math.floor(this.wave / 3) + tier,
      alive: true,
      seed: this.rng.next(),
      orbitR: this.rng.range(14.5, 23.5),
      orbitDir: this.rng.next() > 0.58 ? 1 : -1,
      orbitSpeed: this.rng.range(1.5, 2.5),
      hoverY: this.rng.range(WORLD.DRONE.hoverMin, WORLD.DRONE.hoverMax),
      phase: this.rng.range(0, Math.PI * 2),
      fireCooldown: this.rng.range(1.4, 3.0),
      teleT: 0,
      telegraphed: false,
      hitFlash: 0,
      bank: 0,
      lastYaw: 0,
      vel: new THREE.Vector3(),
      spawnT: 0,
      boltSpeed: 0
    };
    drone.group.name = 'warden';
    drone.group.position.set(x, y, z);
    drone.group.add(drone.body);
    drone.group.userData.drone = drone;

    const add = (geo, mat) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.surface = 'metal';
      drone.body.add(mesh);
      return mesh;
    };
    add(P.hullGeo, P.hullMat);
    add(P.copperGeo, P.copperMat);
    add(P.darkGeo, P.darkMat);
    add(P.plateGeo, P.plateMat);
    drone.thrusterMesh = add(P.thrusterGeo, P.thrusterMat);

    // Gyroscopic rings
    drone.ringPivot = new THREE.Group();
    const ring1 = new THREE.Mesh(P.ringGeometry, P.darkMat);
    ring1.rotation.x = Math.PI / 2;
    const ring2 = new THREE.Mesh(P.ringGeometry2, P.copperMat);
    ring2.rotation.y = 0.9;
    drone.ringPivot.add(ring1, ring2);
    drone.body.add(drone.ringPivot);

    // Optic lens (per-drone emissive material)
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#2b1206',
      emissive: '#ff6a2a',
      emissiveIntensity: 2.4,
      roughness: 0.18,
      metalness: 0.1
    });
    drone.lensMat = lensMat;
    drone.lens = new THREE.Mesh(P.lensGeometry, lensMat);
    drone.lens.position.set(0, 0.02, 0.472);
    drone.body.add(drone.lens);

    const opticGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: P.glowMap,
      color: '#ff7a3a',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.55
    }));
    opticGlow.position.set(0, 0.02, 0.53);
    opticGlow.scale.setScalar(0.5);
    drone.opticGlow = opticGlow;
    drone.body.add(opticGlow);

    // Thruster glows
    drone.thrusterGlows = [];
    for (let i = 0; i < 3; i++) {
      const a = [Math.PI * 0.5, Math.PI * 1.16, Math.PI * 1.84][i];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: P.glowMap,
        color: '#6feaff',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.55
      }));
      s.position.set(Math.sin(a) * 1.02, -0.36, Math.cos(a) * 1.02);
      s.scale.setScalar(0.34);
      drone.body.add(s);
      drone.thrusterGlows.push(s);
    }

    // Thin telegraph beam from optic toward the player. It lives under the
    // manager root so its endpoints stay in world space while the drone banks.
    const beamGeo = new THREE.CylinderGeometry(0.012, 0.026, 1, 6, 1, true);
    beamGeo.translate(0, 0.5, 0);
    drone.beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
      color: '#ff7546',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    drone.beam.visible = false;
    drone.beam.frustumCulled = false;
    this.root.add(drone.beam);

    this.root.add(drone.group);
    this.drones.push(drone);
    return drone;
  }

  spawnWave(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const [x, y, z] = this._spawnPoint(i, count);
      list.push(this.spawnAt(x, y, z));
    }
    return list;
  }

  _spawnPoint(index, count) {
    const theta = -1.15 + (index / Math.max(1, count - 1)) * 2.3 + this.rng.range(-0.1, 0.1);
    const radius = this.rng.range(WORLD.DRONE.spawnRadiusMin, WORLD.DRONE.spawnRadiusMax);
    return [
      Math.sin(theta) * radius,
      this.rng.range(9, 16),
      5 + Math.cos(theta) * radius
    ];
  }

  clearBolts() {
    for (const b of this.boltPool) {
      b.alive = false;
      b.group.visible = false;
    }
    this.bolts.length = 0;
  }

  _retire(drone) {
    this.root.remove(drone.group);
    this.root.remove(drone.beam);
    drone.beam.geometry.dispose();
    drone.beam.material.dispose();
    drone.lensMat.dispose();
    drone.opticGlow.material.dispose();
    for (const glow of drone.thrusterGlows) glow.material.dispose();
  }

  clearAll(explode = false) {
    for (const d of this.drones) {
      if (!d.alive) continue;
      d.alive = false;
      if (explode && this.vfx) this.vfx.droneExplosion(d.group.position, 1);
      this._retire(d);
    }
    this.drones.length = 0;
    this.clearBolts();
  }

  update(rawDt, playerPos, playerVel, state) {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;
    const playing = state === 'playing';
    const eye = _v1.set(playerPos.x, playerPos.y + WORLD.EYE_HEIGHT, playerPos.z);

    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      if (!d.alive) {
        this.drones.splice(i, 1);
        continue;
      }
      d.spawnT += dt;
      if (this.frozen) {
        d.group.updateWorldMatrix(true, true);
        continue;
      }
      const pos = d.group.position;
      const dx = playerPos.x - pos.x;
      const dz = playerPos.z - pos.z;
      const distH = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / distH;
      const dirZ = dz / distH;

      d.hitFlash = Math.max(0, d.hitFlash - dt * 4);
      d.fireCooldown -= dt;

      if (d.spawnT < 2.2) {
        // descend from insertion altitude while turning to face the watch
        d.vel.y = damp(d.vel.y, -2.6, 2, dt);
      }

      // --- steering: hold an orbit ring around the player, altitude banded
      const radialErr = distH - d.orbitR;
      const radialCmd = clamp(radialErr * 0.55, -6.5, 6.5);
      const tangentX = -dirZ * d.orbitDir;
      const tangentZ = dirX * d.orbitDir;
      const speedScale = playing ? 1 : 0.25;
      const tx = (dirX * radialCmd + tangentX * d.orbitSpeed) * speedScale;
      const tz = (dirZ * radialCmd + tangentZ * d.orbitSpeed) * speedScale;
      d.vel.x = damp(d.vel.x, tx, 1.6, dt);
      d.vel.z = damp(d.vel.z, tz, 1.6, dt);
      const hoverTarget = d.hoverY + Math.sin(this.time * 0.62 + d.phase) * 0.55;
      d.vel.y = damp(d.vel.y, (hoverTarget - pos.y) * 0.8, 1.4, dt);

      // separation
      for (const other of this.drones) {
        if (other === d || !other.alive) continue;
        const ox = pos.x - other.group.position.x;
        const oz = pos.z - other.group.position.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.001 && od < 2.6) {
          d.vel.x += (ox / od) * (2.6 - od) * 1.6 * dt;
          d.vel.z += (oz / od) * (2.6 - od) * 1.6 * dt;
        }
      }

      pos.x += d.vel.x * dt;
      pos.z += d.vel.z * dt;
      pos.y += d.vel.y * dt;
      const floor = groundY(pos.x, pos.z) + 1.9;
      if (pos.y < floor) {
        pos.y = floor;
        d.vel.y = Math.max(0, d.vel.y);
      }
      pos.y = Math.min(pos.y, 13.5);

      // --- facing & bank
      const yaw = Math.atan2(dx, dz);
      d.group.rotation.y = yaw;
      const yawRate = (yaw - d.lastYaw + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      d.lastYaw = yaw;
      d.bank = damp(d.bank, clamp(-yawRate * 6, -0.24, 0.24), 4, dt);
      const pitch = clamp(Math.atan2(pos.y - (playerPos.y + WORLD.EYE_HEIGHT), distH) * 0.55, -0.35, 0.3);
      d.body.rotation.x = damp(d.body.rotation.x, pitch, 4, dt);
      d.body.rotation.z = d.bank;
      d.body.position.y = Math.sin(this.time * 1.3 + d.phase) * 0.045;

      // rings spin; faster when charging
      const chargeAmt = d.teleT > 0 ? clamp(d.teleT / 0.8, 0, 1) : 0;
      d.ringPivot.rotation.y += dt * (1.1 + chargeAmt * 9);
      d.ringPivot.rotation.z = Math.sin(this.time * 0.4 + d.phase) * 0.35;

      // optic pulse
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.1 + d.phase);
      const flash = d.hitFlash;
      d.lensMat.emissiveIntensity = 1.8 + pulse * 0.9 + chargeAmt * 12 + flash * 6;
      d.opticGlow.material.opacity = 0.35 + pulse * 0.18 + chargeAmt * 0.7;
      d.opticGlow.scale.setScalar(0.42 + chargeAmt * 0.42 + flash * 0.3);
      for (let k = 0; k < d.thrusterGlows.length; k++) {
        const g = d.thrusterGlows[k];
        g.material.opacity = 0.4 + Math.sin(this.time * 6 + d.phase + k) * 0.08 + chargeAmt * 0.1;
      }

      d.group.updateWorldMatrix(true, true);

      // --- telegraph & fire
      const canFight = playing && d.spawnT > 2.0 && distH < 30 && distH > 5.5;
      let beamOn = false;
      if (canFight) {
        if (d.teleT > 0) {
          d.teleT -= dt;
          beamOn = true;
          if (d.teleT <= 0) {
            d.teleT = 0;
            this._fire(d, playerPos, playerVel, distH);
            d.fireCooldown = this.rng.range(2.7, 4.2) / (1 + (this.wave - 1) * 0.06);
          }
        } else if (d.fireCooldown <= 0) {
          d.teleT = 0.82;
          d.fireCooldown = 999; // gate until the shot resolves
          this.audio?.playDroneCharge(pos);
        }
      } else {
        if (d.teleT > 0 || d.fireCooldown > 900) d.fireCooldown = 1.2;
        d.teleT = 0;
      }

      if (beamOn) {
        const optic = _v2.set(0, 0.02, 0.53).applyMatrix4(d.body.matrixWorld);
        const len = optic.distanceTo(eye);
        d.beam.visible = true;
        d.beam.position.copy(optic);
        d.beam.scale.set(1, Math.max(0.001, len), 1);
        d.beam.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          _v3.copy(eye).sub(optic).normalize()
        );
        d.beam.material.opacity = 0.14 + (1 - clamp(d.teleT / 0.82, 0, 1)) * 0.42;
      } else if (d.beam.visible) {
        d.beam.visible = false;
      }
    }

    // --- bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (!b.alive) {
        this.bolts.splice(i, 1);
        continue;
      }
      b.life -= dt;
      b.group.position.addScaledVector(b.velocity, dt);
      const p = b.group.position;
      const ground = groundY(p.x, p.z);
      let dead = false;
      if (p.y <= ground + 0.06) {
        this.vfx?.snowImpact(new THREE.Vector3(p.x, ground + 0.04, p.z), 0.7);
        dead = true;
      }
      if (!dead) {
        const eyeNow = _v1.set(playerPos.x, playerPos.y + WORLD.EYE_HEIGHT - 0.1, playerPos.z);
        if (p.distanceTo(eyeNow) < 0.56) {
          if (this.onPlayerHit) this.onPlayerHit(b.damage, p);
          this.vfx?.playerHit(p);
          dead = true;
        }
      }
      if (b.life <= 0 || dead) {
        b.alive = false;
        b.group.visible = false;
        if (this.bolts[i] === b) this.bolts.splice(i, 1);
      }
    }
  }

  _fire(d, playerPos, playerVel, distH) {
    const optic = _v2.set(0, 0.02, 0.53).applyMatrix4(d.body.matrixWorld).clone();
    const speed = 14.5 + Math.min(4, (this.wave - 1) * 0.35);
    d.boltSpeed = speed;
    const lead = 0.55 * (distH / speed);
    const target = new THREE.Vector3(
      playerPos.x + playerVel.x * lead,
      playerPos.y + WORLD.EYE_HEIGHT - 0.1 + playerVel.y * lead,
      playerPos.z + playerVel.z * lead
    );
    target.x += this.rng.range(-0.5, 0.5);
    target.y += this.rng.range(-0.3, 0.3);
    target.z += this.rng.range(-0.5, 0.5);
    const b = this._spawnBolt(optic, target, speed, 9 + Math.floor(this.wave / 3));
    this.bolts.push(b);
    this.audio?.playDroneShot(optic);
    this.onShotFired?.(d);
  }

  /** Ray-sphere hit against hull + crit optic. Returns nearest hit. */
  raycast(origin, dir, maxDist = 120) {
    let best = null;
    for (const d of this.drones) {
      if (!d.alive) continue;
      d.group.updateWorldMatrix(true, true);
      const center = _v1.set(0, 0.12, 0).applyMatrix4(d.body.matrixWorld);
      const tBody = raySphere(origin, dir, center, 0.55);
      const opticCenter = _v2.set(0, 0.02, 0.5).applyMatrix4(d.body.matrixWorld);
      const tOptics = raySphere(origin, dir, opticCenter, 0.17);
      if (tBody === null && tOptics === null) continue;
      const crit = tOptics !== null && (tBody === null || tOptics <= tBody + 0.06);
      const t = crit ? tOptics : tBody;
      if (t === null || t > maxDist) continue;
      if (!best || t < best.t) {
        best = {
          drone: d,
          t,
          crit,
          point: origin.clone().addScaledVector(dir, t)
        };
      }
    }
    return best;
  }

  /** Apply damage; returns { killed, crit } or null if that drone is gone. */
  damage(drone, amount, point, crit) {
    if (!drone.alive) return null;
    drone.hp -= amount;
    drone.hitFlash = 1;
    if (drone.hp <= 0) {
      drone.alive = false;
      const deathPos = drone.group.position.clone();
      this._retire(drone);
      const idx = this.drones.indexOf(drone);
      if (idx >= 0) this.drones.splice(idx, 1);
      this.vfx?.droneExplosion(deathPos, 1);
      this.audio?.playDroneExplosion(deathPos);
      this.onKill?.(drone, point, crit);
      return { killed: true, crit };
    }
    this.vfx?.hitSparks(point, crit);
    this.audio?.playMetalHit(point);
    return { killed: false, crit };
  }

  aliveCount() {
    return this.drones.filter((d) => d.alive).length;
  }

  getState() {
    return {
      wave: this.wave,
      alive: this.aliveCount(),
      drones: this.drones.map((d) => ({
        hp: d.hp,
        maxHp: d.maxHp,
        position: d.group.position.toArray(),
        orbited: d.spawnT > 2
      })),
      bolts: this.bolts.length
    };
  }

  nearestTo(point) {
    let best = null;
    let bd = Infinity;
    for (const d of this.drones) {
      const dist = d.group.position.distanceTo(point);
      if (dist < bd) {
        bd = dist;
        best = d;
      }
    }
    return best ? { drone: best, dist: bd } : null;
  }
}
