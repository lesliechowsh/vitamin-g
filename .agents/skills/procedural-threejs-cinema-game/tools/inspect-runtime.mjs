#!/usr/bin/env bun
/**
 * inspect-runtime.mjs — Pure-Bun scene-agnostic live WebGL2/WebGPU topology, Canvas2D signage UV coverage,
 * per-asset craft floor, real-time FPS, 5-ray target LOS, frame luma stats, and 1:1 crop verifier (v4.5, zero Playwright).
 * Usage:
 *   bun <skillDir>/tools/inspect-runtime.mjs <projectDir> [--out <dir>] [--fps-sec 6] [--seek 18.5] [--style photoreal-filmic]
 */
import fs from 'node:fs';
import path from 'node:path';
import { launchCdpPage, resolveFfmpegExecutable } from './cdp.mjs';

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

let ffmpegPath;
try {
  ffmpegPath = resolveFfmpegExecutable(projectDir);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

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
        const hasTslNode = Boolean(m.colorNode || m.normalNode || m.roughnessNode);
        if (tex || m.normalMap || m.roughnessMap || m.vertexColors || m.onBeforeCompile || hasTslNode) entry.textured = true;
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
        const isOpaquePbr = (m.isMeshStandardMaterial || m.isMeshStandardNodeMaterial) && !m.transparent && !m.alphaTest && !/sky|mist|snow|water|glass|emissive|particle/i.test(obj.name || '');
        if (finishStyle === 'photoreal-filmic' && isOpaquePbr) {
          if (!m.normalMap && !m.roughnessMap && !m.map && !m.vertexColors && !m.onBeforeCompile && !hasTslNode && !m.emissiveIntensity) {
            unmappedOpaqueMaterials.push(obj.name || assetKey);
          }
        }
      }
      perAssetStats.set(assetKey, entry);
    });

    const runLosAudit = () => {
      if (!camera) return { source: 'none', audited: 0, inViewCount: 0, visibleCount: 0, results: [], severelyOccluded: [] };
      const usingExplicitTargets = Array.isArray(api.targets) && api.targets.length > 0;
      const source = usingExplicitTargets ? 'targets' : (typeof api.getNamedTargets === 'function' ? 'namedTargets' : 'targets');
      const rawTargets = usingExplicitTargets
        ? api.targets
        : (typeof api.getNamedTargets === 'function' ? api.getNamedTargets() : api.targets);
      if (!rawTargets) return { source: 'none', audited: 0, inViewCount: 0, visibleCount: 0, results: [], severelyOccluded: [] };

      const toVec3 = (v) => Array.isArray(v) ? [v[0], v[1], v[2]] : (v && typeof v.x === 'number' ? [v.x, v.y, v.z] : null);
      const boxFromObject3D = (root) => {
        let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        root.traverse?.((child) => {
          const p = child.geometry?.attributes?.position;
          if (!child.isMesh || !child.visible || !p) return;
          const mw = child.matrixWorld.elements;
          const step = Math.max(1, Math.floor(p.count / 120));
          for (let i = 0; i < p.count; i += step) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const wx = mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
            const wy = mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
            const wz = mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
            if (wx < minX) minX = wx; if (wy < minY) minY = wy; if (wz < minZ) minZ = wz;
            if (wx > maxX) maxX = wx; if (wy > maxY) maxY = wy; if (wz > maxZ) maxZ = wz;
          }
        });
        return Number.isFinite(minX) ? { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] } : null;
      };

      const targetList = [];
      const pushTarget = (name, val) => {
        if (!val) return;
        let min = toVec3(val.min), max = toVec3(val.max);
        if (!min || !max) {
          const computed = val.traverse ? boxFromObject3D(val) : null;
          if (!computed) return;
          min = computed.min; max = computed.max;
        }
        const center = toVec3(val.center) || [(min[0]+max[0])*0.5, (min[1]+max[1])*0.5, (min[2]+max[2])*0.5];
        targetList.push({ name: val.name || name || ('target_' + targetList.length), min, max, center });
      };
      if (Array.isArray(rawTargets)) rawTargets.forEach((v, i) => pushTarget('target_' + i, v));
      else if (typeof rawTargets === 'object') Object.entries(rawTargets).forEach(([k, v]) => pushTarget(k, v));
      if (!targetList.length) return { source, audited: 0, inViewCount: 0, visibleCount: 0, results: [], severelyOccluded: [] };

      const pointInBox = (p, b, pad = 0.05) =>
        p[0] >= b.min[0] - pad && p[0] <= b.max[0] + pad &&
        p[1] >= b.min[1] - pad && p[1] <= b.max[1] + pad &&
        p[2] >= b.min[2] - pad && p[2] <= b.max[2] + pad;

      const invert4 = (m) => {
        const a00=m[0],a01=m[1],a02=m[2],a03=m[3], a10=m[4],a11=m[5],a12=m[6],a13=m[7];
        const a20=m[8],a21=m[9],a22=m[10],a23=m[11], a30=m[12],a31=m[13],a32=m[14],a33=m[15];
        const b00=a00*a11-a01*a10, b01=a00*a12-a02*a10, b02=a00*a13-a03*a10, b03=a01*a12-a02*a11;
        const b04=a01*a13-a03*a11, b05=a02*a13-a03*a12, b06=a20*a31-a21*a30, b07=a20*a32-a22*a30;
        const b08=a20*a33-a23*a30, b09=a21*a32-a22*a31, b10=a21*a33-a23*a31, b11=a22*a33-a23*a32;
        const det = b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06;
        if (Math.abs(det) < 1e-12) return null;
        const id = 1 / det;
        return [
          (a11*b11-a12*b10+a13*b09)*id, (a02*b10-a01*b11-a03*b09)*id, (a31*b05-a32*b04+a33*b03)*id, (a22*b04-a21*b05-a23*b03)*id,
          (a12*b08-a10*b11-a13*b07)*id, (a00*b11-a02*b08+a03*b07)*id, (a32*b02-a30*b05-a33*b01)*id, (a20*b05-a22*b02+a23*b01)*id,
          (a10*b10-a11*b08+a13*b06)*id, (a01*b08-a00*b10-a03*b06)*id, (a30*b04-a31*b02+a33*b00)*id, (a21*b02-a20*b04-a23*b00)*id,
          (a11*b07-a10*b09-a12*b06)*id, (a00*b09-a01*b07+a02*b06)*id, (a31*b01-a30*b03-a32*b00)*id, (a20*b03-a21*b01+a22*b00)*id
        ];
      };

      const rayAabbRange = (ox, oy, oz, dx, dy, dz, b) => {
        let tmin = -Infinity, tmax = Infinity;
        const mins = b.min, maxs = b.max, orig = [ox, oy, oz], dir = [dx, dy, dz];
        for (let k = 0; k < 3; k++) {
          if (Math.abs(dir[k]) < 1e-8) {
            if (orig[k] < mins[k] || orig[k] > maxs[k]) return null;
          } else {
            const inv = 1 / dir[k];
            let t1 = (mins[k] - orig[k]) * inv, t2 = (maxs[k] - orig[k]) * inv;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            if (t1 > tmin) tmin = t1;
            if (t2 < tmax) tmax = t2;
            if (tmin > tmax) return null;
          }
        }
        return [tmin, tmax];
      };

      const occluders = [];
      scene.traverse((obj) => {
        if (!obj.isMesh || !obj.visible || obj.isInstancedMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (mats.some((m) => !m || m.transparent || m.alphaTest > 0 || (m.opacity !== undefined && m.opacity < 0.95))) return;
        if (/sky|cloud|mist|fog|snow|water|glass|particle/i.test(obj.name || '')) return;
        const pos = obj.geometry?.attributes?.position;
        if (!pos) return;
        const idx = obj.geometry.index;
        const tris = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
        if (tris === 0 || tris > 80000) return;
        const mw = obj.matrixWorld.elements;
        let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        if (obj.geometry.boundingBox) {
          const gb = obj.geometry.boundingBox;
          const xs = [gb.min.x, gb.max.x], ys = [gb.min.y, gb.max.y], zs = [gb.min.z, gb.max.z];
          for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) for (let iz = 0; iz < 2; iz++) {
            const wx = mw[0]*xs[ix] + mw[4]*ys[iy] + mw[8]*zs[iz] + mw[12];
            const wy = mw[1]*xs[ix] + mw[5]*ys[iy] + mw[9]*zs[iz] + mw[13];
            const wz = mw[2]*xs[ix] + mw[6]*ys[iy] + mw[10]*zs[iz] + mw[14];
            if (wx < minX) minX = wx; if (wy < minY) minY = wy; if (wz < minZ) minZ = wz;
            if (wx > maxX) maxX = wx; if (wy > maxY) maxY = wy; if (wz > maxZ) maxZ = wz;
          }
        } else {
          const step = Math.max(1, Math.floor(pos.count / 120));
          for (let i = 0; i < pos.count; i += step) {
            const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
            const wx = mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
            const wy = mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
            const wz = mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
            if (wx < minX) minX = wx; if (wy < minY) minY = wy; if (wz < minZ) minZ = wz;
            if (wx > maxX) maxX = wx; if (wy > maxY) maxY = wy; if (wz > maxZ) maxZ = wz;
          }
        }
        occluders.push({ obj, min: [minX, minY, minZ], max: [maxX, maxY, maxZ], inv: null, failedInv: false });
      });

      const cw = camera.matrixWorld.elements;
      const camPos = [cw[12], cw[13], cw[14]];
      const vm = camera.matrixWorldInverse.elements, pm = camera.projectionMatrix.elements;
      const projectPt = (pt) => {
        const vx = vm[0]*pt[0]+vm[4]*pt[1]+vm[8]*pt[2]+vm[12], vy = vm[1]*pt[0]+vm[5]*pt[1]+vm[9]*pt[2]+vm[13];
        const vz = vm[2]*pt[0]+vm[6]*pt[1]+vm[10]*pt[2]+vm[14], vw = vm[3]*pt[0]+vm[7]*pt[1]+vm[11]*pt[2]+vm[15];
        const px = pm[0]*vx+pm[4]*vy+pm[8]*vz+pm[12]*vw, py = pm[1]*vx+pm[5]*vy+pm[9]*vz+pm[13]*vw;
        const pz = pm[2]*vx+pm[6]*vy+pm[10]*vz+pm[14]*vw, pw = pm[3]*vx+pm[7]*vy+pm[11]*vz+pm[15]*vw;
        if (pw <= 0.001) return null;
        const ndcx = px / pw, ndcy = py / pw, ndcz = pz / pw;
        return { inView: ndcz >= -1 && ndcz <= 1 && Math.abs(ndcx) <= 0.95 && Math.abs(ndcy) <= 0.95 };
      };

      const rayBlockedBeforeTarget = (dx, dy, dz, maxT, targetBox) => {
        for (const occ of occluders) {
          const rng = rayAabbRange(camPos[0], camPos[1], camPos[2], dx, dy, dz, occ);
          if (!rng || rng[1] < 0.05 || rng[0] > maxT - 0.05) continue;
          if (!occ.inv && !occ.failedInv) {
            occ.inv = invert4(occ.obj.matrixWorld.elements);
            if (!occ.inv) occ.failedInv = true;
          }
          if (!occ.inv) continue;
          const m = occ.inv;
          const ox = m[0]*camPos[0]+m[4]*camPos[1]+m[8]*camPos[2]+m[12];
          const oy = m[1]*camPos[0]+m[5]*camPos[1]+m[9]*camPos[2]+m[13];
          const oz = m[2]*camPos[0]+m[6]*camPos[1]+m[10]*camPos[2]+m[14];
          const ldx = m[0]*dx+m[4]*dy+m[8]*dz, ldy = m[1]*dx+m[5]*dy+m[9]*dz, ldz = m[2]*dx+m[6]*dy+m[10]*dz;
          const pos = occ.obj.geometry.attributes.position;
          const idx = occ.obj.geometry.index;
          const tris = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
          for (let t = 0; t < tris; t++) {
            const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
            const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
            const e1x = pos.getX(i1)-ax, e1y = pos.getY(i1)-ay, e1z = pos.getZ(i1)-az;
            const e2x = pos.getX(i2)-ax, e2y = pos.getY(i2)-ay, e2z = pos.getZ(i2)-az;
            const px = ldy*e2z - ldz*e2y, py = ldz*e2x - ldx*e2z, pz = ldx*e2y - ldy*e2x;
            const det = e1x*px + e1y*py + e1z*pz;
            if (Math.abs(det) < 1e-10) continue;
            const invDet = 1 / det;
            const sx = ox - ax, sy = oy - ay, sz = oz - az;
            const u = (sx*px + sy*py + sz*pz) * invDet;
            if (u < 0 || u > 1) continue;
            const qx = sy*e1z - sz*e1y, qy = sz*e1x - sx*e1z, qz = sx*e1y - sy*e1x;
            const v = (ldx*qx + ldy*qy + ldz*qz) * invDet;
            if (v < 0 || u + v > 1) continue;
            const hitT = (e2x*qx + e2y*qy + e2z*qz) * invDet;
            if (hitT > 0.05 && hitT < maxT - 0.05) {
              const hitW = [camPos[0] + hitT*dx, camPos[1] + hitT*dy, camPos[2] + hitT*dz];
              if (!pointInBox(hitW, targetBox, 0.05)) return true;
            }
          }
        }
        return false;
      };

      const results = [], severelyOccluded = [];
      let inViewCount = 0, visibleCount = 0;
      for (const tgt of targetList) {
        if (pointInBox(camPos, tgt, 0.05)) continue;
        const proj = projectPt(tgt.center);
        const inView = Boolean(proj?.inView);
        if (!inView) {
          results.push({ name: tgt.name, inView: false, raysClear: null, raysTotal: 5 });
          continue;
        }
        inViewCount++;
        const hx = (tgt.max[0] - tgt.min[0]) * 0.35, hy = (tgt.max[1] - tgt.min[1]) * 0.35, hz = (tgt.max[2] - tgt.min[2]) * 0.35;
        const samples = [
          tgt.center,
          [tgt.center[0] - hx, tgt.center[1] + hy, tgt.center[2] - hz],
          [tgt.center[0] + hx, tgt.center[1] + hy, tgt.center[2] + hz],
          [tgt.center[0] - hx, tgt.center[1] - hy, tgt.center[2] + hz],
          [tgt.center[0] + hx, tgt.center[1] - hy, tgt.center[2] - hz]
        ];
        let clearCount = 0;
        for (const s of samples) {
          const vx = s[0] - camPos[0], vy = s[1] - camPos[1], vz = s[2] - camPos[2];
          const dist = Math.hypot(vx, vy, vz);
          if (dist < 0.1) { clearCount++; continue; }
          if (!rayBlockedBeforeTarget(vx / dist, vy / dist, vz / dist, dist, tgt)) clearCount++;
        }
        results.push({ name: tgt.name, inView: true, raysClear: clearCount, raysTotal: 5 });
        if (clearCount >= 2) visibleCount++;
        else severelyOccluded.push(tgt.name);
      }
      return { source, audited: results.length, inViewCount, visibleCount, results, severelyOccluded };
    };
    const losAudit = runLosAudit();

    return {
      sceneHookMissing: false, winErrors, meshCount, totalTriangles, nanVerts, degenerateTris,
      canvasSignageAudited, canvasSignageIssues, unmappedOpaqueMaterials: [...new Set(unmappedOpaqueMaterials)],
      renderInfo: renderer?.info?.render ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } : null,
      assetCraft: [...perAssetStats.values()].sort((a, b) => b.triangles - a.triangles).slice(0, 20),
      losAudit,
      signageCrops
    };
  })(${JSON.stringify(style)})`);

  if (seekSec === null) {
    await cdp.setViewport(1920, 1080);
    await Bun.sleep(150);
  }
  const fullPng = path.join(outDir, '_inspect_1080p.png');
  await Bun.write(fullPng, await cdp.capturePng());

  const cropsCreated = [];
  if (sceneAudit.signageCrops?.length) {
    for (let i = 0; i < Math.min(4, sceneAudit.signageCrops.length); i++) {
      const c = sceneAudit.signageCrops[i];
      const dst = path.join(outDir, `crop-auto-${i}-${c.name}.png`);
      const px = Math.max(0, Math.min(1920 - 512, Math.round(c.cxNorm * 1920 - 256)));
      const py = Math.max(0, Math.min(1080 - 512, Math.round(c.cyNorm * 1080 - 256)));
      Bun.spawnSync([ffmpegPath, '-y', '-v', 'error', '-i', fullPng, '-vf', `crop=512:512:${px}:${py}`, dst]);
      cropsCreated.push(path.relative(projectDir, dst));
    }
  }

  let frameStats = null;
  const rawProc = Bun.spawnSync([ffmpegPath, '-v', 'error', '-i', fullPng, '-vf', 'scale=320:180:flags=area,format=gray', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  fs.unlinkSync(fullPng);
  if (rawProc.exitCode === 0 && rawProc.stdout.length > 0) {
    const px = rawProc.stdout;
    const n = px.length;
    let sum = 0, sumSq = 0, nearBlack = 0, clipped = 0;
    for (let i = 0; i < n; i++) {
      const v = px[i];
      sum += v;
      sumSq += v * v;
      if (v < 12) nearBlack++;
      if (v > 248) clipped++;
    }
    const mean = sum / n;
    const stdDev = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    frameStats = {
      meanLuma: +mean.toFixed(2),
      lumaStdDev: +stdDev.toFixed(2),
      pctNearBlack: +((nearBlack * 100) / n).toFixed(2),
      pctClipped: +((clipped * 100) / n).toFixed(2)
    };
  }

  const failures = [];
  if (cdp.runtimeErrors.length) failures.push('runtimeErrors');
  if (cdp.failedAssets.length) failures.push('failedAssets');
  if (sceneAudit.winErrors?.length) failures.push('windowErrors');
  if (sceneAudit.nanVerts > 0) failures.push('nanVerts');
  if (sceneAudit.degenerateTris > 0) failures.push('degenerateTris');
  if (sceneAudit.canvasSignageIssues?.length) failures.push('canvasSignageUvCropOrOffset');
  if (fpsStats.medianFps < 30) failures.push(`lowRealTimeFps(${fpsStats.medianFps})`);
  if (sceneAudit.losAudit?.source === 'targets' && sceneAudit.losAudit.severelyOccluded?.length) {
    failures.push(`severelyOccludedTargets(${sceneAudit.losAudit.severelyOccluded.join(',')})`);
  } else if (sceneAudit.losAudit?.source === 'namedTargets' && sceneAudit.losAudit.inViewCount > 0 && sceneAudit.losAudit.visibleCount === 0) {
    failures.push(`allInViewTargetsOccluded(${sceneAudit.losAudit.severelyOccluded.join(',')})`);
  }
  if (frameStats) {
    if (frameStats.lumaStdDev < 6) failures.push(`collapsedFrameContrast(${frameStats.lumaStdDev})`);
    if (frameStats.pctNearBlack > 95) failures.push(`blankBlackFrame(${frameStats.pctNearBlack}%)`);
  }

  const report = {
    passed: failures.length === 0,
    failures,
    projectDir,
    runtimeErrors: cdp.runtimeErrors,
    failedAssets: cdp.failedAssets,
    fpsStats,
    frameStats,
    sceneAudit: { ...sceneAudit, signageCrops: undefined },
    cropsCreated
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exitCode = 1;
} finally {
  if (cdp) await cdp.close();
  server.stop(true);
}
