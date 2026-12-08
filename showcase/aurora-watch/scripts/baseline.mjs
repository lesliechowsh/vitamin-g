/**
 * Host ceiling evidence: measures requestAnimationFrame cadence on a blank
 * page and on the game in the same browser session, so a low game FPS can be
 * compared against the compositor's own cap under the current host load.
 *
 *   bun scripts/baseline.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';

const projectDir = path.resolve('.');
const file = path.join(projectDir, 'dist', 'index.html');
const blank = `<!doctype html><html><head><meta charset="utf-8"><title>blank</title>
<style>html,body{margin:0;height:100%;background:#000}</style></head>
<body><script>
window.__frames = 0;
(function tick(){ window.__frames++; requestAnimationFrame(tick); })();
</script></body></html>`;

const server = Bun.serve({
  port: 0,
  fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/blank') {
      return new Response(blank, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    return new Response(Bun.file(file), { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
});

const cdp = await launchCdpPage({ width: 1280, height: 720 });
const focus = async () => {
  try { await cdp.call('Page.bringToFront'); } catch {}
  try { await cdp.call('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch {}
};
const measure = async () => {
  await focus();
  return cdp.evaluate(`(async () => {
    const startFrames = window.__frames || 0;
    const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 3200));
    const frames = (window.__frames || 0) - startFrames;
    const ms = performance.now() - t0;
    return {
      frames,
      seconds: +(ms / 1000).toFixed(2),
      fps: +(frames / (ms / 1000)).toFixed(1),
      visibility: document.visibilityState
    };
  })()`, true);
};

const result = {
  at: new Date().toISOString(),
  loadavg: os.loadavg().map((n) => +n.toFixed(2)),
  cpuCount: os.cpus().length,
  blank: null,
  menu: null,
  play: null
};
try {
  await cdp.goto(`http://127.0.0.1:${server.port}/blank`);
  await Bun.sleep(500);
  result.blank = await measure();

  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await focus();
  await Bun.sleep(1500);
  result.menu = await measure();

  await cdp.evaluate(`window.__QA__.setMode('play')`);
  await Bun.sleep(1200);
  result.play = await measure();
  result.playState = await cdp.evaluate(`(() => {
    const q = window.__QA__;
    return {
      frames: q.frames ?? null,
      scale: q.debug.getQuality ? q.debug.getQuality() : null,
      renderer: q.renderer.info.render,
      size: [q.renderer.domElement.width, q.renderer.domElement.height]
    };
  })()`);
} finally {
  await cdp.close();
  server.stop(true);
}
const outPath = path.join(projectDir, 'shots', 'baseline.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
await Bun.write(outPath, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
