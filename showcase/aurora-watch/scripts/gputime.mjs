import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';
const server = Bun.serve({ port: 0, fetch(req) { const u = new URL(req.url); const f = path.join(path.resolve('.'), 'dist', u.pathname === '/' ? 'index.html' : u.pathname); return new Response(Bun.file(f)); } });
const cdp = await launchCdpPage({ width: 1280, height: 720 });
try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await cdp.evaluate(`window.__QA__.setMode('play'); window.__QA__.debug.god(true)`);
  await Bun.sleep(2000);
  const out = await cdp.evaluate(`(() => {
    const a = window.__QA__, s = a.systems;
    const gl = a.renderer.getContext();
    const px = new Uint8Array(4);
    const opts = { exposure: 1.36, letterbox: 0, fade: 0, grain: 0.0055 };
    for (let i = 0; i < 3; i++) { s.postfx.render(s.scene, s.camera, opts); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); }
    const times = [];
    for (let i = 0; i < 12; i++) {
      const t0 = performance.now();
      s.postfx.render(s.scene, s.camera, opts);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
      times.push(performance.now() - t0);
    }
    times.sort((x,y)=>x-y);
    const cam = s.camera;
    return { med: +times[6].toFixed(2), min: +times[0].toFixed(2), max: +times[11].toFixed(2), pos: cam.position.toArray().map(v=>+v.toFixed(2)), rot: [cam.rotation.x,cam.rotation.y].map(v=>+v.toFixed(2)), drones: a.getState().drones.alive };
  })()`, true);
  console.log('PLAY', JSON.stringify(out));
  await cdp.evaluate(`window.__QA__.setMode('menu')`);
  await Bun.sleep(800);
  const out2 = await cdp.evaluate(`(() => {
    const a = window.__QA__, s = a.systems;
    const gl = a.renderer.getContext(); const px = new Uint8Array(4);
    const opts = { exposure: 1.52, letterbox: 0.082, fade: 0, grain: 0.0065 };
    for (let i = 0; i < 3; i++) { s.postfx.render(s.scene, s.camera, opts); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); }
    const times = [];
    for (let i = 0; i < 12; i++) { const t0=performance.now(); s.postfx.render(s.scene, s.camera, opts); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); times.push(performance.now()-t0); }
    times.sort((x,y)=>x-y);
    return { med:+times[6].toFixed(2), min:+times[0].toFixed(2), max:+times[11].toFixed(2) };
  })()`, true);
  console.log('MENU', JSON.stringify(out2));
} finally { await cdp.close(); server.stop(true); }
