#!/usr/bin/env node
// Browser audit. Usage: audit.mjs <uicheck.json>
// Needs CHROMIUM_PATH (the flake sets it) and axe-core.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { behaviour } from './behaviour.mjs';
import { inPage } from './checks.mjs';
import { flag, launch, load, startServer, waitFor, walkAll } from './session.mjs';

const require = createRequire(import.meta.url);
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const { cfg, dir, chrome, base, viewports, schemes } = load('audit');
const urls = cfg.urls ?? ['/'];
const ignoreRules = new Set(cfg.audit?.ignore ?? []);
const stop = startServer(cfg, dir);

let total = 0;
try {
  await waitFor(base, undefined, stop.log);
  for (const u of urls) {
    const lm = (await fetch(new URL(u, base))).headers.get('last-modified');
    if (lm && new Date(lm).getFullYear() < 2000 && !ignoreRules.has('stale-cache')) {
      console.log(`FAIL ${u} headers\n     [stale-cache] Last-Modified is ${lm}; browsers keep the old version  (see CATALOG.md#stale-cache)`);
      total++;
    }
  }
  const browser = await launch({ cfg, chrome });
  await walkAll({
    browser, cfg, dir, base, viewports, schemes,
    onState: async ({ name, page, vp, scheme, mode, problems }) => {
      problems = [...problems];
      problems.push(...(await page.evaluate(inPage, vp.width, !!vp.hasTouch)));
      await page.evaluate(axeSrc);
      const axe = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'] }));
      for (const v of axe.violations) problems.push({ rule: 'axe:' + v.id, msg: `${v.help} (${v.nodes.length}x, e.g. ${v.nodes[0].target.join(' ')}: ${(v.nodes[0].any[0]?.message ?? '').slice(0, 120)})` });
      const kept = problems.filter((p) => !ignoreRules.has(p.rule));
      const where = mode.name === 'default' ? '' : ` ${mode.name}`;
      console.log(`${kept.length ? 'FAIL' : 'ok  '} ${name} ${vp.name} ${scheme}${where}`);
      for (const p of kept) console.log(`     [${p.rule}] ${p.msg}  (see CATALOG.md)`);
      total += kept.length;
    },
  });
  // What happens after the first load and a tap: once per URL, on the phone only.
  const phone = viewports.find((v) => v.hasTouch);
  if (phone && ![null, phone.name].includes(flag('viewport'))) console.log('skip behaviour (phone only)');
  else if (phone) {
    for (const u of urls.slice(0, 4)) {
      const kept = (await behaviour({ browser, url: new URL(u, base).href, viewport: phone })).filter((p) => !ignoreRules.has(p.rule));
      console.log(`${kept.length ? 'FAIL' : 'ok  '} ${u} ${phone.name} load and tap`);
      for (const p of kept) console.log(`     [${p.rule}] ${p.msg}  (see CATALOG.md)`);
      total += kept.length;
    }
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
