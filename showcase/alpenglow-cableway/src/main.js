import * as THREE from 'three';
import { gustEnvelope, windPhase } from './core/rng.js';
import { WORLD, HARP_DEFS, SOLID_COLLIDERS, clamp } from './core/layout.js';
import {
  ATMOSPHERE_UNIFORMS, createSkyDome, buildPMREMEnvironment, createAtmosphereLights
} from './core/atmosphere.js';
import { PostFXPipeline } from './core/postfx.js';
import { createPBRTextureLibrary } from './craft/textures.js';
import { createTerrainWorld } from './world/terrain.js';
import { createKrummholzFoliage } from './world/foliage.js';
import { createTerminusStation } from './world/station.js';
import { createMechanismsWorld } from './world/mechanisms.js';
import { SoundEngine } from './audio/soundengine.js';
import { evalFilm } from './cinema/timeline.js';
import { FirstPersonController } from './game/controller.js';

window.__errors = [];
window.addEventListener('error', (e) => {
  window.__errors.push(`Error: ${e.message || e.error}`);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__errors.push(`Rejection: ${e.reason}`);
});

const params = new URLSearchParams(window.location.search);
const showModule = params.get('show');
const initialMode = params.get('mode') === 'play' ? 'play' : 'cinema';
const isCapture = params.get('capture') === '1';
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

const appEl = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: isCapture
});
renderer.setPixelRatio(isCapture ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
appEl.appendChild(renderer.domElement);

// Hook WebGL shader compile errors into window.__errors
const gl = renderer.getContext();
const origShaderSource = gl.shaderSource.bind(gl);
const origCompileShader = gl.compileShader.bind(gl);
gl.compileShader = (shader) => {
  origCompileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    window.__errors.push(`Shader compile error: ${log}`);
  }
};
void origShaderSource;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.12, 600);

const postfx = new PostFXPipeline(
  renderer,
  Math.floor(window.innerWidth * renderer.getPixelRatio()),
  Math.floor(window.innerHeight * renderer.getPixelRatio())
);

// Shared sky dome + PMREM IBL + directional/hemi lights
const skyDome = createSkyDome(420);
scene.add(skyDome);
scene.environment = buildPMREMEnvironment(renderer);
scene.environmentIntensity = 0.82;
const lights = createAtmosphereLights(scene);

const libs = createPBRTextureLibrary();
const audio = new SoundEngine();

let station = null;
let mechanisms = null;
let terrain = null;
let foliage = null;
let studioGroup = null;

if (showModule) {
  // Isolated ?show=<module> studio turntable inspection mode
  document.getElementById('cinema-enter-play').style.display = 'none';
  studioGroup = new THREE.Group();
  studioGroup.name = `studio-${showModule}`;

  // Neutral studio turntable plinth
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.4, 0.25, 48),
    new THREE.MeshStandardMaterial({ color: '#262b38', roughness: 0.78, metalness: 0.1 })
  );
  plinth.position.y = -0.125;
  plinth.receiveShadow = true;
  studioGroup.add(plinth);

  if (showModule === 'foliage') {
    const f = createKrummholzFoliage(libs, true);
    studioGroup.add(f);
    camera.position.set(2.4, 1.35, 2.8);
    camera.lookAt(0.4, 0.65, 0.2);
  } else if (showModule === 'harp') {
    const mech = createMechanismsWorld(libs);
    const h0 = mech.harps[0].group;
    h0.position.set(0, 0.1, 0);
    h0.rotation.set(0, 0, 0);
    studioGroup.add(h0);
    mechanisms = mech;
    camera.position.set(1.6, 1.65, 2.7);
    camera.lookAt(0, 1.5, 0);
  } else if (showModule === 'gondola') {
    const mech = createMechanismsWorld(libs);
    const g = mech.gondola.group;
    g.position.set(0, 4.15, 0);
    studioGroup.add(g);
    mechanisms = mech;
    camera.position.set(3.8, 2.3, 4.5);
    camera.lookAt(0, 1.9, 0);
  } else if (showModule === 'station' || showModule === 'hero') {
    station = createTerminusStation(libs);
    studioGroup.add(station.group);
    mechanisms = createMechanismsWorld(libs);
    studioGroup.add(mechanisms.cableRig.group);
    camera.position.set(9.5, 3.4, 8.2);
    camera.lookAt(0, 2.0, -3.5);
  } else {
    mechanisms = createMechanismsWorld(libs);
    studioGroup.add(mechanisms.group);
    camera.position.set(5.2, 2.8, 5.2);
    camera.lookAt(0, 1.5, 0);
  }
  scene.add(studioGroup);
} else {
  // Full Dual-Mode World Assembly
  terrain = createTerrainWorld(libs);
  scene.add(terrain);

  foliage = createKrummholzFoliage(libs, false);
  scene.add(foliage);

  station = createTerminusStation(libs);
  scene.add(station.group);

  mechanisms = createMechanismsWorld(libs);
  scene.add(mechanisms.group);
}

const controller = new FirstPersonController(camera, renderer.domElement, audio);

// Cinema DOM elements (opacity set deterministically in evalFilm, zero CSS transitions)
const elVeil = document.getElementById('cinema-veil');
const elTitle = document.getElementById('cinema-title');
const elCaption = document.getElementById('cinema-caption');
const elEnterPlay = document.getElementById('cinema-enter-play');
const btnMode = document.getElementById('btn-mode-toggle');
const btnAudio = document.getElementById('btn-audio-toggle');
const btnHudCinema = document.getElementById('btn-hud-cinema');
const btnHudAudio = document.getElementById('btn-hud-audio');
const btnHudReset = document.getElementById('btn-hud-reset');

let currentMode = showModule ? 'studio' : initialMode; // 'cinema' | 'play' | 'studio'
let cinemaTime = 0;

function syncModeUI() {
  if (currentMode === 'studio') return;
  const isPlay = currentMode === 'play';
  controller.setActive(isPlay);
  if (elEnterPlay) elEnterPlay.style.display = (isPlay || isCapture) ? 'none' : 'flex';
  if (isPlay) {
    if (elVeil) elVeil.style.opacity = '0';
    if (elTitle) elTitle.style.opacity = '0';
    if (elCaption) elCaption.style.opacity = '0';
  }
  if (btnMode) btnMode.textContent = isPlay ? 'Cinema [C]' : 'Explore Ridge [C]';
}

function toggleMode(forceMode) {
  if (currentMode === 'studio') return;
  currentMode = forceMode || (currentMode === 'cinema' ? 'play' : 'cinema');
  if (currentMode === 'cinema') {
    cinemaTime = 0;
  }
  syncModeUI();
}

function toggleAudio() {
  audio.ensureStarted();
  audio.setMuted(!audio.muted);
  const label = audio.muted ? 'Audio: Off [M]' : 'Audio: On [M]';
  if (btnAudio) btnAudio.textContent = label;
  if (btnHudAudio) btnHudAudio.textContent = label;
}

btnMode?.addEventListener('click', () => {
  audio.ensureStarted();
  toggleMode('play');
});
btnHudCinema?.addEventListener('click', () => toggleMode('cinema'));
btnAudio?.addEventListener('click', toggleAudio);
btnHudAudio?.addEventListener('click', toggleAudio);
btnHudReset?.addEventListener('click', () => controller.reset());

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyC' && currentMode !== 'studio') {
    audio.ensureStarted();
    toggleMode();
  } else if (e.code === 'KeyM') {
    toggleAudio();
  }
});

// Sync initial mode immediately
if (isCapture && elEnterPlay) {
  elEnterPlay.style.display = 'none';
}
syncModeUI();

/**
 * Deterministic state update for Cinema f(t) at any timestamp t.
 */
function applyCinemaAtTime(t) {
  const f = evalFilm(t);
  ATMOSPHERE_UNIFORMS.uTime.value = t;
  ATMOSPHERE_UNIFORMS.uWindPhase.value = windPhase(t);
  ATMOSPHERE_UNIFORMS.uGust.value = gustEnvelope(t);
  ATMOSPHERE_UNIFORMS.uTwilightFade.value = f.twilightFade;

  lights.key.intensity = 2.15 - f.twilightFade * 0.55;
  lights.hemi.intensity = 0.62 - f.twilightFade * 0.14;

  // Warm lantern subtle organic flicker (deterministic from t)
  if (station) {
    const flk = 1.0 + 0.06 * Math.sin(t * 7.3) + 0.04 * Math.cos(t * 13.1);
    station.hearthLight.intensity = 14.0 * flk;
    for (const dl of station.dockLanterns) {
      dl.light.intensity = 8.5 * flk;
    }
  }

  mechanisms?.updateMechanisms(
    {
      harpTensions: f.harpTensions,
      harpsLocked: f.harpsLocked,
      brakeEngaged: f.brakeEngaged,
      gondolaProgress: f.gondolaProgress
    },
    t
  );

  camera.position.set(...f.camPos);
  camera.fov = f.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...f.lookAt);
  camera.updateMatrixWorld();

  if (elVeil) elVeil.style.opacity = f.veilOpacity.toFixed(4);
  if (elTitle) elTitle.style.opacity = f.titleOpacity.toFixed(4);
  if (elCaption) {
    elCaption.textContent = f.captionText;
    elCaption.style.opacity = f.captionOpacity.toFixed(4);
  }

  return f;
}

// Rolling P99 frame-time auto-quality stepper (HIGH -> MEDIUM -> LOW)
const frameTimes = [];
let lastTimeMs = performance.now();
let totalElapsed = 0;

function stepAutoQuality(ms) {
  if (isCapture) return;
  frameTimes.push(ms);
  if (frameTimes.length > 90) frameTimes.shift();
  if (frameTimes.length === 90) {
    const sorted = [...frameTimes].sort((a, b) => a - b);
    const p99 = sorted[Math.floor(sorted.length * 0.99)];
    if (p99 > 34 && postfx.quality === 'HIGH') {
      postfx.setQuality('MEDIUM');
      lights.key.shadow.mapSize.set(1024, 1024);
    } else if (p99 > 46 && postfx.quality === 'MEDIUM') {
      postfx.setQuality('LOW');
    }
  }
}

function animate(nowMs) {
  if (!isCapture) requestAnimationFrame(animate);
  const rawDt = Math.max(0.0001, (nowMs - lastTimeMs) / 1000);
  lastTimeMs = nowMs;
  stepAutoQuality(rawDt * 1000);
  const dt = Math.min(rawDt, 0.05);
  totalElapsed += dt;

  if (currentMode === 'studio') {
    ATMOSPHERE_UNIFORMS.uTime.value = totalElapsed;
    ATMOSPHERE_UNIFORMS.uWindPhase.value = windPhase(totalElapsed);
    ATMOSPHERE_UNIFORMS.uGust.value = gustEnvelope(totalElapsed);
    if (studioGroup) studioGroup.rotation.y = totalElapsed * 0.28;
    if (mechanisms && showModule === 'harp') {
      mechanisms.updateMechanisms({
        harpTensions: [HARP_DEFS[0].targetTension, 0.5, 0.5],
        harpsLocked: true,
        brakeEngaged: 0,
        gondolaProgress: 0.4
      }, totalElapsed);
    }
    postfx.render(scene, camera, { exposure: 1.15, letterbox: 0.0, fade: 0.0 });
    return;
  }

  if (currentMode === 'cinema') {
    cinemaTime = (cinemaTime + dt) % WORLD.FILM_DURATION;
    const f = applyCinemaAtTime(cinemaTime);
    audio.setScene(`shot-${f.shot.id}`);
    audio.setProgress(f.gondolaProgress);
    audio.updateLive(
      {
        harpTensions: f.harpTensions,
        cableMoving: f.cableMoving,
        enclosure: f.enclosure
      },
      cinemaTime
    );
    postfx.render(scene, camera, {
      exposure: 1.14,
      letterbox: f.letterbox,
      fade: f.fade
    });
  } else {
    // Playable First-Person Mode
    ATMOSPHERE_UNIFORMS.uTime.value = totalElapsed;
    ATMOSPHERE_UNIFORMS.uWindPhase.value = windPhase(totalElapsed);
    ATMOSPHERE_UNIFORMS.uGust.value = gustEnvelope(totalElapsed);
    ATMOSPHERE_UNIFORMS.uTwilightFade.value = 0.12;

    const pState = controller.update(dt, reducedMotion);
    if (station) {
      const flk = 1.0 + 0.05 * Math.sin(totalElapsed * 7.1);
      station.hearthLight.intensity = 14.0 * flk;
    }
    mechanisms?.updateMechanisms(pState, totalElapsed);
    audio.setScene('playable');
    audio.updateLive(pState, totalElapsed);

    postfx.render(scene, camera, {
      exposure: 1.16,
      letterbox: 0.0,
      fade: 0.0
    });
  }
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = isCapture ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  postfx.resize(Math.floor(w * dpr), Math.floor(h * dpr));
});

// Expose comprehensive QA & Capture API
window.__QA = {
  THREE,
  scene,
  camera,
  renderer,
  postfx,
  controller,
  audio,
  evalFilm,
  WORLD,
  HARP_DEFS,
  SOLID_COLLIDERS,
  setMode(m) {
    toggleMode(m);
  },
  seek(t) {
    currentMode = 'cinema';
    syncModeUI();
    cinemaTime = clamp(t, 0, WORLD.FILM_DURATION);
    const f = applyCinemaAtTime(cinemaTime);
    postfx.render(scene, camera, {
      exposure: 1.14,
      letterbox: isCapture ? f.letterbox : f.letterbox,
      fade: f.fade
    });
    return f;
  },
  renderFrame(t, subFrames = 4) {
    currentMode = 'cinema';
    syncModeUI();
    const f = evalFilm(t);
    postfx.renderHaltonAccum(
      scene,
      camera,
      t,
      (tj) => applyCinemaAtTime(tj),
      subFrames,
      { focusDist: f.focusDist, aperture: f.aperture },
      { exposure: 1.14, letterbox: f.letterbox, fade: f.fade }
    );
    return f;
  },
  async exportCinemaWavBase64() {
    const ab = await audio.renderCinemaWav(WORLD.FILM_DURATION, evalFilm);
    const bytes = new Uint8Array(ab);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  },
  getNamedTargets() {
    scene.updateMatrixWorld(true);
    const boxOf = (obj) => {
      if (!obj) return null;
      const b = new THREE.Box3().setFromObject(obj);
      return {
        min: [b.min.x, b.min.y, b.min.z],
        max: [b.max.x, b.max.y, b.max.z],
        center: [(b.min.x + b.max.x) * 0.5, (b.min.y + b.max.y) * 0.5, (b.min.z + b.max.z) * 0.5]
      };
    };
    return {
      station: boxOf(station?.group),
      bullwheel: boxOf(mechanisms?.cableRig?.bullwheelGroup),
      gondola: boxOf(mechanisms?.gondola?.group),
      harp0: boxOf(mechanisms?.harps?.[0]?.group),
      harp1: boxOf(mechanisms?.harps?.[1]?.group),
      harp2: boxOf(mechanisms?.harps?.[2]?.group),
      foliage: boxOf(foliage)
    };
  },
  renderStudio() {
    postfx.render(scene, camera, { exposure: 1.15, letterbox: 0.0, fade: 0.0 });
  }
};

// Initial render
if (!isCapture) {
  requestAnimationFrame(animate);
} else {
  applyCinemaAtTime(0);
  postfx.render(scene, camera, { exposure: 1.14, letterbox: 0.045, fade: 0.0 });
}
