#!/usr/bin/env bun
/**
 * inspect-static.mjs — Zero-dependency pure-Bun static code, shader, UV, and hygiene linter
 * for Procedural 3D Cinema & Game Craft (v4.2).
 * Usage:
 *   bun <skillDir>/tools/inspect-static.mjs <projectDir> [--style photoreal-filmic|painterly-kuwahara|stylized-cel|architectural-minimal]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const projectDir = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.');
const styleIdx = args.indexOf('--style');
const style = styleIdx >= 0 && args[styleIdx + 1] ? args[styleIdx + 1] : 'photoreal-filmic';

const errors = [];
const warnings = [];

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name === '.git' || ent.name === 'review' || ent.name === 'render') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(p);
  }
  return out;
}

const srcFiles = walk(path.join(projectDir, 'src'), ['.js', '.mjs', '.ts']);
const scriptFiles = walk(path.join(projectDir, 'scripts'), ['.js', '.mjs']);
const htmlFiles = [path.join(projectDir, 'index.html')].filter((p) => fs.existsSync(p));
const allCodeFiles = [...srcFiles, ...scriptFiles];

function lineOf(text, idx) {
  return text.slice(0, idx).split('\n').length;
}

function addDiag(severity, code, file, line, message) {
  const rel = path.relative(projectDir, file);
  const item = { severity, code, file: rel, line, message };
  if (severity === 'ERROR') errors.push(item);
  else warnings.push(item);
}

// 1. HTML hygiene
for (const f of htmlFiles) {
  const raw = fs.readFileSync(f, 'utf8');
  if (!/<link[^>]+rel=["']icon["']/i.test(raw)) {
    addDiag('WARN', 'HTML_NO_FAVICON', f, 1, 'Missing `<link rel="icon" href="data:," />` (prevents spurious /favicon.ico 404).');
  }
  if (/film-title[\s\S]{0,240}transition\s*:[^;]*opacity/i.test(raw)) {
    addDiag('ERROR', 'TITLE_CSS_TRANSITION', f, 1, 'CSS opacity transition on `#film-title` breaks deterministic seeked frame capture.');
  }
}

// 2. Source checks
const isPhotoreal = style === 'photoreal-filmic';

for (const f of srcFiles) {
  const raw = fs.readFileSync(f, 'utf8');
  const lines = raw.split('\n');
  const base = path.basename(f);

  // Strip comments preserving newlines so JSDoc phrases like "Zero Math.random()" never false-trigger
  const codeNoComments = raw
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '');
  const codeLines = codeNoComments.split('\n');
  for (let i = 0; i < codeLines.length; i++) {
    if (/\bMath\.random\s*\(/.test(codeLines[i])) {
      addDiag('ERROR', 'NONDETERMINISTIC_RANDOM', f, i + 1, 'Bare `Math.random()` in src/ breaks deterministic f(t) film seeking; use seeded Mulberry32.');
    }
  }

  // Canvas2D Signage UV & Baseline Trap
  if (/CanvasTexture|fillText\s*\(/.test(raw)) {
    if (/fillText\s*\(/.test(raw) && !/textBaseline\s*=\s*['"](?:middle|top|hanging)['"]/.test(raw)) {
      addDiag('WARN', 'SIGN_BASELINE_DEFAULT', f, 1, 'Canvas2D `fillText` relies on default alphabetic baseline; set `ctx.textBaseline = "middle"` for exact vertical centering.');
    }
    if (/fillText\s*\(/.test(raw) && !/ClampToEdgeWrapping/.test(raw)) {
      addDiag('WARN', 'SIGN_WRAP_MODE', f, 1, 'Canvas2D signage texture should set `ClampToEdgeWrapping` to avoid edge bleed.');
    }
  }

  // Detect roundedBox paired in same scope/block with Canvas2D plaque texture (heuristic: plaqueMap/signMap assigned near roundedBox)
  for (const m of raw.matchAll(/roundedBox\s*\([^)]+\)[\s\S]{0,260}(?:plaqueMap|signMap|decalMap|boardMap|labelTex|CanvasTexture)/gi)) {
    if (!/PlaneGeometry/.test(m[0])) {
      addDiag('ERROR', 'SIGN_ON_ROUNDED_BOX_UV', f, lineOf(raw, m.index), 'Canvas2D signage mapped onto meter-scale `roundedBox` UVs (causes cropping/offset); mount onto a `[0,1]` UV `PlaneGeometry` in front of a backing frame.');
    }
  }

  // Photoreal silhouette & segment coarseness checks
  if (isPhotoreal) {
    if (/foliage|tree|flora|botan|pine|oak|cypress|olive/i.test(base)) {
      for (const m of raw.matchAll(/new\s+THREE\.(?:SphereGeometry|IcosahedronGeometry|DodecahedronGeometry|ConeGeometry)\s*\(/g)) {
        addDiag('ERROR', 'BLOB_CANOPY_PRIMITIVE', f, lineOf(raw, m.index), 'Sphere/Icosahedron/Cone primitive used inside foliage/tree module; use branching skeleton + alpha-cutout InstancedMesh leaf cards.');
      }
    }
    for (const m of raw.matchAll(/new\s+THREE\.(LatheGeometry|CylinderGeometry)\s*\(([^;\n]{0,180})\)/g)) {
      const kind = m[1];
      const argv = m[2].split(',').map((s) => s.trim());
      const segArg = kind === 'LatheGeometry' ? argv[1] : argv[3];
      if (segArg && /^\d+$/.test(segArg) && Number(segArg) < 32 && !/cone|trunk|twig|wire|cable|spoke|bolt|rivet|needle|string|lever|handle|arm/i.test(raw.slice(Math.max(0, m.index - 80), m.index + 80))) {
        addDiag('WARN', 'LOW_CURVE_SEGMENTS', f, lineOf(raw, m.index), `${kind} uses ${segArg} radial segments (< 32) under photoreal-filmic.`);
      }
    }
    for (const m of raw.matchAll(/flatShading\s*:\s*true/g)) {
      const ctx = raw.slice(Math.max(0, m.index - 120), m.index + 120);
      if (!/crystal|gem|quartz|ice|facet|slate/i.test(ctx)) {
        addDiag('WARN', 'FLAT_SHADING_ORGANIC', f, lineOf(raw, m.index), '`flatShading: true` under photoreal-filmic can make curved/organic silhouettes look blocky.');
      }
    }
    for (const m of raw.matchAll(/(?:sdfToMesh|SD\.mesh)\s*\([\s\S]{0,160}/g)) {
      const ctx = raw.slice(Math.max(0, m.index - 140), m.index + 200);
      if (/statue|goddess|human|bust|torso|face|portrait|figure/i.test(ctx)) {
        addDiag('ERROR', 'SDF_FIGURATIVE_BAN', f, lineOf(raw, m.index), 'Pure-JS voxel SDF used for figurative statue/bust/humanoid; route figurative sculptures to Mode B high-poly `.glb`.');
      }
    }
  }

  // Shader & Pipeline checks
  for (const m of raw.matchAll(/\.onBeforeCompile\s*=/g)) {
    const windowSlice = raw.slice(Math.max(0, m.index - 200), m.index + 1600);
    if (!/customProgramCacheKey/.test(windowSlice)) {
      addDiag('ERROR', 'MISSING_PROGRAM_CACHE_KEY', f, lineOf(raw, m.index), '`onBeforeCompile` block missing `customProgramCacheKey` (causes shader cache collisions across materials).');
    }
  }
  for (const m of raw.matchAll(/HalfFloatType[\s\S]{0,220}generateMipmaps\s*:\s*true/g)) {
    addDiag('ERROR', 'HALFFLOAT_MIPMAP_UNSAFE', f, lineOf(raw, m.index), '`HalfFloatType` render target enables `generateMipmaps: true` (unsafe on WebGL2 drivers; use `LinearFilter` + manual bloom pyramid).');
  }
  if (/WebGLRenderTarget/.test(raw) && /post|postfx|composer/i.test(base) && !/NoToneMapping/.test(raw)) {
    const mainRaw = fs.existsSync(path.join(projectDir, 'src/main.js')) ? fs.readFileSync(path.join(projectDir, 'src/main.js'), 'utf8') : '';
    if (!/NoToneMapping/.test(mainRaw)) {
      addDiag('WARN', 'DOUBLE_TONEMAPPING_RISK', f, 1, 'Custom HDR post-FX pipeline should verify `renderer.toneMapping = THREE.NoToneMapping`.');
    }
  }
  if (/makeLeafAtlas|leafAtlas|pineAtlas/i.test(raw) && /alphaTest/.test(raw)) {
    const anyNoMip = srcFiles.some((sf) => /generateMipmaps\s*=\s*false|dilate|rgbBleed/i.test(fs.readFileSync(sf, 'utf8')));
    if (!anyNoMip) {
      addDiag('WARN', 'LEAF_MIPMAP_DARK_FRINGE', f, 1, 'Alpha-cutout foliage atlas without `generateMipmaps = false` (or RGB edge dilation) can produce dark fringes against bright skies.');
    }
  }
  const dtMatch = /new\s+THREE\.DataTexture\s*\(/.exec(raw);
  if (dtMatch && /(?:SRGBColorSpace|srgb\s*[:=]\s*true)/i.test(raw) && !/flipY\s*=/.test(raw)) {
    addDiag('WARN', 'DATATEXTURE_SRGB_FLIPY', f, lineOf(raw, dtMatch.index), 'sRGB `DataTexture` defaults to `flipY = false` (opposite `CanvasTexture`); set `flipY` explicitly or verify UV V orientation.');
  }
}

// 3. Scripts portability checks
for (const f of allCodeFiles) {
  const raw = fs.readFileSync(f, 'utf8');
  for (const m of raw.matchAll(/--use-angle=metal/g)) {
    const ctx = raw.slice(Math.max(0, m.index - 220), m.index + 100);
    if (!/darwin/.test(ctx)) {
      addDiag('ERROR', 'NON_PORTABLE_METAL_FLAG', f, lineOf(raw, m.index), 'Hardcoded `--use-angle=metal` without `process.platform === "darwin"` check breaks Linux/Windows.');
    }
  }
}

const report = {
  passed: errors.length === 0,
  projectDir,
  style,
  scannedFiles: allCodeFiles.length + htmlFiles.length,
  errorCount: errors.length,
  warningCount: warnings.length,
  errors,
  warnings
};
console.log(JSON.stringify(report, null, 2));
if (!report.passed) process.exit(1);
