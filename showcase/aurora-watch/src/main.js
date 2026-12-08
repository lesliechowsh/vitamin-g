import * as THREE from 'three';
import { gustEnvelope, windPhase } from './core/rng.js';
import { WORLD, clamp, damp, smoothstep } from './core/layout.js';
import {
  updateAtmosphere, createSkyDome, buildPMREMEnvironment, createAtmosphereLights
} from './core/atmosphere.js';
import { PostFXPipeline } from './core/postfx.js';
import { createPBRTextureLibrary, makeGlowTexture } from './craft/textures.js';
import { createTerrain } from './world/terrain.js';
import { createStation } from './world/station.js';
import { createProps } from './world/props.js';
import { createSnowfall } from './world/snowfall.js';
import { createAudioEngine } from './audio/soundengine.js';
import { FirstPersonController } from './game/controller.js';
import { Rifle } from './game/weapon.js';
import { DroneManager } from './game/drones.js';
import { createVFX } from './game/vfx.js';
import { Director } from './game/director.js';
import { createHUD } from './game/hud.js';

window.__errors = [];
window.addEventListener('error', (e) => {
  window.__errors.push(`Error: ${e.message || e.error}`);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__errors.push(`Rejection: ${e.reason}`);
});

const params = new URLSearchParams(window.location.search);
const lite = params.get('lite') === '1' || params.get('perf') === '1';
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

const appEl = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  alpha: false
});
// Sandboxed artifact previews and iframes pay for every fragment in a small
// frame; cap their drawing buffer at 1x instead of the 1.5x desktop default.
// A top-level file:// page also reports origin "null", but it is not sandboxed
// and pointer lock works, so it earns the full desktop pixel budget.
const constrained = window.self !== window.top ||
  (window.origin === 'null' && location.protocol !== 'file:');
let pixelRatio = lite ? 1 : Math.min(window.devicePixelRatio || 1, constrained ? 1 : 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
appEl.appendChild(renderer.domElement);

// Surface shader compile failures into the shared error channel.
const gl = renderer.getContext();
const compileShader = gl.compileShader.bind(gl);
gl.compileShader = (shader) => {
  compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    window.__errors.push(`Shader compile error: ${gl.getShaderInfoLog(shader)}`);
  }
};

const scene = new THREE.Scene();
scene.name = 'aurora-watch-world';
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.055, 720);
camera.rotation.order = 'YXZ';
scene.add(camera);

const postfx = new PostFXPipeline(
  renderer,
  Math.floor(window.innerWidth * pixelRatio),
  Math.floor(window.innerHeight * pixelRatio)
);
postfx.compositeMat.uniforms.uGrain.value = 0.006;

const skyDome = createSkyDome(470);
scene.add(skyDome);
scene.environment = buildPMREMEnvironment(renderer);
scene.environmentIntensity = 0.95;
const lights = createAtmosphereLights(scene);

const libs = {
  ...createPBRTextureLibrary(),
  glowMap: makeGlowTexture()
};

const terrain = createTerrain(libs);
scene.add(terrain.group);
const station = createStation(libs);
scene.add(station.group);
const props = createProps(libs);
scene.add(props.group);
const snowfall = createSnowfall();
scene.add(snowfall.group);

const audio = createAudioEngine();
const controller = new FirstPersonController(camera, renderer.domElement, { audio, reducedMotion });

const hud = createHUD();
const vfx = createVFX(scene, libs, camera);

let director = null;

const drones = new DroneManager(scene, libs, {
  vfx,
  audio,
  onPlayerHit: (damage, point) => director?.damagePlayer(damage, point),
  onKill: (drone, point, crit) => director?.onKill(drone, point, crit)
});

const weapon = new Rifle(camera, libs, {
  audio,
  controller,
  onShoot: handleShoot
});

director = new Director({
  hud,
  audio,
  drones,
  weapon,
  controller,
  vfx,
  onStateChange,
  onRestart,
  onWave
});

function handleShoot({ origin, dir, muzzle }) {
  const hit = drones.raycast(origin, dir, 140);
  let endPoint;
  if (hit) {
    weapon.recordHit(hit.crit);
    hud.hitmarker(hit.crit);
    drones.damage(hit.drone, hit.crit ? 3 : 1, hit.point, hit.crit);
    endPoint = hit.point;
  } else {
    // Snow hit or distant air fade.
    endPoint = origin.clone().addScaledVector(dir, 95);
    if (dir.y < -0.001) {
      const t = origin.y / -dir.y;
      if (t > 0 && t < 95) {
        endPoint = origin.clone().addScaledVector(dir, t);
        vfx.snowImpact(endPoint, 0.55);
      }
    }
  }
  vfx.tracer(muzzle, endPoint);
}

const MENU_POS = new THREE.Vector3(11.2, 3.02, 8.2);
const MENU_TARGET = new THREE.Vector3(1.9, 4.05, -9.3);
const SPAWN_POS = new THREE.Vector3(WORLD.SPAWN[0], WORLD.EYE_HEIGHT, WORLD.SPAWN[2]);
const SPAWN_QUAT = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(-0.02, WORLD.SPAWN_YAW, 0, 'YXZ')
);

const deployFromPos = new THREE.Vector3();
const deployFromQuat = new THREE.Quaternion();
const nearestProbe = new THREE.Vector3();
const sizeVec = new THREE.Vector2();
let aiming = false;
let sprinting = false;
let exposure = 1.5;
let letterbox = 0.082;
let time = 0;
let last = performance.now();
let frameTimes = [];
let medianMs = 16.7;
let qualityStep = 2;
let qualityTimer = 1.2;
let earlyAdapted = false;
let autoQuality = true;
let hudSyncTimer = 0;
let audioLevel = 0;

applyMenuCamera(0);

function onStateChange(next) {
  const combat = next === 'playing' || next === 'intermission';
  controller.setActive(combat);
  weapon.setActive(combat);
  drones.setActive(combat);
  hud.setMenuVisible(next === 'menu');
  if (next === 'gameover') {
    aiming = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
  }
}

function onRestart() {
  controller.reset();
  weapon.reloadNow();
  aiming = false;
  frameTimes = [];
}

function onWave(wave) {
  document.body.dataset.wave = String(wave);
}

function applyMenuCamera(t) {
  const drift = reducedMotion ? 0.18 : 1;
  camera.position.set(
    MENU_POS.x + Math.sin(t * 0.061) * 0.36 * drift,
    MENU_POS.y + Math.sin(t * 0.094 + 1.2) * 0.09 * drift,
    MENU_POS.z + Math.cos(t * 0.048) * 0.26 * drift
  );
  camera.lookAt(
    MENU_TARGET.x + Math.sin(t * 0.043) * 0.45 * drift,
    MENU_TARGET.y + Math.sin(t * 0.07 + 0.4) * 0.15,
    MENU_TARGET.z
  );
}

function startGame() {
  if (director.state !== 'menu') return;
  audio.unlock();
  deployFromPos.copy(camera.position);
  deployFromQuat.copy(camera.quaternion);
  controller.reset();
  camera.position.copy(deployFromPos);
  camera.quaternion.copy(deployFromQuat);
  hud.setMenuVisible(false);
  director.startRun();
  controller.requestLock();
}

function restartGame() {
  if (director.state !== 'gameover') return;
  audio.unlock();
  hud.hideGameOver();
  director.restart();
  controller.requestLock();
}

function setMode(mode) {
  if (mode === 'play') {
    if (director.state === 'gameover') {
      director.restart();
    } else if (director.state !== 'playing' && director.state !== 'intermission') {
      controller.reset();
      director.startRun({ instant: true });
      camera.position.copy(SPAWN_POS);
      camera.quaternion.copy(SPAWN_QUAT);
    }
    hud.setMenuVisible(false);
  } else if (mode === 'menu') {
    director.state = 'menu';
    controller.setActive(false);
    weapon.setActive(false);
    drones.setActive(false);
    hud.setMenuVisible(true);
    applyMenuCamera(time);
  }
  return getState();
}

hud.bindStart(startGame);
hud.bindRestart(restartGame);

// One-time free-look notice. Controller owns the mode; this only presents it.
const lookHint = document.getElementById('look-hint');
let lookHintTimer = 0;
let lookHintShown = false;
window.addEventListener('lookmodechange', (e) => {
  if (!lookHint) return;
  const free = e.detail.mode === 'free';
  if (free && !lookHintShown) {
    lookHintShown = true;
    lookHint.classList.add('is-visible');
    clearTimeout(lookHintTimer);
    lookHintTimer = setTimeout(() => lookHint.classList.remove('is-visible'), 6500);
  } else if (!free) {
    lookHint.classList.remove('is-visible');
  }
});

function applyPixelRatio() {
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  const size = renderer.getDrawingBufferSize(sizeVec);
  postfx.resize(Math.floor(size.x), Math.floor(size.y));
}

// ---------------------------------------------------------------- input extras
window.addEventListener('mousedown', (e) => {
  if (e.button === 2 && (director.state === 'playing' || director.state === 'intermission')) {
    aiming = true;
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) aiming = false;
});
window.addEventListener('blur', () => {
  aiming = false;
});
window.addEventListener('lookpointerleave', () => {
  aiming = false;
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) aiming = false;
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    hud.setMuted(muted);
  }
});
window.addEventListener('contextmenu', (e) => {
  if (director.state === 'playing' || director.state === 'intermission') e.preventDefault();
});

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  const size = renderer.getDrawingBufferSize(sizeVec);
  postfx.resize(Math.floor(size.x), Math.floor(size.y));
}
window.addEventListener('resize', onResize);

function getState() {
  nearestProbe.set(controller.pos.x, WORLD.EYE_HEIGHT, controller.pos.z);
  const audioNearest = drones.nearestTo(nearestProbe);
  return {
    mode: director.state,
    director: director.getState(),
    weapon: weapon.getState(),
    player: controller.getState(),
    drones: drones.getState(),
    audio: {
      ready: audio.ready,
      level: +audioLevel.toFixed(4),
      muted: audio.muted,
      nearest: audioNearest ? +audioNearest.dist.toFixed(1) : null
    },
    fps: +(1000 / Math.max(0.1, medianMs)).toFixed(1),
    medianMs: +medianMs.toFixed(2),
    quality: postfx.quality,
    pixelRatio,
    constrained,
    time: +time.toFixed(2)
  };
}

const api = {
  scene,
  camera,
  renderer,
  getNamedTargets: () => station.landmarkTargets(),
  setMode,
  getState,
  getFps: () => +(1000 / Math.max(0.1, medianMs)).toFixed(1),
  debug: {
    start: () => setMode('play'),
    restart: restartGame,
    spawnDroneAhead: (dist = 16, yOff = 0.35) => {
      const dir = camera.getWorldDirection(new THREE.Vector3());
      const p = camera.position.clone().addScaledVector(dir, dist);
      p.y += yOff;
      const d = drones.spawnAt(p.x, p.y, p.z, 0);
      return d.group.position.toArray();
    },
    spawnDroneAt: (x, y, z, tier = 0) => {
      drones.spawnAt(x, y, z, tier);
      return drones.getState();
    },
    killAll: () => {
      for (const d of [...drones.drones]) {
        if (d.alive) drones.damage(d, 999, d.group.position.clone(), true);
      }
      return drones.getState();
    },
    damagePlayer: (n = 25) => {
      director.damagePlayer(n);
      return director.getState();
    },
    heal: () => {
      director.setHealth(100);
      return director.getState();
    },
    god: (on = true) => {
      director.god = on;
      return director.god;
    },
    setAmmo: (n) => {
      weapon.setAmmo(n);
      return weapon.getState();
    },
    reloadNow: () => {
      weapon.reloadNow();
      return weapon.getState();
    },
    look: (yaw, pitch) => {
      controller.setLook(yaw, pitch);
      return controller.getState();
    },
    teleport: (x, z) => {
      controller.teleport(x, z);
      return controller.getState();
    },
    fire: () => {
      weapon.setActive(true);
      weapon.tryFire();
      return weapon.getState();
    },
    setQuality: (scale = 1, level = 'HIGH') => {
      autoQuality = false;
      pixelRatio = clamp(Number(scale) || 1, 0.5, 2);
      applyPixelRatio();
      postfx.setQuality(level);
      return { pixelRatio, quality: postfx.quality };
    },
    setAutoQuality: (on = true) => {
      autoQuality = Boolean(on);
      return autoQuality;
    }
  }
};
api.systems = {
  postfx, lights, terrain, station, props, snowfall, skyDome, drones, weapon, director, vfx, audio,
  scene, camera, renderer
};
window.__INSPECT__ = api;
window.__QA__ = api;
window.__SCENE__ = scene;
window.__CAMERA__ = camera;
window.__RENDERER__ = renderer;

const actions = {
  start: startGame,
  restart: restartGame
};
window.__ACTIONS__ = actions;

function animate(now) {
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  time += dt;
  render(dt);
  requestAnimationFrame(animate);
}

function render(dt) {
  const dtc = dt;
  const gust = gustEnvelope(time);
  const wphase = windPhase(time);
  updateAtmosphere(time, wphase, gust);
  station.updateStation(time, gust);
  snowfall.update(time, gust, camera);
  vfx.update(dtc);

  const state = director.state;
  if (state === 'playing' || state === 'intermission') {
    director.update(dtc);
    controller.update(dtc);
    const speed = Math.hypot(controller.vel.x, controller.vel.z);
    sprinting = controller.keys.has('ShiftLeft') || controller.keys.has('ShiftRight');
    sprinting = sprinting && speed > 4.4;
    weapon.update(dtc, {
      aiming,
      sprinting,
      speed
    });
    drones.update(dtc, controller.pos, controller.vel, director.state);
  } else if (state === 'deploying') {
    director.update(dtc);
    const p = smoothstep(0, 1, director.deployProgress);
    camera.position.lerpVectors(deployFromPos, SPAWN_POS, p);
    camera.position.y += Math.sin(Math.PI * p) * 0.35;
    camera.quaternion.slerpQuaternions(deployFromQuat, SPAWN_QUAT, p);
    controller.update(0);
    weapon.update(dtc, { aiming: false, sprinting: false, speed: 0 });
  } else if (state === 'menu') {
    applyMenuCamera(time);
    director.update(dtc);
  } else {
    director.update(dtc);
    weapon.update(dtc, { aiming: false, sprinting: false, speed: 0 });
  }

  // audio listener + continuous mix
  audio.setListener(camera);
  nearestProbe.set(controller.pos.x, WORLD.EYE_HEIGHT, controller.pos.z);
  const nearest = drones.nearestTo(nearestProbe);
  audio.update({
    state: director.state,
    health: director.health / director.maxHealth,
    nearestDrone: nearest ? nearest.dist : Infinity,
    gust
  });
  audioLevel = Math.max(audioLevel * 0.92, audio.getLevel());

  const targetExposure = state === 'menu' ? 1.52 : state === 'gameover' ? 1.18 : 1.36;
  exposure = damp(exposure, targetExposure, 3.2, dtc);
  const targetLetterbox = state === 'menu' ? 0.082 : state === 'gameover' ? 0.055
    : state === 'deploying' ? 0.082 * (1 - director.deployProgress) : 0;
  letterbox = damp(letterbox, targetLetterbox, 5, dtc);

  hudSyncTimer += dtc;
  if (hudSyncTimer > 0.06) {
    hudSyncTimer = 0;
    const ds = director.getState();
    const ws = weapon.getState();
    hud.update(dtc, {
      state: ds.state,
      health: ds.health,
      maxHealth: ds.maxHealth,
      wave: ds.wave,
      remaining: ds.remaining,
      score: ds.score,
      best: ds.best,
      ammo: ws.ammo,
      magSize: ws.magSize,
      reloading: ws.reloading,
      reloadProgress: ws.reloadProgress,
      spread: ws.spread,
      aiming: ws.aiming,
      muted: audio.muted,
      deployProgress: ds.deployProgress
    });
  }

  // rolling frame stats
  frameTimes.push(dtc * 1000);
  if (frameTimes.length > 90) frameTimes.shift();
  if (frameTimes.length === 90) {
    const sorted = [...frameTimes].sort((a, b) => a - b);
    medianMs = sorted[Math.floor(sorted.length / 2)];
  }

  // One quick pre-adaptation pass: if the first half-second of real frames is
  // already missing budget (integrated GPU, headless, busy machine), trim one
  // resolution step. A display locked to 30 Hz sits just under this threshold;
  // the stepper below decides whether more is needed once play settles.
  if (autoQuality && !earlyAdapted && frameTimes.length === 30) {
    earlyAdapted = true;
    const recent = [...frameTimes].sort((a, b) => a - b);
    const early = recent[Math.floor(recent.length / 2)];
    if (early > 34) {
      pixelRatio = Math.max(0.6, pixelRatio * 0.85);
      applyPixelRatio();
      qualityTimer = 0;
      qualityStep = 1;
    }
  }

  // Auto-quality stepper: drop resolution, then AO, then keep stepping
  // resolution down while a host keeps missing its budget. A 30-frame window
  // reacts within seconds instead of waiting for the 90-frame display median.
  qualityTimer += dtc;
  if (autoQuality && qualityTimer > 3.5) {
    qualityTimer = 0;
    const recent = frameTimes.slice(-30).sort((a, b) => a - b);
    const recentMedian = recent.length ? recent[Math.floor(recent.length / 2)] : medianMs;
    if (recentMedian > 38) {
      if (qualityStep === 2) {
        qualityStep = 1;
        pixelRatio = Math.max(0.6, pixelRatio * 0.85);
        applyPixelRatio();
      } else if (qualityStep === 1) {
        qualityStep = 0;
        postfx.setQuality('LOW');
      } else if (pixelRatio > 0.6) {
        pixelRatio = Math.max(0.6, pixelRatio * 0.9);
        applyPixelRatio();
      }
    }
  }

  postfx.render(scene, camera, {
    exposure,
    letterbox,
    fade: 0,
    grain: state === 'menu' ? 0.0065 : 0.0055
  });
  document.body.dataset.state = state;
  window.__frames = (window.__frames || 0) + 1;
}

// warm up shaders before revealing the scene
renderer.compile(scene, camera);
const size = renderer.getDrawingBufferSize(new THREE.Vector2());
postfx.resize(Math.floor(size.x), Math.floor(size.y));
renderer.setRenderTarget(null);
postfx.render(scene, camera, { exposure, letterbox, fade: 0, grain: 0.006 });
// The moon shadow camera and every caster are static: bake the map once.
renderer.shadowMap.autoUpdate = false;
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    document.getElementById('loading')?.classList.add('is-hidden');
  });
});
requestAnimationFrame(animate);
