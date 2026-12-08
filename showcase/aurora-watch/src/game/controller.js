import * as THREE from 'three';
import { WORLD, clamp, damp, clampPlayerToArena, surfaceHeight } from '../core/layout.js';

/**
 * First-person controller: pointer-lock look with an automatic free-look
 * fallback when the embedding frame denies pointer lock (sandboxed artifact
 * previews), drag-look only after an intentional Esc release, WASD + sprint,
 * AABB slide collisions, stride bob, recoil/recovery, damage shake, and
 * spring-damped ADS field of view. Programmatic debug hooks for QA.
 */
export class FirstPersonController {
  constructor(camera, domElement, opts = {}) {
    this.camera = camera;
    this.domElement = domElement;
    this.audio = opts.audio || null;
    this.reducedMotion = opts.reducedMotion || false;

    this.active = false;
    this.keys = new Set();
    this.dragging = false;
    this.lastMouse = { x: 0, y: 0, seen: false };
    this.lookScale = 1;
    this.lookSensitivity = 0.0021;

    // 'locked' = real pointer lock, 'free' = mousemove look without lock
    // (sandboxed frame denied the permission), 'drag' = intentional Esc release.
    this.lookMode = 'drag';
    this.lockBlocked = false;
    this.hadLock = false;
    this.pointer = { x: 0, y: 0, inside: false };
    this.edgeYaw = 0;
    this.edgePitch = 0;
    this.edgeHold = 0;
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this.baseFov = 74;
    this.targetFov = 74;
    this.currentFov = 74;

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = WORLD.SPAWN_YAW;
    this.pitch = 0;
    this.kickPitch = 0;
    this.kickYaw = 0;
    this.shakeT = 0;
    this.shakeSeed = 0;
    this.stridePhase = 0;
    this.lastStepHalf = 0;
    this.hasMoved = false;
    this.elapsed = 0;

    // Vertical state: feet height follows the snow surface unless jumping.
    this.vy = 0;
    this.grounded = true;
    this.jumpSpeed = 6.4;
    this.gravity = 22;

    this.reset();
    this._bindEvents();
  }

  reset() {
    this.pos.set(WORLD.SPAWN[0], surfaceHeight(WORLD.SPAWN[0], WORLD.SPAWN[2]), WORLD.SPAWN[2]);
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.grounded = true;
    this.yaw = WORLD.SPAWN_YAW;
    this.pitch = -0.02;
    this.kickPitch = 0;
    this.kickYaw = 0;
    this.shakeT = 0;
    this.targetFov = this.baseFov;
    this.currentFov = this.baseFov;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.stridePhase = 0;
    this.lastStepHalf = 0;
    this.hasMoved = false;
    this.edgeYaw = 0;
    this.edgePitch = 0;
    this.edgeHold = 0;
    this._applyCamera(0);
  }

  setActive(flag) {
    this.active = flag;
    if (!flag) {
      if (document.pointerLockElement === this.domElement) document.exitPointerLock?.();
      this.dragging = false;
      this._setLookMode('drag');
    } else if (this.lockBlocked) {
      this._setLookMode('free');
    }
  }

  // Requesting is allowed during the deploy transition, before setActive(true):
  // the click that starts the run still carries user activation. A denial is
  // remembered, so free look arms itself when combat actually begins.
  requestLock() {
    if (this.lockBlocked) return;
    if (!this.domElement.requestPointerLock) {
      this._lockDenied();
      return;
    }
    try {
      const p = this.domElement.requestPointerLock();
      if (p && p.catch) p.catch(() => this._lockDenied());
    } catch {
      this._lockDenied();
    }
  }

  _lockDenied() {
    this.lockBlocked = true;
    if (this.active) this._setLookMode('free');
  }

  // Pointer lock keeps the cursor captive. Without it the cursor can leave the
  // canvas or the whole window, so freeze the view and drop the stale sample.
  // Otherwise the first move back in is measured from the old position and
  // becomes a ~19-degree teleport flick after the ±160 px clamp.
  _pointerLeft() {
    if (!this.pointer.inside && !this.lastMouse.seen) return;
    this.pointer.inside = false;
    this.lastMouse.seen = false;
    this.dragging = false;
    this.edgeYaw = 0;
    this.edgePitch = 0;
    this.edgeHold = 0;
    window.dispatchEvent(new CustomEvent('lookpointerleave'));
  }

  _setLookMode(mode) {
    if (this.lookMode === mode) return;
    this.lookMode = mode;
    document.body.classList.toggle('look-free', mode === 'free');
    if (mode !== 'free') {
      this.edgeYaw = 0;
      this.edgePitch = 0;
    }
    window.dispatchEvent(new CustomEvent('lookmodechange', { detail: { mode } }));
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) this.jump();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this._pointerLeft();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.keys.clear();
      this._pointerLeft();
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      this.dragging = true;
      this.lastMouse.x = e.clientX;
      this.lastMouse.y = e.clientY;
      this.lastMouse.seen = true;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.inside = true;
      if (e.button === 0 && !document.pointerLockElement) this.requestLock();
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
    this.domElement.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      const locked = document.pointerLockElement === this.domElement;
      if (!locked && (e.clientX < 0 || e.clientY < 0 ||
        e.clientX > window.innerWidth || e.clientY > window.innerHeight)) {
        this._pointerLeft();
        return;
      }
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.inside = true;

      const prevX = this.lastMouse.x;
      const prevY = this.lastMouse.y;
      const seen = this.lastMouse.seen;
      this.lastMouse.x = e.clientX;
      this.lastMouse.y = e.clientY;
      this.lastMouse.seen = true;

      if (locked) {
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        this.yaw -= dx * this.lookSensitivity * this.lookScale;
        this.pitch = clamp(this.pitch - dy * this.lookSensitivity * this.lookScale, -1.32, 1.32);
      } else if (!seen) {
        // First sample after entering: establish a fresh origin, never rotate.
        return;
      } else if (this.lookMode === 'free') {
        let dx = e.movementX || 0;
        let dy = e.movementY || 0;
        if (dx === 0 && dy === 0) {
          dx = e.clientX - prevX;
          dy = e.clientY - prevY;
        }
        // A synthetic cursor teleport must not become a 180-degree flick.
        dx = clamp(dx, -160, 160);
        dy = clamp(dy, -160, 160);
        this.yaw -= dx * this.lookSensitivity * this.lookScale;
        this.pitch = clamp(this.pitch - dy * this.lookSensitivity * this.lookScale, -1.32, 1.32);
      } else if (this.dragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        this.yaw -= dx * this.lookSensitivity * 2 * this.lookScale;
        this.pitch = clamp(this.pitch - dy * this.lookSensitivity * 2 * this.lookScale, -1.32, 1.32);
      }
    });
    this.domElement.addEventListener('mouseenter', (e) => {
      if (document.pointerLockElement === this.domElement) return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.inside = true;
      this.lastMouse.seen = false;
    });
    this.domElement.addEventListener('mouseleave', () => this._pointerLeft());
    document.addEventListener('mouseleave', () => this._pointerLeft());
    window.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget) this._pointerLeft();
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.domElement) {
        this.hadLock = true;
        this._setLookMode('locked');
      } else if (this.active) {
        this._setLookMode(this.hadLock ? 'drag' : 'free');
      }
    });
    document.addEventListener('pointerlockerror', () => this._lockDenied());
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Without pointer lock the cursor can reach the window edge, so a mouse
  // parked near an edge keeps turning. Require a short dwell first: sliding
  // the cursor out of the window must not fling the view on the way past.
  _updateEdgeLook(dt) {
    if (!this.pointer.inside || document.hidden || !document.hasFocus()) {
      this.edgeYaw = damp(this.edgeYaw, 0, 12, dt);
      this.edgePitch = damp(this.edgePitch, 0, 12, dt);
      this.edgeHold = 0;
      return;
    }
    const margin = 64;
    let ax = 0;
    let ay = 0;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.pointer.x < margin) ax = -(1 - this.pointer.x / margin);
    else if (this.pointer.x > w - margin) ax = 1 - (w - this.pointer.x) / margin;
    if (this.pointer.y < margin) ay = -(1 - this.pointer.y / margin);
    else if (this.pointer.y > h - margin) ay = 1 - (h - this.pointer.y) / margin;

    const nearEdge = ax !== 0 || ay !== 0;
    this.edgeHold = nearEdge ? Math.min(0.5, this.edgeHold + dt) : 0;
    const ramp = Math.min(1, this.edgeHold / 0.3);
    this.edgeYaw = damp(this.edgeYaw, -ax * 1.55 * this.lookScale * ramp, 10, dt);
    this.edgePitch = damp(this.edgePitch, -ay * 0.75 * this.lookScale * ramp, 10, dt);
    this.yaw += this.edgeYaw * dt;
    this.pitch = clamp(this.pitch + this.edgePitch * dt, -1.32, 1.32);
  }

  jump() {
    if (!this.active || !this.grounded) return;
    this.vy = this.jumpSpeed;
    this.grounded = false;
    this.audio?.playFootstep(this.pos.x, this.pos.z);
  }

  kick(pitchKick, yawKick) {
    this.kickPitch += pitchKick;
    this.kickYaw += yawKick;
  }

  shake(amount) {
    this.shakeT = Math.min(1.4, this.shakeT + amount);
    this.shakeSeed += 17.31;
  }

  setFovTarget(fov) {
    this.targetFov = fov;
  }

  setLookScale(scale) {
    this.lookScale = clamp(scale, 0.35, 1);
  }

  update(rawDt) {
    if (!this.active) return null;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    if (this.lookMode === 'free') this._updateEdgeLook(dt);

    const fwdInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strInput =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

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
      this.hasMoved = true;
    }

    const speed = sprint ? 6.4 : 4.2;
    this.vel.x = damp(this.vel.x, mx * speed, 11, dt);
    this.vel.z = damp(this.vel.z, mz * speed, 11, dt);

    const [nx, nz] = clampPlayerToArena(
      this.pos.x + this.vel.x * dt,
      this.pos.z + this.vel.z * dt
    );
    this.pos.x = nx;
    this.pos.z = nz;

    // Feet follow the local snow surface; Space leaves it under gravity.
    const ground = surfaceHeight(this.pos.x, this.pos.z);
    if (this.grounded) {
      this.pos.y = ground;
      this.vy = 0;
    } else {
      this.vy -= this.gravity * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= ground) {
        const impact = -this.vy;
        this.pos.y = ground;
        this.vy = 0;
        this.grounded = true;
        if (impact > 2.5) {
          this.kickPitch -= Math.min(0.03, impact * 0.0035);
          this.audio?.playFootstep(this.pos.x, this.pos.z);
        }
      }
    }
    this.vel.y = this.vy;

    // Stride phase drives bob, lateral sway, roll, and footsteps
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    let bobY = 0;
    let swayX = 0;
    let roll = 0;
    if (this.grounded && horizSpeed > 0.5) {
      this.stridePhase += horizSpeed * dt * 1.95;
      const half = Math.floor(this.stridePhase / Math.PI);
      if (half !== this.lastStepHalf) {
        this.lastStepHalf = half;
        this.audio?.playFootstep(this.pos.x, this.pos.z);
      }
      if (!this.reducedMotion) {
        const amp = Math.min(1, horizSpeed / 4.2);
        bobY = Math.sin(this.stridePhase * 2) * 0.032 * amp;
        swayX = Math.sin(this.stridePhase) * 0.018 * amp;
        roll = Math.sin(this.stridePhase) * 0.0045 * amp;
      }
    }

    // Recoil / shake recovery
    this.kickPitch = damp(this.kickPitch, 0, 8.5, dt);
    this.kickYaw = damp(this.kickYaw, 0, 7.5, dt);
    this.shakeT = Math.max(0, this.shakeT - dt * 2.4);
    const shakeAmp = this.shakeT * this.shakeT * (this.reducedMotion ? 0.35 : 1);
    const shakePitch = Math.sin(this.elapsed * 61 + this.shakeSeed) * 0.012 * shakeAmp;
    const shakeYaw = Math.cos(this.elapsed * 47 + this.shakeSeed * 1.7) * 0.014 * shakeAmp;
    const shakeRoll = Math.sin(this.elapsed * 39 + this.shakeSeed * 0.6) * 0.02 * shakeAmp;

    this.currentFov = damp(this.currentFov, this.targetFov, 12, dt);

    this._applyCamera(bobY, swayX, roll + shakeRoll, shakePitch, shakeYaw);
    return this.getState();
  }

  _applyCamera(bobY = 0, swayX = 0, roll = 0, shakePitch = 0, shakeYaw = 0) {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const eye = WORLD.EYE_HEIGHT;
    this.camera.position.set(
      this.pos.x + rightX * swayX,
      this.pos.y + eye + bobY + Math.sin(this.elapsed * 1.35) * 0.0025,
      this.pos.z + rightZ * swayX
    );
    const pitch = clamp(this.pitch + this.kickPitch + shakePitch, -1.35, 1.35);
    const yaw = this.yaw + this.kickYaw + shakeYaw;
    this._euler.set(pitch, yaw, roll, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.001) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    void fwdX; void fwdZ;
  }

  getState() {
    return {
      active: this.active,
      position: [this.pos.x, this.pos.y, this.pos.z],
      yaw: this.yaw,
      pitch: this.pitch,
      fov: this.currentFov,
      onGround: this.grounded,
      grounded: this.grounded,
      vy: this.vy,
      moved: this.hasMoved,
      lookMode: this.lookMode,
      pointerInside: this.pointer.inside
    };
  }

  setLook(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = clamp(pitch, -1.32, 1.32);
    this._applyCamera(0);
  }

  teleport(x, z) {
    const [nx, nz] = clampPlayerToArena(x, z);
    this.pos.set(nx, surfaceHeight(nx, nz), nz);
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.grounded = true;
    this._applyCamera(0);
  }

  debugAction(cmd, arg) {
    if (cmd === 'reset') this.reset();
    else if (cmd === 'teleport' && Array.isArray(arg)) this.teleport(arg[0], arg[1]);
    else if (cmd === 'look' && arg) this.setLook(arg.yaw ?? this.yaw, arg.pitch ?? this.pitch);
    return this.getState();
  }
}
