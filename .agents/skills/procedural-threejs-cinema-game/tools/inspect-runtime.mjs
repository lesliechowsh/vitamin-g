#!/usr/bin/env bun
/**
 * inspect-runtime.mjs — Pure-Bun scene-agnostic live WebGL2 topology, Canvas2D signage UV coverage,
 * per-asset craft floor, real-time FPS, and auto-projected 1:1 crop verifier (v4.2, zero Playwright).
 * Usage:
 *   bun <skillDir>/tools/inspect-runtime.mjs <projectDir> [--out <dir>] [--fps-sec 6] [--seek 18.5] [--style photoreal-filmic]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launchCdpPage } from './cdp.mjs';

const args = process.argv.slice(2);
const projectDir = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.');
const getArg = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const outDir = path.resolve(getArg('--out', path.join(projectDir, 'review/inspect')));
const fpsSec = Math.max(2, Number(getArg('--fps-sec', '6')));
const seekSec = getArg('--seek', null);
const style = getArg('--style', 'photoreal-filmic');

const require = createRequire(path.join(projectDir, 'package.json'));
const ffmpegPath = require('ffmpeg-static');

const DIST_DIR = path.join(projectDir, 'dist');
if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error(JSON.stringify({ passed: false, error: `Missing ${path.join(DIST_DIR, 'index.html')}; run tools/build.mjs first.` }));
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const mimes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.json': 'application/json'
};
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  fetch(req) {
    const reqPath = new URL(req.url).pathname;
    const filePath = path.join(DIST_DIR, reqPath === '/' ? 'index.html' : reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      return new Response('Not found', { status: 404 });
    }
    return new Response(Bun.file(filePath), {
      headers: { 'Content-Type': mimes[path.extname(filePath)] || 'application/octet-stream' }
    });
  }
});
const baseUrl = `http://127.0.0.1:${server.port}/`;

let cdp;
try {
  cdp = await launchCdpPage({ width: 1280, height: 720 });
  await cdp.goto(baseUrl);
  await cdp.waitForFunction("window.__INSPECT__ || window.__QA || window.__FILM__ || document.querySelector('canvas')", 20000);
  await Bun.sleep(700);

  // Allow shaders & rolling P99 auto-quality steppers to settle cleanly before timing steady-state FPS
  const fpsStats = await cdp.evaluate(`(async () => {
    const api = window.__INSPECT__ || window.__QA || {};
    if (api.setMode) { try { api.setMode('play'); } catch {} }
    await new Promise((resolve) => {
      let warm = 0;
      const warmEnd = performance.now() + 11500;
      const wStep = (now) => {
        warm++;
        if (warm >= 210 || now >= warmEnd) resolve();
        else requestAnimationFrame(wStep);
      };
      requestAnimationFrame(wStep);
    });
    const times = [];
    const deadline = performance.now() + ${fpsSec * 1000};
    await new Promise((resolve) => {
      let last = performance.now();
      const step = (now) => {
        times.push(now - last);
        last = now;
        if (now >= deadline) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const valid = times.slice(2).sort((a, b) => a - b);
    const medMs = valid[Math.floor(valid.length * 0.5)] || 33.3;
    const p95Ms = valid[Math.min(valid.length - 1, Math.floor(valid.length * 0.95))] || 33.3;
    return {
      samples: valid.length,
      medianMs: +medMs.toFixed(2),
      p95Ms: +p95Ms.toFixed(2),
      medianFps: +(1000 / Math.max(0.1, medMs)).toFixed(1)
    };
  })()`, true);

  if (seekSec !== null) {
    await cdp.setViewport(1920, 1080);
    await cdp.evaluate(`(() => {
      const api = window.__INSPECT__ || window.__QA || window.__FILM__;
      if (api?.seek) api.seek(${Number(seekSec)});
    })()`);
    await Bun.sleep(200);
  }

  const sceneAudit = await cdp.evaluate(`((finishStyle) => {
    const api = window.__INSPECT__ || window.__QA || {};
    const scene = api.scene || window.__SCENE__ || null;
    const renderer = api.renderer || window.__RENDERER__ || null;
    const camera = api.camera || window.__CAMERA__ || null;
    const winErrors = Array.isArray(window.__errors) ? [...window.__errors] : [];
    if (!scene) return { sceneHookMissing: true, winErrors, renderInfo: renderer?.info?.render || null };

    scene.updateMatrixWorld(true);
    let meshCount = 0, totalTriangles = 0, nanVerts = 0, degenerateTris = 0;
    const canvasSignageIssues = [], canvasSignageAudited = [], unmappedOpaqueMaterials = [], signageCrops = [];
    const perAssetStats = new Map();

    const getAssetKey = (obj) => {
      let cur = obj, topNamed = obj.name || 'unnamed';
      while (cur && cur.parent && cur.parent !== scene) {
        cur = cur.parent;
        if (cur.name) topNamed = cur.name;
      }
      return topNamed;
    };

    const projectBoxScreen = (obj) => {
      if (!camera) return null;
      const pos = obj.geometry?.attributes?.position;
      if (!pos) return null;
      const mw = obj.matrixWorld.elements;
      let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 120))) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const wx = mw[0] * x + mw[4] * y + mw[8] * z + mw[12];
        const wy = mw[1] * x + mw[5] * y + mw[9] * z + mw[13];
        const wz = mw[2] * x + mw[6] * y + mw[10] * z + mw[14];
        if (wx < minX) minX = wx; if (wy < minY) minY = wy; if (wz < minZ) minZ = wz;
        if (wx > maxX) maxX = wx; if (wy > maxY) maxY = wy; if (wz > maxZ) maxZ = wz;
      }
      const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
      const vm = camera.matrixWorldInverse.elements, pm = camera.projectionMatrix.elements;
      const vx = vm[0]*cx + vm[4]*cy + vm[8]*cz + vm[12], vy = vm[1]*cx + vm[5]*cy + vm[9]*cz + vm[13];
      const vz = vm[2]*cx + vm[6]*cy + vm[10]*cz + vm[14], vw = vm[3]*cx + vm[7]*cy + vm[11]*cz + vm[15];
      const px = pm[0]*vx + pm[4]*vy + pm[8]*vz + pm[12]*vw, py = pm[1]*vx + pm[5]*vy + pm[9]*vz + pm[13]*vw;
      const pz = pm[2]*vx + pm[6]*vy + pm[10]*vz + pm[14]*vw, pw = pm[3]*vx + pm[7]*vy + pm[11]*vz + pm[15]*vw;
      if (pw <= 0.001) return null;
      const ndcx = px / pw, ndcy = py / pw, ndcz = pz / pw;
      if (ndcz < -1 || ndcz > 1) return null;
      return { cxNorm: ndcx * 0.5 + 0.5, cyNorm: 0.5 - ndcy * 0.5, inView: Math.abs(ndcx) <= 1.05 && Math.abs(ndcy) <= 1.05 };
    };

    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      const geo = obj.geometry, pos = geo?.attributes?.position;
      if (!pos) return;
      meshCount++;
      const instances = obj.isInstancedMesh ? obj.count : 1;
      const idx = geo.index;
      const tris = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      totalTriangles += tris * instances;

      const assetKey = getAssetKey(obj);
      const entry = perAssetStats.get(assetKey) || { name: assetKey, subMeshes: 0, triangles: 0, textured: false };
      entry.subMeshes++;
      entry.triangles += tris * instances;

      for (let i = 0; i < pos.count; i++) {
        if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) { nanVerts++; break; }
      }
      if (!obj.isInstancedMesh && tris > 0 && tris < 50000) {
        const step = Math.max(1, Math.floor(tris / 4000));
        for (let t = 0; t < tris; t += step) {
          const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
          const ax = pos.getX(i1)-pos.getX(i0), ay = pos.getY(i1)-pos.getY(i0), az = pos.getZ(i1)-pos.getZ(i0);
          const bx = pos.getX(i2)-pos.getX(i0), by = pos.getY(i2)-pos.getY(i0), bz = pos.getZ(i2)-pos.getZ(i0);
          const cx = ay*bz-az*by, cy = az*bx-ax*bz, cz = ax*by-ay*bx;
          if (cx*cx + cy*cy + cz*cz < 1e-14) { degenerateTris++; break; }
        }
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const uv = geo.attributes.uv;
      for (const m of mats) {
        if (!m) continue;
        const tex = m.map;
        const isCanvas = Boolean(tex && (tex.isCanvasTexture || tex.image?.tagName === 'CANVAS'));
        if (tex || m.normalMap || m.roughnessMap || m.vertexColors || m.onBeforeCompile) entry.textured = true;
        if (isCanvas && uv) {
          let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
          for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i), v = uv.getY(i);
            if (u < uMin) uMin = u; if (u > uMax) uMax = u;
            if (v < vMin) vMin = v; if (v > vMax) vMax = v;
          }
          const spanU = +(uMax - uMin).toFixed(3), spanV = +(vMax - vMin).toFixed(3);
          const info = { mesh: obj.name || assetKey, uvRange: [+uMin.toFixed(3), +uMax.toFixed(3), +vMin.toFixed(3), +vMax.toFixed(3)], spanU, spanV };
          canvasSignageAudited.push(info);
          if (spanU < 0.85 || spanV < 0.85 || uMin < -0.05 || uMax > 1.05 || vMin < -0.05 || vMax > 1.05) {
            canvasSignageIssues.push(info);
          }
          const proj = projectBoxScreen(obj);
          if (proj?.inView) signageCrops.push({ name: 'sign-' + (obj.name || assetKey).replace(/[^a-z0-9_-]/gi, '_'), ...proj });
        }
        const isOpaquePbr = m.isMeshStandardMaterial && !m.transparent && !m.alphaTest && !/sky|mist|snow|water|glass|emissive|particle/i.test(obj.name || '');
        if (finishStyle === 'photoreal-filmic' && isOpaquePbr) {
          if (!m.normalMap && !m.roughnessMap && !m.map && !m.vertexColors && !m.onBeforeCompile && !m.emissiveIntensity) {
            unmappedOpaqueMaterials.push(obj.name || assetKey);
          }
        }
      }
      perAssetStats.set(assetKey, entry);
    });

    return {
      sceneHookMissing: false, winErrors, meshCount, totalTriangles, nanVerts, degenerateTris,
      canvasSignageAudited, canvasSignageIssues, unmappedOpaqueMaterials: [...new Set(unmappedOpaqueMaterials)],
      renderInfo: renderer?.info?.render ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } : null,
      assetCraft: [...perAssetStats.values()].sort((a, b) => b.triangles - a.triangles).slice(0, 20),
      signageCrops
    };
  })(${JSON.stringify(style)})`);

  const cropsCreated = [];
  if (sceneAudit.signageCrops?.length) {
    await cdp.setViewport(1920, 1080);
    if (seekSec !== null) {
      await cdp.evaluate(`(() => { const api = window.__INSPECT__ || window.__QA || window.__FILM__; if (api?.seek) api.seek(${Number(seekSec)}); })()`);
    } else {
      await Bun.sleep(150);
    }
    const fullPng = path.join(outDir, '_inspect_1080p.png');
    await Bun.write(fullPng, await cdp.capturePng());
    for (let i = 0; i < Math.min(4, sceneAudit.signageCrops.length); i++) {
      const c = sceneAudit.signageCrops[i];
      const dst = path.join(outDir, `crop-auto-${i}-${c.name}.png`);
      const px = Math.max(0, Math.min(1920 - 512, Math.round(c.cxNorm * 1920 - 256)));
      const py = Math.max(0, Math.min(1080 - 512, Math.round(c.cyNorm * 1080 - 256)));
      Bun.spawnSync([ffmpegPath, '-y', '-v', 'error', '-i', fullPng, '-vf', `crop=512:512:${px}:${py}`, dst]);
      cropsCreated.push(path.relative(projectDir, dst));
    }
    fs.unlinkSync(fullPng);
  }

  const failures = [];
  if (cdp.runtimeErrors.length) failures.push('runtimeErrors');
  if (cdp.failedAssets.length) failures.push('failedAssets');
  if (sceneAudit.winErrors?.length) failures.push('windowErrors');
  if (sceneAudit.nanVerts > 0) failures.push('nanVerts');
  if (sceneAudit.degenerateTris > 0) failures.push('degenerateTris');
  if (sceneAudit.canvasSignageIssues?.length) failures.push('canvasSignageUvCropOrOffset');
  if (fpsStats.medianFps < 30) failures.push(`lowRealTimeFps(${fpsStats.medianFps})`);

  const report = {
    passed: failures.length === 0,
    failures,
    projectDir,
    runtimeErrors: cdp.runtimeErrors,
    failedAssets: cdp.failedAssets,
    fpsStats,
    sceneAudit: { ...sceneAudit, signageCrops: undefined },
    cropsCreated
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exitCode = 1;
} finally {
  if (cdp) await cdp.close();
  server.stop(true);
}
