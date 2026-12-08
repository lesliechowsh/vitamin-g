import path from 'node:path';
import { launchCdpPage } from '../../../.agents/skills/procedural-threejs-cinema-game/tools/cdp.mjs';
const server = Bun.serve({ port: 0, fetch(req) { const u = new URL(req.url); const f = path.join(path.resolve('.'), 'dist', u.pathname === '/' ? 'index.html' : u.pathname); return new Response(Bun.file(f)); } });
const cdp = await launchCdpPage({ width: 800, height: 450 });
try {
  await cdp.goto(`http://127.0.0.1:${server.port}/`);
  await cdp.waitForFunction('window.__QA__', 20000);
  const out = await cdp.evaluate(`(() => {
    const api = window.__QA__;
    const res = [];
    api.scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const g = o.geometry; const pos = g.attributes.position; const idx = g.index;
      if (!pos) return;
      const tris = idx ? idx.count/3 : pos.count/3;
      if (!(tris > 0 && tris < 50000)) return;
      let bad = [];
      for (let t = 0; t < tris; t++) {
        const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
        const ax=pos.getX(i1)-pos.getX(i0), ay=pos.getY(i1)-pos.getY(i0), az=pos.getZ(i1)-pos.getZ(i0);
        const bx=pos.getX(i2)-pos.getX(i0), by=pos.getY(i2)-pos.getY(i0), bz=pos.getZ(i2)-pos.getZ(i0);
        const cx=ay*bz-az*by, cy=az*bx-ax*bz, cz=ax*by-ay*bx;
        if (cx*cx+cy*cy+cz*cz < 1e-14) { bad.push({ t, i0, i1, i2, p0:[pos.getX(i0),pos.getY(i0),pos.getZ(i0)], p1:[pos.getX(i1),pos.getY(i1),pos.getZ(i1)], p2:[pos.getX(i2),pos.getY(i2),pos.getZ(i2)] }); if (bad.length >= 4) break; }
      }
      if (bad.length) res.push({ name: o.name || o.parent?.name || 'unnamed', tris, bad });
    });
    return res;
  })()`);
  console.log(JSON.stringify(out, null, 1));
} finally { await cdp.close(); server.stop(true); }
