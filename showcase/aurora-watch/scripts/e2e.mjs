/**
 * AURORA WATCH — end-to-end harness.
 * Pure Bun + native CDP: serves the production build, drives real keyboard and
 * mouse input, validates the full combat loop, and captures review stills.
 *
 *   bun scripts/e2e.mjs [--width 1600] [--height 900]
 */
import fs from 'node:fs';
import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fallback;
};
const W = getArg('--width', 1600);
const H = getArg('--height', 900);
const projectDir = path.resolve('.');
const shotsDir = path.join(projectDir, 'shots');
fs.mkdirSync(shotsDir, { recursive: true });

const log = (...parts) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...parts);

const server = Bun.serve({
  port: 0,
  fetch(req) {
    const url = new URL(req.url);
    const filePath = path.join(projectDir, 'dist', url.pathname === '/' ? 'index.html' : url.pathname);
    const file = Bun.file(filePath);
    return new Response(file, { headers: { 'content-type': filePath.endsWith('.html') ? 'text/html' : 'application/octet-stream' } });
  }
});

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  log(ok ? 'PASS' : 'FAIL', name, detail);
};

const withTimeout = (promise, ms, label) => Promise.race([
  promise,
  Bun.sleep(ms).then(() => { throw new Error(`timeout: ${label}`); })
]);

const cdp = await launchCdpPage({ width: W, height: H });
let closed = false;
const shutdown = async (code = 0) => {
  if (closed) return;
  closed = true;
  try { await withTimeout(cdp.close(), 4000, 'cdp.close'); } catch {}
  try { server.stop(true); } catch {}
  process.exit(code);
};
const watchdog = setTimeout(() => {
  log('WATCHDOG: harness exceeded 150s, aborting');
  shutdown(2);
}, 150000);

async function focusGame() {
  try { await withTimeout(cdp.call('Page.bringToFront'), 3000, 'bringToFront'); } catch {}
  try {
    await withTimeout(cdp.call('Emulation.setFocusEmulationEnabled', { enabled: true }), 3000, 'focusEmu');
  } catch {}
}

async function state() {
  return withTimeout(cdp.evaluate('window.__QA__.getState()'), 5000, 'getState');
}
async function waitState(target, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const s = await state();
    if (s.director.state === target) return s;
    await Bun.sleep(120);
  }
  return state();
}
async function waitFor(predicate, timeout = 6000, step = 100) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await predicate()) return true;
    await Bun.sleep(step);
  }
  return false;
}
async function shot(name) {
  await focusGame();
  let buf;
  try {
    buf = await withTimeout(cdp.capturePng(), 12000, `capture ${name}`);
  } catch (err) {
    check(`capture ${name}`, false, err.message);
    return;
  }
  await Bun.write(path.join(shotsDir, name), buf);
  log('SHOT', name, `${Math.round(buf.length / 1024)}kb`);
}
async function key(code, type) {
  const keyChar = code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
  const vk = code === 'KeyW' ? 87 : code === 'KeyR' ? 82 : code === 'KeyM' ? 77 : code === 'ShiftLeft' ? 16 : code === 'Space' ? 32 : 0;
  await withTimeout(cdp.call('Input.dispatchKeyEvent', {
    type,
    code,
    key: keyChar,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk
  }), 4000, `key ${code} ${type}`);
}
async function mouse(type, x, y, button = 'left', extra = {}) {
  await withTimeout(cdp.call('Input.dispatchMouseEvent', {
    type, x: Math.round(x), y: Math.round(y), button,
    buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0,
    clickCount: 1,
    pointerType: 'mouse',
    ...extra
  }), 4000, `mouse ${type}`);
}
async function centerOf(selector) {
  return withTimeout(cdp.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`), 4000, `centerOf ${selector}`);
}
async function framesNow() {
  return withTimeout(cdp.evaluate('window.__frames || 0'), 4000, 'frames');
}

try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await focusGame();
  await Bun.sleep(900);

  // The headless page must keep producing frames; a hidden tab silently freezes
  // rAF and every gameplay assertion downstream becomes meaningless.
  const f0 = await framesNow();
  await Bun.sleep(700);
  const f1 = await framesNow();
  check('page renders frames', f1 > f0 + 2, `frames ${f0} → ${f1}`);
  check('page is visible', (await cdp.evaluate('document.visibilityState')) === 'visible', await cdp.evaluate('document.visibilityState'));

  await shot('01-menu.png');

  // ---- start via real pointer input (also unlocks audio) ----
  const startBtn = await centerOf('#menu-start');
  if (!startBtn) throw new Error('menu start button missing');
  await mouse('mousePressed', startBtn.x, startBtn.y);
  await mouse('mouseReleased', startBtn.x, startBtn.y);
  await Bun.sleep(320);
  let s = await state();
  check('menu click enters deploy', s.director.state === 'deploying' || s.director.state === 'playing', s.director.state);
  await Bun.sleep(800);
  await shot('02-deploy.png');
  s = await waitState('playing', 6000);
  check('deployment completes', s.director.state === 'playing', `wave=${s.director.wave}`);
  check('wave spawned', s.director.spawned > 0 && s.drones.alive > 0, `spawned=${s.director.spawned} alive=${s.drones.alive}`);
  check('audio unlocked', s.audio.ready === true, JSON.stringify({ ready: s.audio.ready, level: s.audio.level }));

  // ---- movement (real WASD) ----
  const p0 = (await state()).player.position;
  await key('KeyW', 'keyDown');
  await Bun.sleep(750);
  await key('KeyW', 'keyUp');
  await Bun.sleep(140);
  const p1 = (await state()).player.position;
  const moved = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
  check('W moves player', moved > 0.6, `moved=${moved.toFixed(2)}m`);

  // ---- jump (real Space) ----
  const jumpY0 = (await state()).player.position[1];
  await key('Space', 'keyDown');
  await key('Space', 'keyUp');
  await Bun.sleep(230);
  const jumpState = await state();
  const jumpApex = jumpState.player.position[1] - jumpY0;
  await Bun.sleep(900);
  const jumped = await state();
  check(
    'Space jumps and lands',
    jumpApex > 0.25 && jumped.player.grounded === true,
    `apex=${jumpApex.toFixed(2)}m grounded=${jumped.player.grounded}`
  );

  // ---- arena collision clamp under real input ----
  await cdp.evaluate('window.__QA__.debug.look(-Math.PI/2, 0); window.__QA__.debug.teleport(26.6, 5.0)');
  await key('KeyW', 'keyDown');
  await Bun.sleep(1400);
  await key('KeyW', 'keyUp');
  await Bun.sleep(120);
  const b = (await state()).player.position;
  check('arena boundary clamps player', b[0] <= 28.01, `x=${Number(b[0]).toFixed(2)}`);

  // ---- expanded field reaches past the old 11.4 m pad ----
  await cdp.evaluate('window.__QA__.debug.look(Math.PI, 0); window.__QA__.debug.teleport(0, 14.0)');
  await key('KeyW', 'keyDown');
  await Bun.sleep(900);
  await key('KeyW', 'keyUp');
  await Bun.sleep(120);
  const far = (await state()).player.position;
  check('arena extends past old pad', far[2] > 16 && Number.isFinite(far[1]), `z=${Number(far[2]).toFixed(2)}`);

  // ---- drag-look fallback (real mouse) ----
  await cdp.evaluate('document.exitPointerLock && document.exitPointerLock()');
  await Bun.sleep(220);
  const beforeYaw = (await state()).player.yaw;
  await mouse('mousePressed', W / 2, H / 2);
  await cdp.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W / 2 + 220, y: H / 2, button: 'left', buttons: 1, pointerType: 'mouse' });
  await mouse('mouseReleased', W / 2 + 220, H / 2);
  await Bun.sleep(180);
  const afterYaw = (await state()).player.yaw;
  check('mouse drag looks', Math.abs(afterYaw - beforeYaw) > 0.05, `${beforeYaw.toFixed(2)} → ${afterYaw.toFixed(2)}`);

  // ---- free look: sandboxed frames deny pointer lock, plain mousemove must look ----
  await cdp.evaluate(`document.dispatchEvent(new Event('pointerlockerror'))`);
  await Bun.sleep(150);
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: W / 2, y: H / 2, button: 'none', buttons: 0, pointerType: 'mouse'
  });
  await Bun.sleep(80);
  const freeBefore = await state();
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: W / 2 + 180, y: H / 2, button: 'none', buttons: 0, pointerType: 'mouse'
  });
  await Bun.sleep(200);
  const freeAfter = await state();
  const freeCursor = await cdp.evaluate(`document.body.classList.contains('look-free')`);
  check(
    'free look tracks mouse',
    freeAfter.player.lookMode === 'free' && freeCursor &&
      Math.abs(freeAfter.player.yaw - freeBefore.player.yaw) > 0.05,
    `mode=${freeAfter.player.lookMode} cursorHidden=${freeCursor} yaw ${freeBefore.player.yaw.toFixed(2)} → ${freeAfter.player.yaw.toFixed(2)}`
  );

  // ---- cursor leaving the window pauses the view and must not snap back ----
  const pauseYaw0 = (await state()).player.yaw;
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: W + 120, y: Math.round(H / 2), button: 'none', buttons: 0, pointerType: 'mouse'
  });
  await Bun.sleep(650);
  const outside = await state();
  check(
    'pointer leave pauses look',
    outside.player.pointerInside === false && Math.abs(outside.player.yaw - pauseYaw0) < 0.02,
    `inside=${outside.player.pointerInside} yawΔ=${(outside.player.yaw - pauseYaw0).toFixed(3)}`
  );
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: W / 2, y: Math.round(H / 2), button: 'none', buttons: 0, pointerType: 'mouse'
  });
  await Bun.sleep(180);
  const reentered = await state();
  check(
    'pointer re-entry does not snap',
    reentered.player.pointerInside === true && Math.abs(reentered.player.yaw - outside.player.yaw) < 0.02,
    `inside=${reentered.player.pointerInside} yawΔ=${(reentered.player.yaw - outside.player.yaw).toFixed(3)}`
  );

  // ---- edge assist requires a dwell, then still turns ----
  await focusGame();
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: W - 4, y: Math.round(H / 2), button: 'none', buttons: 0, pointerType: 'mouse'
  });
  await Bun.sleep(120);
  const edgeYaw0 = (await state()).player.yaw;
  await Bun.sleep(900);
  const edgeYaw1 = (await state()).player.yaw;
  check('edge dwell turns view', Math.abs(edgeYaw1 - edgeYaw0) > 0.15, `yawΔ=${(edgeYaw1 - edgeYaw0).toFixed(3)}`);

  // ---- free look fires immediately on press, no drag delay ----
  await Bun.sleep(250);
  const pressShots = (await state()).weapon.shots;
  await mouse('mousePressed', W / 2, H / 2);
  await Bun.sleep(70);
  const downShots = (await state()).weapon.shots;
  await mouse('mouseReleased', W / 2, H / 2);
  check('free look fires on press', downShots > pressShots, `shots ${pressShots} → ${downShots}`);

  // ---- releasing outside the window must not leave the trigger stuck ----
  await mouse('mousePressed', W / 2, H / 2);
  await Bun.sleep(80);
  const heldShots = (await state()).weapon.shots;
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: W + 120, y: Math.round(H / 2), button: 'left', buttons: 1, pointerType: 'mouse'
  });
  await Bun.sleep(550);
  const afterLeaveShots = (await state()).weapon.shots;
  await mouse('mouseReleased', W / 2, H / 2);
  check('pointer leave stops firing', afterLeaveShots === heldShots, `shots ${heldShots} → ${afterLeaveShots}`);

  // ---- compose a gameplay frame with live droned ----
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.debug.god(true);
    Q.debug.look(Math.PI, -0.03);
    Q.debug.teleport(0, 3.6);
    Q.systems.drones.clearAll(false);
    const cam = Q.camera;
    const fwd = cam.getWorldDirection(cam.position.clone()).normalize();
    const right = new cam.position.constructor().setFromMatrixColumn(cam.matrixWorld, 0);
    for (const [d, off, y] of [[15, -3.2, 3.4], [19, 2.6, 4.6], [23, -0.4, 5.4]]) {
      const p = cam.position.clone().addScaledVector(fwd, d).addScaledVector(right, off);
      Q.systems.drones.spawnAt(p.x, y, p.z);
    }
  })()`);
  await Bun.sleep(1400);
  await shot('03-gameplay.png');

  // ---- ADS via real right mouse ----
  await mouse('mousePressed', W / 2, H / 2, 'right');
  await Bun.sleep(520);
  s = await state();
  check('ADS engages', s.weapon.aiming > 0.6 && s.player.fov < 60, `aim=${s.weapon.aiming.toFixed(2)} fov=${s.player.fov.toFixed(1)}`);
  await shot('04-ads.png');
  await mouse('mouseReleased', W / 2, H / 2, 'right');
  await Bun.sleep(200);

  // ---- shooting: freeze one drone dead ahead, then real clicks ----
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.systems.drones.clearAll(false);
    Q.debug.look(Math.PI, -0.02);
    Q.systems.drones.setFrozen(false);
    Q.debug.spawnDroneAhead(10, 0.02);
    Q.systems.drones.setFrozen(true);
    Q.systems.drones.drones.forEach(d => { d.group.rotation.y = Math.PI; });
    Q.systems.drones.clearBolts();
  })()`);
  await Bun.sleep(300);
  const shots0 = (await state()).weapon.shots;
  const hits0 = (await state()).weapon.hits;
  const kills0 = (await state()).director.kills;
  for (let i = 0; i < 12; i++) {
    await mouse('mousePressed', W / 2, H / 2);
    await mouse('mouseReleased', W / 2, H / 2);
    await Bun.sleep(185);
  }
  await Bun.sleep(300);
  s = await state();
  check('rifle fire consumes ammo', s.weapon.ammo < s.weapon.magSize, `${s.weapon.ammo}/${s.weapon.magSize}`);
  check('rifle lands hits', s.weapon.hits > hits0 || s.director.kills > kills0, `hits ${hits0} → ${s.weapon.hits}, shots ${shots0} → ${s.weapon.shots}`);
  check('rifle kills drone', s.director.kills > kills0, `kills ${kills0} → ${s.director.kills}`);
  check('kill awards score', s.director.score > 0, `score=${s.director.score}`);
  const audioAfterShots = s.audio.level;
  await shot('05-combat.png');

  // ---- explosion still via forced kill on a fresh drone ----
  await cdp.evaluate(`(() => {
    const Q = window.__QA__; Q.systems.drones.setFrozen(false);
    const p = Q.camera.position.clone().addScaledVector(Q.camera.getWorldDirection(Q.camera.position.clone()), 12);
    const d = Q.systems.drones.spawnAt(p.x, 2.8, p.z);
    Q.systems.drones.damage(d, 999, d.group.position.clone(), true);
  })()`);
  await Bun.sleep(70);
  await shot('06-explosion.png');

  // ---- reload (real R key) ----
  const ammoBefore = (await state()).weapon.ammo;
  await key('KeyR', 'keyDown');
  await key('KeyR', 'keyUp');
  await Bun.sleep(220);
  s = await state();
  check('R starts reload', s.weapon.reloading === true, `ammo=${ammoBefore}`);
  await Bun.sleep(1900);
  s = await state();
  check('reload refills magazine', s.weapon.ammo === s.weapon.magSize, `${s.weapon.ammo}/${s.weapon.magSize}`);

  // ---- audio activity from shots + mute toggle ----
  check('audio level responds', audioAfterShots > 0.0015, `level=${audioAfterShots}`);
  await key('KeyM', 'keyDown');
  await key('KeyM', 'keyUp');
  await Bun.sleep(150);
  check('M mutes audio', (await state()).audio.muted === true);
  await key('KeyM', 'keyDown');
  await key('KeyM', 'keyUp');
  await Bun.sleep(150);
  check('M unmutes audio', (await state()).audio.muted === false);

  // ---- station hero framing ----
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.systems.drones.clearAll(false);
    Q.debug.teleport(7.4, 5.6);
    Q.debug.look(0.08, 0.02);
  })()`);
  await Bun.sleep(700);
  await shot('07-station.png');

  // ---- death + game over ----
  await cdp.evaluate('window.__QA__.debug.god(false); window.__QA__.debug.damagePlayer(220)');
  const died = await waitFor(async () => (await state()).director.state === 'gameover', 3500);
  s = await state();
  check('damage kills player', died && s.director.state === 'gameover', s.director.state);
  await Bun.sleep(900);
  const goVisible = await cdp.evaluate(`(() => {
    const el = document.querySelector('#gameover');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { opacity: Number(cs.opacity), visibility: cs.visibility, aria: el.getAttribute('aria-hidden') };
  })()`);
  check('game over overlay visible', Boolean(goVisible && goVisible.opacity > 0.9 && goVisible.visibility === 'visible'), JSON.stringify(goVisible));
  await shot('08-gameover.png');

  // ---- restart via real button input ----
  const restartBtn = await centerOf('#go-restart');
  if (!restartBtn) throw new Error('restart button missing');
  await mouse('mousePressed', restartBtn.x, restartBtn.y);
  await mouse('mouseReleased', restartBtn.x, restartBtn.y);
  await Bun.sleep(850);
  s = await state();
  check('restart returns to play', s.director.state === 'playing', s.director.state);
  check('restart resets vitals', s.director.health === 100 && s.director.wave >= 1, `hp=${s.director.health} wave=${s.director.wave}`);

  // ---- wave clear → intermission → next wave ----
  await cdp.evaluate('window.__QA__.debug.killAll()');
  const inter = await waitState('intermission', 4500);
  check('wave clears into intermission', inter.director.state === 'intermission', `state=${inter.director.state} kills=${inter.director.kills}`);
  const nextWave = await waitState('playing', 9500);
  check('next wave begins', nextWave.director.state === 'playing' && nextWave.director.wave >= 2, `wave=${nextWave.director.wave} alive=${nextWave.drones.alive}`);

  // ---- fps + errors (frame-counter delta; avoids rAF-promise deadlocks) ----
  await focusGame();
  await Bun.sleep(1800);
  const g0 = await framesNow();
  const t0 = Date.now();
  await Bun.sleep(2600);
  const g1 = await framesNow();
  const fps = +(((g1 - g0) * 1000) / Math.max(1, Date.now() - t0)).toFixed(1);
  s = await state();
  check('playable frame rate', fps >= 20, `${fps} fps · scale=${s.pixelRatio.toFixed(2)} quality=${s.quality} (headless/host cap)`);
  const errors = await cdp.evaluate('window.__errors || []');
  check('no window errors', errors.length === 0, errors.join(' | '));
  check('no runtime errors', cdp.runtimeErrors.length === 0, cdp.runtimeErrors.slice(0, 3).join(' | '));
  check('no failed assets', cdp.failedAssets.length === 0, cdp.failedAssets.slice(0, 3).join(' | '));

  const summary = { W, H, results, passed: results.every((r) => r.ok) };
  await Bun.write(path.join(shotsDir, 'e2e-report.json'), JSON.stringify(summary, null, 2));
  log(JSON.stringify({ passed: summary.passed, checks: results.length, failed: results.filter((r) => !r.ok).map((r) => r.name) }));
  await shutdown(summary.passed ? 0 : 1);
} catch (err) {
  log('E2E CRASH', err?.stack || err);
  const summary = { W, H, results, passed: false, crash: String(err) };
  await Bun.write(path.join(shotsDir, 'e2e-report.json'), JSON.stringify(summary, null, 2)).catch(() => {});
  await shutdown(1);
} finally {
  clearTimeout(watchdog);
}
