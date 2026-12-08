import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';

const projectDir = path.resolve('.');
const server = Bun.serve({
  port: 0,
  fetch(req) {
    const url = new URL(req.url);
    const filePath = path.join(projectDir, 'dist', url.pathname === '/' ? 'index.html' : url.pathname);
    const file = Bun.file(filePath);
    return new Response(file, { headers: { 'content-type': filePath.endsWith('.html') ? 'text/html' : 'application/octet-stream' } });
  }
});
const base = `http://127.0.0.1:${server.port}/`;
const cdp = await launchCdpPage({ width: 1280, height: 720 });
try {
  await cdp.goto(base);
  await cdp.waitForFunction('window.__QA__', 20000);
  await Bun.sleep(1500);
  const scan = await cdp.evaluate(`(() => {
    const api = window.__QA__;
    const out = { degenerate: [], big: [], lights: 0, meshes: 0 };
    api.scene.traverse(o => {
      if (o.isLight) out.lights++;
      if (!o.isMesh) return;
      out.meshes++;
      const g = o.geometry;
      const pos = g.attributes.position;
      if (!pos) return;
      const idx = g.index;
      let bad = 0;
      const triCount = idx ? idx.count / 3 : pos.count / 3;
      for (let i = 0; i < triCount; i++) {
        const a = idx ? idx.getX(i*3) : i*3;
        const b = idx ? idx.getX(i*3+1) : i*3+1;
        const c = idx ? idx.getX(i*3+2) : i*3+2;
        const ax=pos.getX(a), ay=pos.getY(a), az=pos.getZ(a);
        const bx=pos.getX(b), by=pos.getY(b), bz=pos.getZ(b);
        const cx=pos.getX(c), cy=pos.getY(c), cz=pos.getZ(c);
        const ux=bx-ax, uy=by-ay, uz=bz-az, vx=cx-ax, vy=cy-ay, vz=cz-az;
        const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
        if (!Number.isFinite(ax+ay+az+bx+by+bz+cx+cy+cz) || Math.hypot(nx,ny,nz) < 1e-9) bad++;
      }
      if (bad) out.degenerate.push({ name: o.name || o.parent?.name || 'unnamed', bad, tris: triCount });
      if (triCount > 30000) out.big.push({ name: o.name || 'unnamed', tris: triCount });
    });
    return out;
  })()`);
  console.log('SCAN', JSON.stringify(scan, null, 1));

  const sample = async (label, setup) => {
    if (setup) await cdp.evaluate(setup);
    const fps = await cdp.evaluate(`(async () => {
      await new Promise(r => { let n=0; const f=()=>{ if(++n>40) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const t0 = performance.now(); let frames = 0; await new Promise(r => { const end = performance.now()+2500; const f=()=>{ frames++; if(performance.now()>end) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      return +(frames / ((performance.now()-t0)/1000)).toFixed(1);
    })()`, true);
    console.log('FPS', label, fps);
  };

  await sample('menu');
  await cdp.evaluate(`window.__QA__.setMode('play')`);
  await Bun.sleep(1200);
  await sample('play');
  await cdp.evaluate(`window.__QA__.systems.postfx.compositeMat.uniforms.uUseBloom.value = 0`);
  await sample('no-bloom');
  await cdp.evaluate(`window.__QA__.systems.postfx.compositeMat.uniforms.uUseAO.value = 0`);
  await sample('no-bloom-no-ao');
  await cdp.evaluate(`window.__QA__.renderer.shadowMap.enabled = false; window.__QA__.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; })`);
  await sample('no-shadows');
  await cdp.evaluate(`window.__QA__.systems.drones.root.visible = false; window.__QA__.systems.snowfall.group.visible = false;`);
  await sample('no-drones-snow');
  await cdp.evaluate(`window.__QA__.systems.station.group.visible = false; window.__QA__.systems.props.group.visible = false;`);
  await sample('no-station-props');
  await cdp.evaluate(`window.__QA__.systems.skyDome.visible = false; window.__QA__.systems.terrain.group.visible = false;`);
  await sample('empty');
  console.log('INFO', JSON.stringify(await cdp.evaluate(`(() => { const a=window.__QA__; return { render: a.renderer.info.render, pr: a.renderer.getPixelRatio(), size: [a.renderer.domElement.width, a.renderer.domElement.height], gl: a.renderer.getContext().getParameter(a.renderer.getContext().RENDERER) }; })()`), null, 1));
} finally {
  await cdp.close();
  server.stop(true);
}
