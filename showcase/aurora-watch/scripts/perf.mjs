import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';

const projectDir = path.resolve('.');
const server = Bun.serve({
  port: 0,
  fetch(req) {
    const url = new URL(req.url);
    const filePath = path.join(projectDir, 'dist', url.pathname === '/' ? 'index.html' : url.pathname);
    return new Response(Bun.file(filePath), { headers: { 'content-type': filePath.endsWith('.html') ? 'text/html' : 'application/octet-stream' } });
  }
});
const cdp = await launchCdpPage({ width: 1280, height: 720 });
try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await Bun.sleep(1200);
  const sample = async (label, setup) => {
    if (setup) await cdp.evaluate(setup);
    await Bun.sleep(1500);
    const stats = await cdp.evaluate(`(async () => {
      const times = [];
      let last = performance.now();
      await new Promise((resolve) => {
        const end = performance.now() + 3500;
        const f = (now) => { times.push(now - last); last = now; if (now >= end) resolve(); else requestAnimationFrame(f); };
        requestAnimationFrame(f);
      });
      const v = times.slice(3).sort((a,b)=>a-b);
      return { n: v.length, med: +v[Math.floor(v.length/2)].toFixed(2), p95: +v[Math.floor(v.length*0.95)].toFixed(2), fps: +(1000/v[Math.floor(v.length/2)]).toFixed(1) };
    })()`, true);
    console.log(label, JSON.stringify(stats));
  };

  await cdp.evaluate(`window.__QA__.setMode('play')`);
  await sample('baseline');
  await sample('static-shadows', `(() => { const r = window.__QA__.renderer; r.shadowMap.autoUpdate = false; })()`);
  await sample('no-shadow-render', `(() => { const r = window.__QA__.renderer; r.shadowMap.enabled = false; window.__QA__.scene.traverse(o => { if (o.material) { const m = Array.isArray(o.material)?o.material:[o.material]; m.forEach(x => x.needsUpdate = true); } }); })()`);
  await sample('pr-0.7', `(() => { const a = window.__QA__; a.renderer.setPixelRatio(0.7); a.renderer.setSize(innerWidth, innerHeight); const s = a.renderer.getDrawingBufferSize(new (a.renderer.getSize(new (Object.getPrototypeOf(a.camera.position).constructor)()).constructor)()); })()`);
  // simpler resize via postfx not accessible? systems.postfx yes
  await sample('pr-0.7-fixed', `(() => { const a = window.__QA__; a.renderer.setPixelRatio(0.7); a.renderer.setSize(innerWidth, innerHeight); const v = a.renderer.getDrawingBufferSize({ x: 0, y: 0, set(x,y){ this.x=x; this.y=y; return this; } }); a.systems.postfx.resize(v.x, v.y); })()`);
  await cdp.evaluate(`(() => { const a = window.__QA__; a.renderer.shadowMap.enabled = true; a.renderer.shadowMap.autoUpdate = false; a.scene.traverse(o => { if (o.material) { const m = Array.isArray(o.material)?o.material:[o.material]; m.forEach(x => x.needsUpdate = true); } }); })()`);
  await sample('shadows-back-on-static');
  await cdp.evaluate(`(() => { const s = window.__QA__.systems; s.skyDome.material = s.skyDome.material.clone(); })()`);
  await cdp.evaluate(`(() => { const s = window.__QA__.systems; s.points = null; s.snowfall.group.visible = false; })()`);
  await sample('no-snowfall');
  await cdp.evaluate(`(() => { const s = window.__QA__.systems; s.drones.root.visible = false; })()`);
  await sample('no-drones');
  await cdp.evaluate(`(() => { const s = window.__QA__.systems; s.station.group.visible = false; s.props.group.visible = false; })()`);
  await sample('no-station-props');
  await cdp.evaluate(`(() => { const s = window.__QA__.systems; s.terrain.group.visible = false; s.skyDome.visible = false; })()`);
  await sample('no-terrain-sky');
} finally {
  await cdp.close(); server.stop(true);
}
