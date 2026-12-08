/**
 * AURORA WATCH — native-resolution review stills.
 * Forces 1× pixel ratio + HIGH post-FX (bypassing the adaptive quality stepper)
 * so screenshots show the authored image rather than the host's fallback tier.
 *
 *   bun scripts/beauty.mjs [--width 1920] [--height 1080]
 */
import fs from 'node:fs';
import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fallback;
};
const W = getArg('--width', 1920);
const H = getArg('--height', 1080);
const projectDir = path.resolve('.');
const outDir = path.join(projectDir, 'shots', 'beauty');
fs.mkdirSync(outDir, { recursive: true });

const server = Bun.serve({
  port: 0,
  fetch() {
    return new Response(Bun.file(path.join(projectDir, 'dist', 'index.html')), {
      headers: { 'content-type': 'text/html' }
    });
  }
});

const cdp = await launchCdpPage({ width: W, height: H });
const sleep = (ms) => Bun.sleep(ms);
const logLines = [];
const note = (...parts) => {
  const line = parts.join(' ');
  console.log(line);
  logLines.push(line);
};

async function focus() {
  try { await cdp.call('Page.bringToFront'); } catch {}
  try { await cdp.call('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch {}
}
async function forceQuality(scale = 1) {
  return cdp.evaluate(`window.__QA__.debug.setQuality(${scale}, 'HIGH')`);
}
async function capture(name, settle = 260) {
  await focus();
  await forceQuality(1);
  await sleep(settle);
  const buf = await cdp.capturePng();
  await Bun.write(path.join(outDir, name), buf);
  note('STILL', name, `${Math.round(buf.length / 1024)}kb`);
}
async function captureNow(name) {
  await focus();
  const buf = await cdp.capturePng();
  await Bun.write(path.join(outDir, name), buf);
  note('STILL', name, `${Math.round(buf.length / 1024)}kb`);
}

try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await focus();
  await sleep(1200);
  await capture('01-menu.png');

  // Real click so audio unlocks and the deploy transition plays.
  const start = await cdp.evaluate(`(() => {
    const r = document.querySelector('#menu-start').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.call('Input.dispatchMouseEvent', {
      type, x: Math.round(start.x), y: Math.round(start.y), button: 'left',
      buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'mouse'
    });
  }
  await sleep(1150);
  await capture('02-deploy.png');
  await sleep(1900);
  await focus();
  await forceQuality(1);

  // Arena: drone formation over the snowfield, facing away from the station.
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.debug.god(true);
    Q.debug.look(Math.PI, -0.035);
    Q.debug.teleport(0, 3.6);
    Q.systems.drones.clearAll(false);
    const cam = Q.camera;
    const fwd = cam.getWorldDirection(cam.position.clone()).normalize();
    const right = new cam.position.constructor().setFromMatrixColumn(cam.matrixWorld, 0);
    for (const [d, off, y] of [[14, -3.6, 3.3], [18, 2.9, 4.4], [24, -0.7, 5.6], [29, 3.8, 6.4]]) {
      const p = cam.position.clone().addScaledVector(fwd, d).addScaledVector(right, off);
      Q.systems.drones.spawnAt(p.x, y, p.z);
    }
  })()`);
  await sleep(1500);
  await cdp.evaluate('window.__QA__.systems.drones.setFrozen(true)');
  await sleep(250);
  await capture('03-arena.png');

  // ADS: same formation, optic centered.
  await focus();
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mousePressed', x: W / 2, y: H / 2, button: 'right', buttons: 2,
    clickCount: 1, pointerType: 'mouse'
  });
  await sleep(560);
  await capture('04-ads.png');
  await cdp.call('Input.dispatchMouseEvent', {
    type: 'mouseReleased', x: W / 2, y: H / 2, button: 'right', buttons: 0,
    clickCount: 1, pointerType: 'mouse'
  });

  // Explosion: freeze a close drone, then detonate it 70 ms before the still.
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.systems.drones.clearAll(false);
    Q.debug.look(Math.PI, -0.02);
    Q.systems.drones.setFrozen(false);
    Q.debug.spawnDroneAhead(12, 0.05);
    Q.systems.drones.setFrozen(true);
  })()`);
  await sleep(350);
  await forceQuality(1);
  await sleep(320);
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    const d = Q.systems.drones.drones[0];
    if (d) Q.systems.drones.damage(d, 999, d.group.position.clone(), true);
  })()`);
  await sleep(70);
  await captureNow('05-kill.png');

  // Register real trigger pulls so the after-action report has honest accuracy.
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.systems.drones.clearAll(false);
    Q.debug.look(Math.PI, -0.02);
    Q.systems.drones.setFrozen(false);
    Q.debug.spawnDroneAhead(9, 0.04);
    Q.systems.drones.setFrozen(true);
  })()`);
  await sleep(240);
  for (let i = 0; i < 6; i++) {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await cdp.call('Input.dispatchMouseEvent', {
        type, x: W / 2, y: H / 2, button: 'left',
        buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'mouse'
      });
    }
    await sleep(190);
  }
  await sleep(300);
  const report = await cdp.evaluate(`(() => {
    const s = window.__QA__.systems;
    const r = s.director.report();
    return { ...r, shots: s.weapon.shots, hits: s.weapon.hits };
  })()`);
  note('REPORT', JSON.stringify(report));
  if (!(report.shots > 0 && report.hits > 0 && report.accuracy > 0 && report.hits <= report.shots)) {
    throw new Error('after-action report is impossible: ' + JSON.stringify(report));
  }

  // Station hero: keep the warm practicals and a pair of Warden silhouettes.
  await cdp.evaluate(`(() => {
    const Q = window.__QA__;
    Q.systems.drones.clearAll(false);
    Q.systems.drones.setFrozen(false);
    Q.debug.teleport(7.4, 5.6);
    Q.debug.look(0.08, 0.02);
    const a = Q.systems.drones.spawnAt(3.1, 7.2, -7.4);
    const b = Q.systems.drones.spawnAt(-3.4, 8.4, -5.2);
    void a; void b;
    Q.systems.drones.setFrozen(true);
  })()`);
  await sleep(420);
  await capture('06-station.png');

  // Death overlay over the station composition.
  await cdp.evaluate('window.__QA__.debug.god(false); window.__QA__.debug.damagePlayer(240)');
  await sleep(1100);
  await capture('07-gameover.png');

  note(JSON.stringify({
    outDir,
    stills: fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort()
  }));
  await Bun.write(path.join(projectDir, 'shots', 'beauty.log'), `${logLines.join('\n')}\n`);
} catch (err) {
  console.error('BEAUTY CRASH', err);
  process.exitCode = 1;
} finally {
  await cdp.close();
  server.stop(true);
}
