#!/usr/bin/env node
// Browser audit. Usage: audit.mjs <uicheck.json>
// Needs CHROMIUM_PATH (the flake sets it) and axe-core.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';

const require = createRequire(import.meta.url);
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const VIEWPORTS = [
  { name: 'phone', width: 393, height: 852, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];
const SCHEMES = ['light', 'dark'];

// Runs inside the page. Returns a list of problems.
function inPage(vw, isTouch) {
  const out = [];
  const label = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '');
  const hidden = (el) => { const s = getComputedStyle(el); return s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0; };
  const clipped = (el) => { // inside a scroll or clip box that hides it on purpose
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { const r = p.getBoundingClientRect(); if (r.right <= vw + 1 && r.left >= -1) return true; }
    }
    return false;
  };
  let n = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (hidden(el)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const pos = getComputedStyle(el).position;
    if ((r.right > vw + 1 || r.left < -1) && !clipped(el) && n++ < 8) out.push({ rule: 'overflow', msg: `${label(el)} spans ${Math.round(r.left)}..${Math.round(r.right)} in a ${vw}px window` });
    const st = getComputedStyle(el);
    if (el.hasAttribute('data-uicheck-nocut') && el.scrollWidth > el.clientWidth + 1) out.push({ rule: 'cut-text', msg: `${label(el)} cuts "${el.textContent.trim().slice(0, 30)}"` });
    if (isTouch && el.matches('button, a[href], [role=button], input:not([type=hidden]), select') && (r.width < 44 || r.height < 44) && !(el.matches('a') && st.display === 'inline')) out.push({ rule: 'tap-target', msg: `${label(el)} is ${Math.round(r.width)}x${Math.round(r.height)}px ("${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}")` });
  }
  if (isTouch) { // text-under-control: text box overlaps a control that is not its ancestor or descendant
    const ctl = [...document.body.querySelectorAll('button, a[href], [role=button]')].filter((c) => !hidden(c) && c.getBoundingClientRect().width);
    let k = 0;
    for (const el of document.body.querySelectorAll('*')) {
      if (hidden(el) || el.children.length || !el.textContent.trim()) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const rg = document.createRange(); rg.selectNodeContents(el);
      const t = rg.getBoundingClientRect(); // the text itself, not the box
      for (const c of ctl) {
        if (c.contains(el) || el.contains(c)) continue;
        const b = c.getBoundingClientRect();
        if (t.left < b.right - 1 && t.right > b.left + 1 && t.top < b.bottom - 1 && t.bottom > b.top + 1 && k++ < 8) out.push({ rule: 'text-under-control', msg: `"${el.textContent.trim().slice(0, 30)}" runs under ${label(c)}` });
      }
    }
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push({ rule: 'overflow', msg: `page scrollWidth ${document.documentElement.scrollWidth} > ${vw}` });
  return out;
}

async function waitFor(url, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server did not answer at ${url}`);
}

const cfgPath = path.resolve(process.argv[2] ?? 'uicheck.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const base = cfg.baseUrl;
const urls = cfg.urls ?? ['/'];
const ignoreRules = new Set(cfg.audit?.ignore ?? []);
const chrome = process.env.CHROMIUM_PATH || cfg.audit?.chromium;
if (!chrome) { console.error('audit: set CHROMIUM_PATH'); process.exit(2); }
if (!base) { console.error('audit: uicheck.json needs baseUrl'); process.exit(2); }

let server;
if (cfg.server) {
  server = spawn(cfg.server, { shell: true, cwd: path.dirname(cfgPath), stdio: 'ignore', detached: true, env: process.env });
}
const stop = () => { try { if (server) process.kill(-server.pid); } catch {} };
process.on('exit', stop);

let total = 0;
try {
  await waitFor(base);
  for (const u of urls) {
    const lm = (await fetch(new URL(u, base))).headers.get('last-modified');
    if (lm && new Date(lm).getFullYear() < 2000 && !ignoreRules.has('stale-cache')) {
      console.log(`FAIL ${u} headers\n     [stale-cache] Last-Modified is ${lm}; browsers keep the old version  (see CATALOG.md#stale-cache)`);
      total++;
    }
  }
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  for (const u of urls) for (const vp of VIEWPORTS) for (const scheme of SCHEMES) {
    const page = await browser.newPage();
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push({ rule: 'console', msg: m.text().slice(0, 200) }); });
    page.on('pageerror', (e) => problems.push({ rule: 'console', msg: String(e).slice(0, 200) }));
    await page.setViewport(vp);
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    await page.goto(new URL(u, base).href, { waitUntil: 'networkidle0' });
    problems.push(...(await page.evaluate(inPage, vp.width, !!vp.hasTouch)));
    await page.evaluate(axeSrc);
    const axe = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'] }));
    for (const v of axe.violations) problems.push({ rule: 'axe:' + v.id, msg: `${v.help} (${v.nodes.length}x, e.g. ${v.nodes[0].target.join(' ')})` });
    const kept = problems.filter((p) => !ignoreRules.has(p.rule));
    console.log(`${kept.length ? 'FAIL' : 'ok  '} ${u} ${vp.name} ${scheme}`);
    for (const p of kept) console.log(`     [${p.rule}] ${p.msg}  (see CATALOG.md)`);
    total += kept.length;
    await page.close();
  }
  await browser.close();
} catch (e) {
  console.error('audit:', e.message);
  stop();
  process.exit(2);
}
stop();
console.log(total ? `audit: ${total} finding(s)` : 'audit: ok');
process.exit(total ? 1 : 0);
