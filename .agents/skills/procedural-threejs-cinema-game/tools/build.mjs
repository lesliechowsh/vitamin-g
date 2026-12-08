#!/usr/bin/env bun
/**
 * build.mjs — Pure-Bun single-file bundler for Procedural 3D Cinema & Game Craft (v4.3).
 * Modes:
 *   default         Tree-shaken minified single-file dist/index.html (~345ms)
 *   --fast          Caches minified Three.js vendor once + rebuilds app only via inline importmap (~43ms)
 * Usage: bun <skillDir>/tools/build.mjs <projectDir> [--fast] [--minify=false]
 */
import path from 'node:path';
import fs from 'node:fs';

const args = process.argv.slice(2);
const projectDir = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.');
const fastMode = args.includes('--fast');
const noMinify = args.includes('--minify=false');

const srcHtmlPath = path.join(projectDir, 'index.html');
const entryPath = path.join(projectDir, 'src', 'main.js');
const distDir = path.join(projectDir, 'dist');
const distHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(srcHtmlPath) || !fs.existsSync(entryPath)) {
  console.error(JSON.stringify({ ok: false, error: `Missing index.html or src/main.js inside ${projectDir}` }));
  process.exit(1);
}

const t0 = performance.now();
let html = await Bun.file(srcHtmlPath).text();
const scriptTagRe = /<script\b[^>]*type=["']module["'][^>]*src=["'][^"']*main\.js["'][^>]*>\s*<\/script>/i;
if (!scriptTagRe.test(html)) {
  console.error(JSON.stringify({ ok: false, error: 'Could not find <script type="module" src="...main.js"></script> in index.html' }));
  process.exit(1);
}

let jsBundle;
if (fastMode) {
  const pkgThree = path.join(projectDir, 'node_modules', 'three', 'package.json');
  const threeVer = fs.existsSync(pkgThree) ? JSON.parse(fs.readFileSync(pkgThree, 'utf8')).version : 'unknown';
  const cacheDir = path.join(projectDir, 'node_modules', '.cache', 'bun-3d-vendor');
  const cachedMapFile = path.join(cacheDir, `three-${threeVer}.importmap.html`);

  let importMapTag;
  if (fs.existsSync(cachedMapFile)) {
    importMapTag = fs.readFileSync(cachedMapFile, 'utf8');
  } else {
    const threeEntry = path.join(projectDir, 'node_modules', 'three', 'build', 'three.module.js');
    const vb = await Bun.build({ entrypoints: [threeEntry], minify: true, target: 'browser', format: 'esm' });
    if (!vb.success) { console.error(JSON.stringify({ ok: false, logs: vb.logs })); process.exit(1); }
    const vJs = (await vb.outputs[0].text()).replace(/<\/script>/gi, '<\\/script>');
    importMapTag = `<script type="importmap">{"imports":{"three":"data:text/javascript;base64,${Buffer.from(vJs, 'utf8').toString('base64')}"}}</script>`;
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cachedMapFile, importMapTag);
  }

  const built = await Bun.build({
    entrypoints: [entryPath],
    minify: !noMinify,
    external: ['three', 'three/*'],
    target: 'browser',
    format: 'esm',
    loader: { '.glb': 'dataurl' }
  });
  if (!built.success || !built.outputs.length) { console.error(JSON.stringify({ ok: false, logs: built.logs })); process.exit(1); }
  jsBundle = (await built.outputs[0].text()).replace(/<\/script>/gi, '<\\/script>');
  html = html.replace(/<head>/i, () => `<head>\n${importMapTag}`);
} else {
  const built = await Bun.build({
    entrypoints: [entryPath],
    minify: !noMinify,
    target: 'browser',
    format: 'esm',
    loader: { '.glb': 'dataurl' }
  });
  if (!built.success || !built.outputs.length) { console.error(JSON.stringify({ ok: false, logs: built.logs })); process.exit(1); }
  jsBundle = (await built.outputs[0].text()).replace(/<\/script>/gi, '<\\/script>');
}

html = html.replace(scriptTagRe, () => `<script type="module">\n${jsBundle}\n</script>`);
fs.mkdirSync(distDir, { recursive: true });
await Bun.write(distHtmlPath, html);
const bytes = fs.statSync(distHtmlPath).size;
console.log(JSON.stringify({
  ok: true,
  mode: fastMode ? 'fast-cached-vendor' : 'release',
  out: path.relative(projectDir, distHtmlPath),
  bytes,
  kb: +(bytes / 1024).toFixed(2),
  ms: +(performance.now() - t0).toFixed(1)
}));
