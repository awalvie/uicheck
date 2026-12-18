#!/usr/bin/env node
// Static checks. Usage: static.mjs <project-dir>
import fs from 'node:fs';
import path from 'node:path';

const DEFAULTS = {
  tokens: null,
  src: ['src'],
  html: ['index.html'],
  ignore: ['node_modules', 'dist'],
  exts: ['.css', '.scss', '.tsx', '.ts', '.jsx', '.js', '.html', '.svelte', '.vue'],
};

export function loadConfig(dir, file = 'uicheck.json') {
  const p = path.join(dir, file);
  const user = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
  return { ...DEFAULTS, ...(user.static ?? {}), tokens: user.tokens ?? null, src: user.src ?? DEFAULTS.src, ignore: user.ignore ?? DEFAULTS.ignore };
}

function walk(dir, ignore, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignore.includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, ignore, exts, out);
    else if (exts.includes(path.extname(f))) out.push(f);
  }
  return out;
}

const lineOf = (text, i) => text.slice(0, i).split('\n').length;

export function check(dir, config = loadConfig(dir)) {
  const found = [];
  const add = (file, line, rule, msg) => found.push({ file: path.relative(dir, file), line, rule, msg });

  // safe-area-viewport
  for (const h of config.html) {
    const f = path.join(dir, h);
    if (!fs.existsSync(f)) continue;
    const t = fs.readFileSync(f, 'utf8');
    const m = t.match(/<meta[^>]*name=["']viewport["'][^>]*>/i);
    if (!m) add(f, 1, 'safe-area', 'no viewport meta tag');
    else if (!/viewport-fit=cover/.test(m[0])) add(f, lineOf(t, m.index), 'safe-area', 'viewport lacks viewport-fit=cover');
  }

  const tokens = config.tokens ? path.resolve(dir, config.tokens) : null;
  const files = config.src.flatMap((s) => walk(path.join(dir, s), config.ignore, config.exts));
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8');

    // safe-area-bottom: a CSS rule with position:fixed and bottom: needs the inset
    if (/\.(css|scss)$/.test(f)) {
      for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const body = m[2];
        if (/position\s*:\s*fixed/.test(body) && /(^|[;\s])bottom\s*:/.test(body) && !/safe-area-inset-bottom/.test(body)) {
          add(f, lineOf(t, m.index + m[1].length), 'safe-area', `fixed bottom rule "${m[1].trim().split('\n').pop()}" lacks env(safe-area-inset-bottom)`);
        }
      }
    }

    // raw-hex: no hex colours outside the tokens file
    if (tokens && path.resolve(f) !== tokens) {
      for (const m of t.matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g)) {
        const ls = t.lastIndexOf('\n', m.index) + 1;
        const before = t.slice(ls, m.index);
        if (/(&|url\(|href=["']?)$/.test(before)) continue; // entity, svg ref, link
        add(f, lineOf(t, m.index), 'raw-hex', `raw colour ${m[0]} outside the tokens file`);
      }
    }
  }
  return found;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = path.resolve(process.argv[2] ?? '.');
  const found = check(dir);
  for (const x of found) console.log(`${x.file}:${x.line}  [${x.rule}]  ${x.msg}  (see CATALOG.md#${x.rule})`);
  console.log(found.length ? `static: ${found.length} finding(s)` : 'static: ok');
  process.exit(found.length ? 1 : 0);
}
