import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';
const server = Bun.serve({ port: 0, fetch(req) { const u = new URL(req.url); const f = path.join(path.resolve('.'), 'dist', u.pathname === '/' ? 'index.html' : u.pathname); return new Response(Bun.file(f)); } });
const cdp = await launchCdpPage({ width: 1280, height: 720 });
const sample = async (label) => {
  const s = await cdp.evaluate(`(async () => {
    const times = []; let last = performance.now();
    await new Promise(r => { const end = performance.now()+3500; const f=(now)=>{ times.push(now-last); last=now; if(now>=end) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const v = times.slice(3).sort((a,b)=>a-b);
    return { med: +v[Math.floor(v.length/2)].toFixed(1), p95: +v[Math.floor(v.length*0.95)].toFixed(1), state: window.__QA__.getState().director.state, drones: window.__QA__.getState().drones.alive, health: window.__QA__.getState().director.health, fps: +(1000/v[Math.floor(v.length/2)]).toFixed(1) };
  })()`, true);
  console.log(label, JSON.stringify(s));
};
try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  await cdp.evaluate(`window.__QA__.setMode('play'); window.__QA__.debug.god(true)`);
  await Bun.sleep(1000);
  await sample('t2s');
  await Bun.sleep(9000);
  await sample('t13s');
  await sample('t17s');
  await cdp.evaluate(`window.__QA__.systems.drones.root.visible = false`);
  await sample('t21s no-drones');
  await cdp.evaluate(`window.__QA__.systems.postfx.compositeMat.uniforms.uUseBloom.value = 0`);
  await sample('t25s no-bloom');
  await cdp.evaluate(`window.__QA__.systems.postfx.compositeMat.uniforms.uUseAO.value = 0`);
  await sample('t29s no-ao');
} finally { await cdp.close(); server.stop(true); }
