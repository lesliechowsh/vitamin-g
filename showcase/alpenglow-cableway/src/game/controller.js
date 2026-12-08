import * as THREE from 'three';
import {
  WORLD, HARP_DEFS, clamp, damp, clampPlayerToWalkable, floorHeightAt, surfaceTypeAt
} from '../core/layout.js';

export class FirstPersonController {
  constructor(camera, domElement, audio) {
    this.camera = camera;
    this.domElement = domElement;
    this.audio = audio;

    this.active = false;
    this.keys = new Set();
    this.dragging = false;
    this.lastMouse = { x: 0, y: 0 };

    // HUD refs
    this.elHud = document.getElementById('hud');
    this.elObj = document.getElementById('hud-objective');
    this.elPrompt = document.getElementById('hud-prompt');
    this.elControls = document.getElementById('hud-controls');
    this.elPips = [
      document.getElementById('pip-0'),
      document.getElementById('pip-1'),
      document.getElementById('pip-2')
    ];
    this.elPipDock = document.getElementById('pip-dock');

    this.reset();
    this._bindEvents();
  }

  reset() {
    this.pos = new THREE.Vector3(-0.3, floorHeightAt(-0.3, -21.2), -21.2);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; // Facing +Z along the ridge trail toward harps & terminus
    this.pitch = -0.04;
    this.stridePhase = 0;
    this.lastStepHalf = 0;
    this.hasMoved = false;

    // Gameplay puzzle state
    this.harpTensions = HARP_DEFS.map((h) => h.initTension);
    this.harpLocked = [false, false, false];
    this.brakeEngaged = 0.0;
    this.gondolaProgress = 0.05; // Slowly ascending as player tunes harps, docks smoothly when brake engaged!
    this.docked = false;
    this.activeTarget = null;

    this._syncHUD();
  }

  setActive(flag) {
    this.active = flag;
    if (this.elHud) {
      this.elHud.classList.toggle('active', flag);
    }
    if (!flag && document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }
    this._syncHUD();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE') {
        this.audio?.ensureStarted();
        this.interact();
      }
      if (e.code === 'KeyR') {
        this.reset();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      this.audio?.ensureStarted();
      this.dragging = true;
      this.lastMouse.x = e.clientX;
      this.lastMouse.y = e.clientY;
      // Optional pointer lock if user clicks canvas directly (also supports click-drag fallback!)
      if (e.button === 0 && !document.pointerLockElement && this.domElement.requestPointerLock) {
        try {
          const p = this.domElement.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch {
          // Headless/sandboxed fallback stays on click-drag seamlessly
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === this.domElement) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.25, 1.25);
      } else if (this.dragging) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this.yaw -= dx * 0.0042;
        this.pitch = clamp(this.pitch - dy * 0.0042, -1.25, 1.25);
      }
    });
  }

  /**
   * Tune nearby Aeolian harp or engage the dock brake-clutch.
   */
  interact() {
    const target = this._findInteractTarget();
    if (!target) return false;

    if (target.type === 'harp') {
      const i = target.index;
      const def = HARP_DEFS[i];
      if (!this.harpLocked[i]) {
        // Step tension toward harmonic lock (2-3 crisp turns or direct snap within threshold)
        const cur = this.harpTensions[i];
        const delta = def.targetTension - cur;
        if (Math.abs(delta) <= 0.24) {
          this.harpTensions[i] = def.targetTension;
          this.harpLocked[i] = true;
        } else {
          this.harpTensions[i] = cur + Math.sign(delta) * 0.22;
        }
        this.audio?.playLever(i, this.harpLocked[i]);
      }
      this._syncHUD();
      return true;
    }

    if (target.type === 'brake') {
      const allLocked = this.harpLocked.every(Boolean);
      if (allLocked && this.brakeEngaged < 0.5) {
        this.brakeEngaged = 1.0;
        this.audio?.playBrakeClutch();
      } else {
        this.audio?.playLever(1, false);
      }
      this._syncHUD();
      return true;
    }
    return false;
  }

  _findInteractTarget() {
    let best = null;
    let bestDist = 2.65;
    for (let i = 0; i < HARP_DEFS.length; i++) {
      const h = HARP_DEFS[i];
      const d = Math.hypot(this.pos.x - h.x, this.pos.z - h.z);
      if (d < bestDist) {
        bestDist = d;
        best = { type: 'harp', index: i, dist: d, label: h.name };
      }
    }
    const db = Math.hypot(this.pos.x - WORLD.BRAKE_POS[0], this.pos.z - WORLD.BRAKE_POS[2]);
    if (db < bestDist) {
      best = { type: 'brake', dist: db, label: 'Cable Brake-Clutch' };
    }
    return best;
  }

  _syncHUD() {
    if (!this.elHud) return;
    const lockedCount = this.harpLocked.filter(Boolean).length;
    const allLocked = lockedCount === 3;

    for (let i = 0; i < 3; i++) {
      this.elPips[i]?.classList.toggle('locked', this.harpLocked[i]);
    }
    this.elPipDock?.classList.toggle('locked', this.docked);

    if (this.elObj) {
      if (this.docked) {
        this.elObj.textContent = 'Gondola docked safely at Krongrat Terminus';
      } else if (this.brakeEngaged > 0.5) {
        this.elObj.textContent = 'Brake-clutch engaged — gondola docking at platform…';
      } else if (allLocked) {
        this.elObj.textContent = 'Harps in harmonic lock — engage the dock brake-clutch';
      } else {
        this.elObj.textContent = `Tune the three Aeolian harps (${lockedCount}/3 locked)`;
      }
    }

    if (this.elControls && this.hasMoved) {
      this.elControls.classList.add('faded');
    } else if (this.elControls) {
      this.elControls.classList.remove('faded');
    }
  }

  update(rawDt, reducedMotion = false) {
    if (!this.active) return;
    const dt = Math.min(rawDt, 0.05);

    // Movement input
    const fwdInput = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0)
                   - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strInput = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0)
                   - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    // Note: yaw=Math.PI faces +Z; standard forward dir = (-sin(yaw), -cos(yaw))
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = fwdX * fwdInput + rightX * strInput;
    let mz = fwdZ * fwdInput + rightZ * strInput;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 1e-4) {
      mx /= mLen;
      mz /= mLen;
      if (!this.hasMoved) {
        this.hasMoved = true;
        this._syncHUD();
      }
    }

    const speed = sprint ? 6.2 : 3.8;
    this.vel.x = damp(this.vel.x, mx * speed, 14, dt);
    this.vel.z = damp(this.vel.z, mz * speed, 14, dt);

    const nextX = this.pos.x + this.vel.x * dt;
    const nextZ = this.pos.z + this.vel.z * dt;
    const [cx, cz] = clampPlayerToWalkable(nextX, nextZ, 0.34, this.docked);
    this.pos.x = cx;
    this.pos.z = cz;

    const targetY = floorHeightAt(this.pos.x, this.pos.z);
    this.pos.y = damp(this.pos.y, targetY, 16, dt);

    // Stride head-bob & surface-aware footsteps
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    let bobY = 0;
    if (horizSpeed > 0.45) {
      this.stridePhase += horizSpeed * dt * 2.1;
      const halfStep = Math.floor(this.stridePhase / Math.PI);
      if (halfStep !== this.lastStepHalf) {
        this.lastStepHalf = halfStep;
        this.audio?.playFootstep(surfaceTypeAt(this.pos.x, this.pos.z));
      }
      if (!reducedMotion) {
        bobY = Math.sin(this.stridePhase * 2) * 0.032 * Math.min(1, horizSpeed / 3.8);
      }
    }

    // Apply camera transform
    this.camera.position.set(this.pos.x, this.pos.y + WORLD.EYE_HEIGHT + bobY, this.pos.z);
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Gondola progression: advances gently with locked harps (0.05 -> 0.55), docks to 1.0 when brake engaged!
    const lockedCount = this.harpLocked.filter(Boolean).length;
    const targetGondola = this.brakeEngaged > 0.5 ? 1.0 : 0.05 + lockedCount * 0.16;
    const prevP = this.gondolaProgress;
    this.gondolaProgress = damp(this.gondolaProgress, targetGondola, this.brakeEngaged > 0.5 ? 0.65 : 0.35, dt);
    if (this.brakeEngaged > 0.5 && this.gondolaProgress > 0.985 && !this.docked) {
      this.gondolaProgress = 1.0;
      this.docked = true;
      this._syncHUD();
    }

    // Contextual interaction prompt
    const target = this._findInteractTarget();
    this.activeTarget = target;
    if (this.elPrompt) {
      if (target) {
        let msg = '';
        if (target.type === 'harp') {
          msg = this.harpLocked[target.index]
            ? `${target.label} · Harmonic Lock`
            : `[E] Tune ${target.label}`;
        } else {
          const allLocked = lockedCount === 3;
          if (this.docked) msg = 'Gondola Docked';
          else if (this.brakeEngaged > 0.5) msg = 'Brake-Clutch Engaged';
          else if (allLocked) msg = '[E] Engage Cable Brake-Clutch';
          else msg = `Brake-Clutch · Lock all 3 harps first (${lockedCount}/3)`;
        }
        this.elPrompt.textContent = msg;
        this.elPrompt.classList.add('visible');
      } else {
        this.elPrompt.classList.remove('visible');
      }
    }

    // Audio state coupling
    const insideStation =
      Math.abs(this.pos.x) < 4.1 && this.pos.z > -10.5 && this.pos.z < -4.2 ? 0.85 :
      Math.abs(this.pos.x) < 5.2 && this.pos.z > -11.5 && this.pos.z < -2.0 ? 0.3 : 0.0;

    this.audio?.setProgress(this.gondolaProgress);
    this.audio?.setIntensity(0.35 + (lockedCount / 3) * 0.45 + (this.brakeEngaged > 0.5 ? 0.2 : 0));

    return {
      harpTensions: this.harpTensions,
      harpsLocked: lockedCount === 3,
      brakeEngaged: this.brakeEngaged,
      gondolaProgress: this.gondolaProgress,
      cableMoving: Math.abs(this.gondolaProgress - prevP) > 0.0001,
      enclosure: insideStation,
      twilightFade: 0.15
    };
  }

  getState() {
    return {
      active: this.active,
      position: [this.pos.x, this.pos.y, this.pos.z],
      yaw: this.yaw,
      pitch: this.pitch,
      harpTensions: [...this.harpTensions],
      harpLocked: [...this.harpLocked],
      brakeEngaged: this.brakeEngaged,
      gondolaProgress: this.gondolaProgress,
      docked: this.docked,
      surface: surfaceTypeAt(this.pos.x, this.pos.z)
    };
  }

  /**
   * Programmatic debugAction hook for automated QA input & state progression checks.
   */
  debugAction(cmd, arg) {
    if (cmd === 'reset') {
      this.reset();
    } else if (cmd === 'teleport' && Array.isArray(arg)) {
      const [nx, nz] = clampPlayerToWalkable(arg[0], arg[2] ?? arg[1], 0.34, this.docked);
      this.pos.set(nx, floorHeightAt(nx, nz), nz);
    } else if (cmd === 'look' && arg) {
      if (typeof arg.yaw === 'number') this.yaw = arg.yaw;
      if (typeof arg.pitch === 'number') this.pitch = clamp(arg.pitch, -1.25, 1.25);
    } else if (cmd === 'interact') {
      return this.interact();
    } else if (cmd === 'tuneAll') {
      for (let i = 0; i < 3; i++) {
        this.harpTensions[i] = HARP_DEFS[i].targetTension;
        this.harpLocked[i] = true;
      }
      this._syncHUD();
    }
    return this.getState();
  }
}
