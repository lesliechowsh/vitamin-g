import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';
const server = Bun.serve({ port: 0, fetch(req) { const u = new URL(req.url); const f = path.join(path.resolve('.'), 'dist', u.pathname === '/' ? 'index.html' : u.pathname); return new Response(Bun.file(f)); } });
const cdp = await launchCdpPage({ width: 1280, height: 720 });
try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await cdp.evaluate(`window.__QA__.setMode('play'); window.__QA__.debug.god(true)`);
  await Bun.sleep(2500);
  const run = async (label, setup) => {
    if (setup) await cdp.evaluate(setup);
    await Bun.sleep(300);
    const r = await cdp.evaluate(`(() => {
      const a = window.__QA__, s = a.systems;
      const gl = a.renderer.getContext();
      const opts = { exposure: 1.36, letterbox: 0, fade: 0, grain: 0.0055 };
      for (let i = 0; i < 4; i++) { s.postfx.render(s.scene, s.camera, opts); }
      gl.finish();
      const times = [];
      for (let i = 0; i < 14; i++) {
        const t0 = performance.now();
        s.postfx.render(s.scene, s.camera, opts);
        gl.finish();
        times.push(performance.now() - t0);
      }
      times.sort((x, y) => x - y);
      return { med: +times[7].toFixed(2), min: +times[0].toFixed(2), max: +times[13].toFixed(2) };
    })()`, true);
    console.log(label, JSON.stringify(r));
  };
  await run('full');
  await run('no-bloom', `window.__QA__.systems.postfx.compositeMat.uniforms.uUseBloom.value = 0`);
  await run('no-ao', `window.__QA__.systems.postfx.compositeMat.uniforms.uUseAO.value = 0`);
  await run('no-bloom-ao', `(() => { const c = window.__QA__.systems.postfx.compositeMat.uniforms; c.uUseAO.value = 0; c.uUseBloom.value = 0; })()`);
  await run('no-drones', `window.__QA__.systems.drones.root.visible = false`);
  await run('no-sky', `window.__QA__.systems.skyDome.visible = false`);
  await run('half-res', `(() => { const a=window.__QA__; a.renderer.setPixelRatio(0.5); a.renderer.setSize(innerWidth, innerHeight); const s=a.renderer.getDrawingBufferSize(new a.camera.position.constructor()); a.systems.postfx.resize(s.x,s.y); })()`);
} finally { await cdp.close(); server.stop(true); }
