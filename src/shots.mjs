#!/usr/bin/env node
// Shoot every state of the walk. Usage: shots.mjs <uicheck.json> [--dark]
// Writes one PNG per state and one contact sheet per viewport into the "shots.dir" folder (default shots/).
import fs from 'node:fs';
import path from 'node:path';
import { launch, load, startServer, waitFor, walkAll } from './session.mjs';

const { cfg, dir, chrome, base, viewports } = load('shots');
const scheme = process.argv.includes('--dark') ? 'dark' : 'light';
const out = path.resolve(dir, cfg.shots?.dir ?? 'shots');
// The folder is emptied first: never the project folder itself, never one outside it.
const rel = path.relative(dir, out);
if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) { console.error(`shots: "shots.dir" must be a folder inside ${dir}, not ${out}`); process.exit(2); }
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const SHEET_WIDTH = 1400;
const stop = startServer(cfg, dir);
const taken = {}; // viewport name -> [{ file, caption }]

try {
  await waitFor(base, undefined, stop.log);
  const browser = await launch({ cfg, chrome });
  await walkAll({
    browser, cfg, dir, base, viewports, schemes: [scheme],
    onState: async ({ name, page, vp, mode }) => {
      const slug = name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
      const n = String((taken[vp.name] ??= []).length + 1).padStart(2, '0');
      const file = `${vp.name}-${n}-${mode.name === 'default' ? '' : mode.name + '-'}${slug}.png`;
      await page.screenshot({ path: path.join(out, file) });
      taken[vp.name].push({ file, caption: `${n} ${mode.name === 'default' ? '' : mode.name + ' / '}${name}` });
      console.log(file);
    },
  });
  // One sheet per viewport: an HTML grid of the shots, shot again.
  for (const vp of viewports) {
    const list = taken[vp.name] ?? [];
    if (!list.length) continue;
    const cols = vp.width < 600 ? 5 : 3;
    const gap = 12;
    const cell = Math.floor((SHEET_WIDTH - gap * (cols + 1)) / cols);
    const html = `<!doctype html><meta charset=utf-8><body style="margin:0;padding:${gap}px;width:${SHEET_WIDTH - 2 * gap}px;background:#888;font:600 13px sans-serif;display:grid;grid-template-columns:repeat(${cols},${cell}px);gap:${gap}px;align-items:start">${list
      .map((s) => `<figure style="margin:0"><figcaption style="color:#fff;margin-bottom:4px">${s.caption.replace(/</g, '&lt;')}</figcaption><img style="width:${cell}px;display:block" src="file://${path.join(out, s.file)}"></figure>`)
      .join('')}`;
    const sheetHtml = path.join(out, `.sheet-${vp.name}.html`);
    fs.writeFileSync(sheetHtml, html);
    const page = await browser.newPage();
    await page.setViewport({ width: SHEET_WIDTH, height: 800 });
    await page.goto('file://' + sheetHtml);
    await page.screenshot({ path: path.join(out, `sheet-${vp.name}.png`), fullPage: true });
    await page.close();
    fs.rmSync(sheetHtml);
    console.log(`sheet-${vp.name}.png`);
  }
  await browser.close();
} catch (e) {
  console.error('shots:', e.message);
  stop();
  process.exit(2);
}
stop();
