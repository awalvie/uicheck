// Shared by audit.mjs and shots.mjs: read uicheck.json, start the server, walk the app.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

export const VIEWPORTS = [
  { name: 'phone', width: 393, height: 852, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];
export const SCHEMES = ['light', 'dark'];

// A big app may build before it serves: wait up to 10 minutes. `log` is the server's output file, named in the error.
export async function waitFor(url, ms = 600000, log = '') {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server did not answer at ${url} in ${Math.round(ms / 60000)} minutes${log ? `; its output is in ${log}` : ''}`);
}

export function load(tool) {
  const cfgPath = path.resolve(process.argv[2] ?? 'uicheck.json');
  const dir = path.dirname(cfgPath);
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const chrome = process.env.CHROMIUM_PATH || cfg.audit?.chromium;
  if (!chrome) { console.error(`${tool}: set CHROMIUM_PATH`); process.exit(2); }
  if (!cfg.baseUrl) { console.error(`${tool}: uicheck.json needs baseUrl`); process.exit(2); }
  return { cfg, dir, chrome, base: cfg.baseUrl, viewports: cfg.audit?.viewports ?? VIEWPORTS, schemes: cfg.audit?.schemes ?? SCHEMES };
}

export function startServer(cfg, dir) {
  if (!cfg.server) return Object.assign(() => {}, { log: '' });
  const log = path.join(os.tmpdir(), `uicheck-server-${process.pid}.log`);
  const fd = fs.openSync(log, 'w');
  const server = spawn(cfg.server, { shell: true, cwd: dir, stdio: ['ignore', fd, fd], detached: true, env: process.env });
  const stop = Object.assign(() => { try { process.kill(-server.pid); } catch {} }, { log });
  process.on('exit', stop);
  return stop;
}

export function launch({ cfg, chrome }) {
  return puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', ...(cfg.audit?.chromeArgs ?? [])] });
}

// The walk module (uicheck.json "walk") exports:
//   modes: [{ name, host?, initScript?, ... }]  how the page is opened (default: one mode)
//   default async function walk({ page, base, mode, vp, scheme, state })  drives the page and calls state(name) at each screen
// Without a walk module, each entry in "urls" is one state.
export async function loadWalk({ cfg, dir }) {
  if (cfg.walk) {
    const mod = await import(pathToFileURL(path.resolve(dir, cfg.walk)).href);
    return { modes: mod.modes ?? [{ name: 'default' }], walk: mod.default };
  }
  const urls = cfg.urls ?? ['/'];
  return {
    modes: [{ name: 'default' }],
    walk: async ({ page, base, state }) => {
      for (const u of urls) { await page.goto(new URL(u, base).href, { waitUntil: 'networkidle0' }); await state(u); }
    },
  };
}

// Runs the walk for every viewport, scheme and mode, each in a fresh browser context (empty storage).
// onState({ name, page, vp, scheme, mode, problems }) runs at each state; `problems` are console errors since the last state.
// Flags `--viewport phone`, `--scheme dark`, `--mode http-idb` run only that part of the walk.
export const flag = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };

export async function walkAll({ browser, cfg, dir, base, viewports, schemes, onState }) {
  const { modes, walk } = await loadWalk({ cfg, dir });
  for (const vp of viewports) for (const scheme of schemes) for (const mode of modes) {
    if ((flag('viewport') && flag('viewport') !== vp.name) || (flag('scheme') && flag('scheme') !== scheme) || (flag('mode') && flag('mode') !== mode.name)) continue;
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    let problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push({ rule: 'console', msg: m.text().slice(0, 200) }); });
    page.on('pageerror', (e) => problems.push({ rule: 'console', msg: String(e).slice(0, 200) }));
    await page.setViewport(vp);
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    if (mode.initScript) await page.evaluateOnNewDocument(mode.initScript);
    const url = new URL(base);
    if (mode.host) url.hostname = mode.host;
    const state = async (name) => {
      await new Promise((r) => setTimeout(r, 500));
      const p = problems; problems = [];
      await onState({ name, page, vp, scheme, mode, problems: p });
    };
    try {
      await walk({ page, base: url.href.replace(/\/$/, ''), mode, vp, scheme, state });
    } catch (e) {
      await onState({ name: `walk error (${e.message.split('\n')[0]})`, page, vp, scheme, mode, problems: [{ rule: 'walk', msg: e.message.slice(0, 300) }] });
    }
    await ctx.close();
  }
}
