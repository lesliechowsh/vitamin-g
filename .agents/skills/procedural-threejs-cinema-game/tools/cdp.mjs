#!/usr/bin/env bun
/**
 * cdp.mjs — Minimal, zero-dependency pure-Bun Chromium DevTools Protocol driver.
 * Replaces playwright-core with native Bun.spawn + WebSocket + OS-portable ANGLE WebGL flags.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

export function findChromeExecutable() {
  const envBin = process.env.CHROME_BIN || process.env.CHROMIUM_BIN;
  if (envBin && fs.existsSync(envBin)) return envBin;
  const candidates = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
    : process.platform === 'win32'
      ? ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  const fromPath = Bun.which('google-chrome') || Bun.which('chromium') || Bun.which('chromium-browser');
  if (fromPath) return fromPath;
  throw new Error('Missing Chrome/Chromium binary. Install Google Chrome or Chromium, or set CHROME_BIN=/path/to/chrome.');
}

export function resolveFfmpegExecutable(projectDir) {
  try {
    const req = createRequire(path.join(projectDir, 'package.json'));
    const staticBin = req('ffmpeg-static');
    if (staticBin && fs.existsSync(staticBin)) return staticBin;
  } catch {}
  const sysFfmpeg = Bun.which('ffmpeg');
  if (sysFfmpeg) return sysFfmpeg;
  throw new Error(`Missing ffmpeg binary. Install ffmpeg-static in ${projectDir} (bun add -d ffmpeg-static and add "trustedDependencies": ["ffmpeg-static"] to package.json, then run bun install), or install system ffmpeg on PATH.`);
}

export function getWebGLFlags() {
  if (process.platform === 'darwin') return ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'];
  if (process.platform === 'win32') return ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'];
  return ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'];
}

export async function launchCdpPage({ width = 1280, height = 720, disableVsync = false, enableNetwork = true } = {}) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bun-cdp-'));
  const chrome = findChromeExecutable();
  const proc = Bun.spawn([
    chrome,
    '--headless',
    '--remote-debugging-port=0',
    `--window-size=${width},${height}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-dev-shm-usage',
    '--no-sandbox',
    '--mute-audio',
    `--user-data-dir=${userDataDir}`,
    ...getWebGLFlags(),
    ...(disableVsync ? ['--disable-gpu-vsync'] : []),
    'about:blank'
  ], { stdout: 'ignore', stderr: 'pipe' });

  let wsBrowserUrl = '';
  const reader = proc.stderr.getReader();
  const dec = new TextDecoder();
  let stderrBuf = '';
  const deadline = Date.now() + 15000;
  while (!wsBrowserUrl && Date.now() < deadline) {
    const res = await Promise.race([
      reader.read(),
      Bun.sleep(Math.max(100, deadline - Date.now())).then(() => ({ timeout: true }))
    ]);
    if (res.timeout || res.done) break;
    stderrBuf += dec.decode(res.value, { stream: true });
    const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) wsBrowserUrl = m[1];
  }
  reader.releaseLock();
  if (!wsBrowserUrl) {
    proc.kill();
    throw new Error(`Chrome failed to expose DevTools WS: ${stderrBuf.slice(0, 400)}`);
  }

  const baseHttp = wsBrowserUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '');
  const targets = await (await fetch(`${baseHttp}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const runtimeErrors = [];
  const failedAssets = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    if (msg.id) {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        msg.error ? p.reject(new Error(`${p.method}: ${msg.error.message}`)) : p.resolve(msg.result);
      }
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params?.exceptionDetails;
      runtimeErrors.push(`pageerror: ${d?.exception?.description || d?.text || 'uncaught'}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      const txt = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      runtimeErrors.push(`console.error: ${txt}`);
    } else if (msg.method === 'Network.loadingFailed') {
      failedAssets.push(`failed: ${msg.params?.errorText || 'err'}`);
    } else if (msg.method === 'Network.responseReceived' && (msg.params?.response?.status || 0) >= 400) {
      failedAssets.push(`http_${msg.params.response.status}: ${msg.params.response.url}`);
    }
  });

  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await call('Page.enable');
  await call('Runtime.enable');
  if (enableNetwork) await call('Network.enable');
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  async function goto(url) {
    await call('Page.navigate', { url });
    for (let i = 0; i < 150; i++) {
      const state = await evaluate('document.readyState');
      if (state === 'complete') return;
      await Bun.sleep(100);
    }
  }

  async function evaluate(expression, awaitPromise = false) {
    const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate error');
    }
    return res?.result?.value;
  }

  async function waitForFunction(expr, timeoutMs = 20000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      try {
        if (await evaluate(`Boolean(${expr})`)) return true;
      } catch {}
      await Bun.sleep(100);
    }
    throw new Error(`waitForFunction timeout: ${expr}`);
  }

  async function setViewport(w, h) {
    await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  }

  async function captureJpeg(quality = 96) {
    const { data } = await call('Page.captureScreenshot', { format: 'jpeg', quality });
    return Buffer.from(data, 'base64');
  }

  async function capturePng({ optimizeForSpeed = true, fromSurface = true, clip } = {}) {
    const params = { format: 'png', optimizeForSpeed, fromSurface };
    if (clip) params.clip = clip;
    const { data } = await call('Page.captureScreenshot', params);
    return Buffer.from(data, 'base64');
  }

  async function close() {
    try { ws.close(); } catch {}
    try { proc.kill(); await proc.exited; } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  return { call, goto, evaluate, waitForFunction, setViewport, captureJpeg, capturePng, close, runtimeErrors, failedAssets };
}
