import * as THREE from 'three';
import { RNG } from '../core/rng.js';
import { clamp, damp, mix } from '../core/layout.js';
import {
  roundedBox, latheProfile, arcTorus, mergeGeos, paintPatina
} from '../craft/geo.js';

/**
 * VLK-7 — first-person rail rifle. Hero viewmodel (machined receiver, vented
 * shroud, exposed cyan energy cell, holographic sight), spring-damped ADS,
 * recoil, sprint pose, reload choreography, muzzle flash, and hitscan dispatch.
 */
export class Rifle {
  constructor(camera, assets, opts = {}) {
    this.camera = camera;
    this.audio = opts.audio || null;
    this.controller = opts.controller || null;
    this.onShoot = opts.onShoot || null;
    this.rng = new RNG(0x564c4b37);

    this.magSize = 24;
    this.ammo = this.magSize;
    this.reloadTime = 1.62;
    this.reloading = false;
    this.reloadT = 0;
    this.fireInterval = 0.112;
    this.cooldown = 0;
    this.bloom = 0;
    this.aimT = 0;
    this.sprintT = 0;
    this.firing = false;
    this.active = false;
    this.shots = 0;
    this.hits = 0;
    this.kickZ = 0;
    this.kickRot = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.flashT = 0;
    this.dryCooldown = 0;
    this.elapsed = 0;
    this.lastYaw = camera.rotation.y;
    this.lastPitch = camera.rotation.x;
    this._tmpPos = new THREE.Vector3();

    this.group = new THREE.Group();
    this.group.name = 'viewmodel-vlk7';
    this.group.visible = false;
    camera.add(this.group);

    this._build(assets);
    this._bindEvents();
  }

  _build(libs) {
    const gunmetalGeos = [];
    const polymerGeos = [];
    const copperGeos = [];
    const magGeos = [];

    const gunmetalMat = new THREE.MeshStandardMaterial({
      map: libs.steel.map,
      normalMap: libs.steel.normalMap,
      roughnessMap: libs.steel.roughnessMap,
      color: '#c4d4e2',
      roughness: 1,
      metalness: 0.7,
      vertexColors: true
    });
    gunmetalMat.normalScale.set(0.5, 0.5);
    gunmetalMat.envMapIntensity = 2.0;

    // Bare machined edges: a second, tighter metal so the receiver and shroud
    // keep a readable outline when the optic is centered in ADS.
    const edgeMat = new THREE.MeshStandardMaterial({
      map: libs.steel.map,
      normalMap: libs.steel.normalMap,
      roughnessMap: libs.steel.roughnessMap,
      color: '#aebfce',
      roughness: 1,
      metalness: 0.9,
      envMapIntensity: 2.4
    });
    edgeMat.normalScale.set(0.35, 0.35);
    const edgeGeos = [];

    const polymerMat = new THREE.MeshStandardMaterial({
      map: libs.steel.map,
      normalMap: libs.steel.normalMap,
      roughnessMap: libs.steel.roughnessMap,
      color: '#37414c',
      roughness: 1,
      metalness: 0.25,
      vertexColors: true
    });

    const copperMat = new THREE.MeshStandardMaterial({
      map: libs.copper.map,
      normalMap: libs.copper.normalMap,
      roughnessMap: libs.copper.roughnessMap,
      color: '#c99768',
      roughness: 1,
      metalness: 0.78
    });

    const glowMat = new THREE.MeshBasicMaterial({
      color: '#78ecff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const put = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
      paintPatina(geo, { wear: 0.5, cavity: 0.28 });
      if (rx) geo.rotateX(rx);
      if (ry) geo.rotateY(ry);
      if (rz) geo.rotateZ(rz);
      geo.translate(x, y, z);
      list.push(geo);
      return geo;
    };

    // Receiver, rail, shroud, barrel
    put(gunmetalGeos, roundedBox(0.072, 0.096, 0.3, 0.014, 3), 0, 0, -0.02);
    put(gunmetalGeos, roundedBox(0.05, 0.024, 0.26, 0.008, 2), 0, 0.062, -0.03);
    for (let i = 0; i < 9; i++) {
      put(polymerGeos, roundedBox(0.03, 0.0026, 0.0075, 0.0008, 1), 0, 0.0755, 0.062 - i * 0.022);
    }
    // Vented barrel shroud (32-seg), rings, dark vent insets
    {
      const shroud = new THREE.CylinderGeometry(0.031, 0.029, 0.28, 32, 1, false);
      shroud.rotateX(Math.PI / 2);
      put(gunmetalGeos, shroud, 0, 0.012, -0.29);
      for (const rz of [-0.18, -0.24, -0.30, -0.36]) {
        const ring = arcTorus(0.034, 0.0055, Math.PI * 2, 32, 6);
        ring.translate(0, 0.012, rz);
        gunmetalGeos.push(ring);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const vent = roundedBox(0.004, 0.014, 0.045, 0.002, 1);
          vent.translate(side * 0.031, 0.012, -0.22 - i * 0.06);
          polymerGeos.push(vent);
        }
      }
      // inner barrel tip and muzzle energy ring
      const inner = new THREE.CylinderGeometry(0.013, 0.013, 0.09, 32);
      inner.rotateX(Math.PI / 2);
      put(polymerGeos, inner, 0, 0.012, -0.435);
      const muzzleGlow = arcTorus(0.017, 0.0035, Math.PI * 2, 32, 6);
      muzzleGlow.translate(0, 0.012, -0.472);
      this.muzzleGlow = new THREE.Mesh(muzzleGlow, glowMat);
      this.group.add(this.muzzleGlow);
    }
    // Pronged flash hider
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prong = roundedBox(0.01, 0.01, 0.05, 0.003, 1);
      prong.translate(Math.cos(a) * 0.022, 0.012 + Math.sin(a) * 0.022, -0.475);
      gunmetalGeos.push(prong);
    }
    put(copperGeos, latheProfile([[0.036, 0], [0.033, 0.02], [0.038, 0.045], [0.03, 0.06]], 32), 0, 0.012, -0.458, Math.PI / 2);

    // Energy cell below the shroud: glass sleeve around a blazing cyan core
    {
      const cellCore = new THREE.CylinderGeometry(0.018, 0.018, 0.15, 32);
      cellCore.rotateX(Math.PI / 2);
      const coreMat = new THREE.MeshStandardMaterial({
        color: '#0b343c',
        emissive: '#54e6ff',
        emissiveIntensity: 7,
        roughness: 0.3
      });
      this.cellCore = new THREE.Mesh(cellCore, coreMat);
      this.cellCore.position.set(0, -0.052, -0.165);
      this.group.add(this.cellCore);

      const sleeve = new THREE.CylinderGeometry(0.028, 0.028, 0.17, 32, 1, true);
      sleeve.rotateX(Math.PI / 2);
      const sleeveMat = new THREE.MeshPhysicalMaterial({
        color: '#b8dbe4',
        metalness: 0,
        roughness: 0.04,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const sleeveMesh = new THREE.Mesh(sleeve, sleeveMat);
      sleeveMesh.position.set(0, -0.052, -0.165);
      this.group.add(sleeveMesh);
      for (const cz of [-0.085, -0.245]) {
        const cap = new THREE.CylinderGeometry(0.034, 0.034, 0.024, 32);
        cap.rotateX(Math.PI / 2);
        put(copperGeos, cap, 0, -0.052, cz);
      }
    }

    // Grip, trigger guard, trigger
    put(polymerGeos, roundedBox(0.046, 0.125, 0.062, 0.012, 3), 0, -0.1, 0.075, 0.24);
    {
      const guard = arcTorus(0.045, 0.007, Math.PI, 28, 6);
      guard.rotateY(Math.PI / 2);
      guard.rotateZ(Math.PI / 2);
      guard.translate(0, -0.062, 0.02);
      gunmetalGeos.push(guard);
      const trigger = roundedBox(0.012, 0.03, 0.012, 0.004, 1);
      trigger.rotateX(-0.2);
      trigger.translate(0, -0.058, 0.025);
      gunmetalGeos.push(trigger);
    }
    // Compact rear cap instead of a full stock: it keeps the receiver's
    // silhouette clean and avoids a near-camera mass blocking the ADS view.
    put(polymerGeos, roundedBox(0.058, 0.078, 0.04, 0.012, 3), 0, -0.022, 0.125, -0.05);
    put(copperGeos, roundedBox(0.04, 0.012, 0.026, 0.004, 2), 0, 0.02, 0.14);
    put(polymerGeos, roundedBox(0.044, 0.016, 0.05, 0.006, 2), 0, -0.062, 0.125);
    // Charging handle & ejection port
    put(gunmetalGeos, roundedBox(0.05, 0.016, 0.016, 0.005, 1), 0.055, 0.03, 0.02);
    put(polymerGeos, roundedBox(0.002, 0.03, 0.08, 0.001, 1), 0.037, 0.03, -0.02);

    // Holographic sight: open frame with a floating cyan reticle
    put(gunmetalGeos, roundedBox(0.066, 0.016, 0.07, 0.006, 2), 0, 0.086, -0.03);
    for (const sx of [-1, 1]) {
      put(gunmetalGeos, roundedBox(0.012, 0.055, 0.016, 0.004, 1), sx * 0.027, 0.118, -0.02);
    }
    put(gunmetalGeos, roundedBox(0.066, 0.012, 0.016, 0.004, 1), 0, 0.145, -0.02);
    {
      const ring = new THREE.RingGeometry(0.0125, 0.0155, 40);
      const ringMesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({
        color: '#7ff0ff',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      }));
      ringMesh.position.set(0, 0.118, -0.026);
      this.group.add(ringMesh);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0018, 16), glowMat.clone());
      dot.position.set(0, 0.118, -0.026);
      this.group.add(dot);
      this.reticleGroup = new THREE.Group();
      const crossV = new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.02), glowMat.clone());
      crossV.position.set(0, 0.118, -0.027);
      crossV.name = 'optic-cross-v';
      const crossH = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.0016), glowMat.clone());
      crossH.position.set(0, 0.118, -0.027);
      crossH.name = 'optic-cross-h';
      this.reticleGroup.add(crossV, crossH);
      this.group.add(this.reticleGroup);

      // Thin illuminated trim on the rear of the open sight frame so the
      // housing reads against a dark sky instead of becoming a black slab.
      const trimMat = new THREE.MeshBasicMaterial({
        color: '#5fe8ff',
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      for (const sx of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.0035, 0.046), trimMat);
        strip.position.set(sx * 0.027, 0.118, -0.0116);
        this.group.add(strip);
      }
      const topStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.0028), trimMat.clone());
      topStrip.position.set(0, 0.1395, -0.0116);
      topStrip.material.opacity = 0.4;
      this.group.add(topStrip);
    }

    // Side rails and small greebles
    for (let i = 0; i < 4; i++) {
      put(gunmetalGeos, roundedBox(0.006, 0.018, 0.035, 0.002, 1), -0.04, -0.01, -0.12 - i * 0.045);
    }
    put(copperGeos, roundedBox(0.03, 0.014, 0.05, 0.004, 1), 0.04, -0.032, -0.12);

    // Long catch-light rails along both receiver flanks and the shroud crown.
    for (const sx of [-1, 1]) {
      const flank = roundedBox(0.0032, 0.005, 0.205, 0.0012, 1);
      flank.translate(sx * 0.0335, 0.0505, -0.155);
      edgeGeos.push(flank);
      const shroud = roundedBox(0.0025, 0.0035, 0.19, 0.001, 1);
      shroud.translate(sx * 0.022, 0.0405, -0.295);
      edgeGeos.push(shroud);
      const rearRail = roundedBox(0.0028, 0.004, 0.03, 0.001, 1);
      rearRail.translate(sx * 0.024, 0.02, 0.126);
      edgeGeos.push(rearRail);
    }
    // Two dim cyan bands on the shroud so the barrel axis stays legible.
    const bandMat = new THREE.MeshBasicMaterial({
      color: '#66e8ff',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (const bz of [-0.225, -0.345]) {
      const band = new THREE.Mesh(arcTorus(0.0335, 0.0022, Math.PI * 2, 32, 4), bandMat);
      band.position.set(0, 0.012, bz);
      this.group.add(band);
    }
    // Machined backstrap plate on the grip: the lower receiver is the last
    // broad dark mass left in the ADS silhouette, so give it a catch-light
    // break and a small charge LED.
    {
      const backstrap = roundedBox(0.032, 0.088, 0.009, 0.005, 2);
      paintPatina(backstrap, { wear: 0.55, cavity: 0.35 });
      backstrap.rotateX(0.24);
      backstrap.translate(0, -0.106, 0.108);
      edgeGeos.push(backstrap);
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 20), bandMat.clone());
      led.position.set(0, -0.096, 0.1145);
      led.rotation.x = 0.24;
      this.group.add(led);
    }

    // Magazine (separate for reload animation)
    {
      const mag = roundedBox(0.046, 0.12, 0.075, 0.01, 3);
      paintPatina(mag, { wear: 0.42, cavity: 0.3 });
      mag.rotateX(0.2);
      mag.translate(0, -0.095, -0.015);
      magGeos.push(mag);
      const magBase = roundedBox(0.052, 0.018, 0.082, 0.006, 2);
      paintPatina(magBase, { wear: 0.5, cavity: 0.3 });
      magBase.rotateX(0.2);
      magBase.translate(0, -0.155, -0.004);
      magGeos.push(magBase);
      this.magazine = new THREE.Mesh(mergeGeos(magGeos), polymerMat);
      this.magazine.name = 'rifle-magazine';
      this.group.add(this.magazine);
      // Two dim charge-meter dashes on the magazine's rear face; they read in
      // ADS where the magazine otherwise becomes a featureless dark mass.
      for (const [my, mz] of [[-0.072, 0.0275], [-0.116, 0.0185]]) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.0038), new THREE.MeshBasicMaterial({
          color: '#66e8ff',
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        dash.position.set(0, my, mz);
        this.magazine.add(dash);
      }
    }

    const metal = new THREE.Mesh(mergeGeos(gunmetalGeos), gunmetalMat);
    metal.name = 'rifle-metal';
    this.group.add(metal);
    const polymer = new THREE.Mesh(mergeGeos(polymerGeos), polymerMat);
    polymer.name = 'rifle-polymer';
    this.group.add(polymer);
    const copper = new THREE.Mesh(mergeGeos(copperGeos), copperMat);
    copper.name = 'rifle-copper';
    this.group.add(copper);
    const edges = new THREE.Mesh(mergeGeos(edgeGeos), edgeMat);
    edges.name = 'rifle-edge-highlights';
    this.group.add(edges);

    // Muzzle flash sprite + socket + flash light
    this.muzzleSocket = new THREE.Object3D();
    this.muzzleSocket.position.set(0, 0.012, -0.5);
    this.group.add(this.muzzleSocket);

    const flashMat = new THREE.SpriteMaterial({
      map: libs.glowMap,
      color: '#bff4ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0
    });
    this.flashSprite = new THREE.Sprite(flashMat);
    this.flashSprite.position.set(0, 0.012, -0.52);
    this.flashSprite.scale.setScalar(0.26);
    this.group.add(this.flashSprite);

    this.cellGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: libs.glowMap,
      color: '#4fe4ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.5
    }));
    this.cellGlow.position.set(0, -0.052, -0.165);
    this.cellGlow.scale.setScalar(0.16);
    this.group.add(this.cellGlow);

    this.flashLight = new THREE.PointLight('#a5efff', 0, 7, 2);
    this.muzzleSocket.add(this.flashLight);

    // Compact fill so the hero weapon reads against the night
    const vmLight = new THREE.PointLight('#dfeaff', 6.2, 2.4, 2);
    vmLight.position.set(0.12, 0.2, -0.03);
    this.camera.add(vmLight);
    this.viewLight = vmLight;

    // Pull the viewmodel back a touch and shrink it so the optic, shroud, and
    // energy cell read as a crafted instrument instead of filling the frame.
    this.group.scale.setScalar(0.86);
    this.basePos = new THREE.Vector3(0.24, -0.205, -0.5);
    // A slight right-hand bias and yaw in ADS keeps the shroud, cell, and
    // receiver from collapsing into one centered stack of boxes.
    this.adsPos = new THREE.Vector3(0.004, -0.107, -0.53);
    this.sprintPos = new THREE.Vector3(0.27, -0.27, -0.49);
    this.group.position.copy(this.basePos);
    this.group.rotation.set(0, 0.02, 0);
  }

  _bindEvents() {
    // Pointer lock and free look both fire on press. Only the deliberate
    // post-Esc drag mode defers to mouseup, so a look-drag can never shoot.
    let pendingClick = null;
    const dragLook = () => this.controller && this.controller.lookMode === 'drag';
    window.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button !== 0 || !e.target || e.target.tagName !== 'CANVAS') return;
      if (dragLook() && !document.pointerLockElement) {
        pendingClick = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      } else {
        this.firing = true;
        this.tryFire();
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!pendingClick) return;
      pendingClick.moved = Math.max(
        pendingClick.moved,
        Math.hypot(e.clientX - pendingClick.x, e.clientY - pendingClick.y)
      );
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      this.firing = false;
      const p = pendingClick;
      pendingClick = null;
      if (p && this.active && p.moved < 6 && performance.now() - p.t < 450) this.tryFire();
    });
    // Releasing the button outside the window never reaches us. Drop the
    // trigger when the cursor leaves, or the rifle keeps firing into the snow.
    window.addEventListener('lookpointerleave', () => {
      this.firing = false;
      pendingClick = null;
    });
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'KeyR') this.startReload();
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) this.firing = false;
    });
  }

  setActive(flag) {
    this.active = flag;
    this.group.visible = flag;
    if (!flag) {
      this.firing = false;
      this.reloading = false;
      this.reloadT = 0;
    }
  }

  startReload() {
    if (!this.active || this.reloading || this.ammo >= this.magSize) return;
    this.reloading = true;
    this.reloadT = 0;
    this.firing = false;
    this.audio?.playReload();
  }

  spreadRad() {
    const base = mix(0.0115, 0.0021, this.aimT);
    return base + this.bloom + this.sprintT * 0.01;
  }

  tryFire() {
    if (!this.active || this.reloading) return;
    if (this.cooldown > 0) return;
    if (this.ammo <= 0) {
      if (this.dryCooldown <= 0) {
        this.dryCooldown = 0.3;
        this.audio?.playDryFire();
      }
      this.startReload();
      return;
    }

    this.ammo--;
    this.shots++;
    this.cooldown = this.fireInterval;
    this.bloom = Math.min(0.014, this.bloom + 0.0034);
    this.flashT = 0.055;
    this.kickZ = 0.055;
    this.kickRot = 0.075;
    this.audio?.playShot(this.aimT);

    const adsFactor = this.aimT;
    const recoilPitch = (0.0085 + this.rng.next() * 0.004) * (1 - adsFactor * 0.42);
    const recoilYaw = (this.rng.next() - 0.5) * 0.0055 * (1 - adsFactor * 0.5);
    this.controller?.kick(recoilPitch, recoilYaw);
    this.controller?.shake(0.16 * (1 - adsFactor * 0.5));

    // Aim ray with seeded cone spread
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const spread = this.spreadRad();
    const theta = this.rng.next() * Math.PI * 2;
    const r = Math.sqrt(this.rng.next()) * spread;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    dir.addScaledVector(right, Math.cos(theta) * r).addScaledVector(up, Math.sin(theta) * r).normalize();
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const muzzle = this.muzzleSocket.getWorldPosition(new THREE.Vector3());

    if (this.onShoot) this.onShoot({ origin, dir, muzzle, ads: this.aimT });
  }

  update(rawDt, ctx = {}) {
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.dryCooldown = Math.max(0, this.dryCooldown - dt);
    this.flashT = Math.max(0, this.flashT - dt);
    this.bloom = damp(this.bloom, 0, 5.5, dt);

    const wantAim = Boolean(ctx.aiming) && !this.reloading;
    this.aimT = damp(this.aimT, wantAim ? 1 : 0, 15, dt);
    this.sprintT = damp(this.sprintT, ctx.sprinting ? 1 : 0, 8, dt);
    if (this.controller) {
      this.controller.setLookScale(mix(1, 0.55, this.aimT));
      this.controller.setFovTarget(mix(74, 55, this.aimT));
    }

    if (this.firing && this.active) this.tryFire();

    // Reload choreography
    if (this.reloading) {
      this.reloadT += dt;
      if (this.reloadT >= this.reloadTime) {
        this.reloading = false;
        this.reloadT = 0;
        this.ammo = this.magSize;
        this.audio?.playReloadEnd();
      }
    }

    // Viewmodel spring offsets
    this.kickZ = damp(this.kickZ, 0, 11, dt);
    this.kickRot = damp(this.kickRot, 0, 9, dt);

    // Look-lag sway
    const yaw = this.camera.rotation.y;
    const pitch = this.camera.rotation.x;
    let dYaw = yaw - this.lastYaw;
    let dPitch = pitch - this.lastPitch;
    if (Math.abs(dYaw) > 1.5) dYaw = 0; // wrapped past ±π
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.swayX = damp(this.swayX, clamp(dYaw * 0.9, -0.03, 0.03), 9, dt);
    this.swayY = damp(this.swayY, clamp(-dPitch * 0.9, -0.03, 0.03), 9, dt);

    const t = this.elapsed;
    const breathe = Math.sin(t * 1.4) * 0.0018;
    const bob = ctx.speed > 0.5 ? Math.sin(t * 9.5) * 0.004 * Math.min(1, ctx.speed / 4.2) : 0;

    const p = this._tmpPos
      .copy(this.basePos)
      .lerp(this.adsPos, this.aimT)
      .lerp(this.sprintPos, this.sprintT * (1 - this.aimT * 0.7));
    p.x += this.swayX * (1 - this.aimT * 0.75);
    p.y += this.swayY * (1 - this.aimT * 0.75) + breathe + bob - this.sprintT * 0.004;
    p.z += this.kickZ * (0.7 + 0.3 * this.aimT);

    this.group.position.copy(p);
    this.group.rotation.x = this.kickRot + this.sprintT * 0.36 + this.swayY * 1.2;
    this.group.rotation.y = 0.02 + this.aimT * 0.115 + this.swayX * 1.1 - this.sprintT * 0.25;
    this.group.rotation.z = this.sprintT * 0.22 + this.swayX * 0.6 + this.aimT * 0.03;

    // Muzzle flash envelope
    const flashAmt = this.flashT > 0 ? this.flashT / 0.055 : 0;
    this.flashSprite.material.opacity = flashAmt * 0.9;
    this.flashSprite.scale.setScalar(0.18 + flashAmt * 0.24);
    this.flashLight.intensity = flashAmt * 55;
    this.muzzleGlow.material.opacity = 0.35 + Math.sin(t * 7) * 0.12 + flashAmt * 0.5;
    this.cellCore.material.emissiveIntensity = 5.5 + Math.sin(t * 2.3) * 0.7 + this.aimT * 1.4;
    this.cellGlow.material.opacity = 0.4 + Math.sin(t * 2.7) * 0.1;
    this.reticleGroup.visible = this.aimT > 0.25;

    // Reload pose & magazine swap
    if (this.reloading) {
      const u = clamp(this.reloadT / this.reloadTime, 0, 1);
      const dip = Math.sin(Math.min(1, u * 1.6) * Math.PI) * 0.8 + (u > 0.15 && u < 0.75 ? 0.25 : 0);
      this.group.rotation.x += dip * 0.55;
      this.group.rotation.y += dip * 0.35;
      this.group.rotation.z += dip * 0.5;
      this.group.position.y -= dip * 0.11;
      this.group.position.x -= dip * 0.03;
      const magDrop = u < 0.25 ? 0 : u < 0.55 ? (u - 0.25) / 0.3 : u < 0.78 ? 1 - (u - 0.55) / 0.23 : 0;
      this.magazine.position.y = -magDrop * 0.22;
      this.magazine.position.z = -magDrop * 0.06;
      this.magazine.visible = !(u > 0.26 && u < 0.5);
    } else {
      this.magazine.position.set(0, 0, 0);
      this.magazine.visible = true;
    }
  }

  getState() {
    return {
      ammo: this.ammo,
      magSize: this.magSize,
      reloading: this.reloading,
      reloadProgress: this.reloading ? clamp(this.reloadT / this.reloadTime, 0, 1) : 0,
      aiming: this.aimT,
      spread: this.spreadRad(),
      shots: this.shots,
      hits: this.hits
    };
  }

  setAmmo(n) {
    this.ammo = clamp(Math.floor(n), 0, this.magSize);
  }

  reloadNow() {
    this.reloading = false;
    this.ammo = this.magSize;
  }

  recordHit(crit = false) {
    this.hits++;
    this.audio?.playHit(crit);
  }
}
