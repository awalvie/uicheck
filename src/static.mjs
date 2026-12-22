#!/usr/bin/env node
// Static checks. Usage: static.mjs <project-dir>
import fs from 'node:fs';
import path from 'node:path';

const DEFAULTS = {
  tokens: null,
  src: ['src'],
  html: ['index.html'],
  ignore: ['node_modules', 'dist'],
  rawHexAllowed: [],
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
  const hexAllowed = new Set(config.rawHexAllowed.map((p) => path.resolve(dir, p)));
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

    // insecure-context: secure-only APIs need a guard in the same file
    if (/\.(tsx?|jsx?|svelte|vue)$/.test(f) && !/typeof\s+crypto\.randomUUID|isSecureContext/.test(t)) {
      for (const m of t.matchAll(/\brandomUUID\s*\(|\bcrypto\.subtle\b/g)) {
        add(f, lineOf(t, m.index), 'insecure-context', `${m[0].replace(/\s*\($/, '')} fails over plain http; add a fallback or an isSecureContext guard`);
      }
    }

    // balance-nowrap: text-wrap balance|pretty turns wrapping back on after nowrap
    if (/\.(css|scss)$/.test(f)) {
      const sel = new Map();
      for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const key = m[1].trim().split('\n').pop();
        const e = sel.get(key) ?? { wrap: false, one: false, at: 0 };
        const at = lineOf(t, m.index + m[1].length);
        if (/text-wrap\s*:\s*(balance|pretty)/.test(m[2])) { e.wrap = true; e.at = at; }
        if (/white-space\s*:\s*nowrap|text-overflow\s*:\s*ellipsis/.test(m[2])) e.one = true;
        sel.set(key, e);
      }
      for (const [key, e] of sel) if (e.wrap && e.one) add(f, e.at, 'balance-nowrap', `"${key}" sets text-wrap balance|pretty and nowrap/ellipsis; use text-wrap-style`);
    }

    // raw-hex: no hex colours outside the tokens file and the exact paths in `rawHexAllowed`
    if (tokens && path.resolve(f) !== tokens && !hexAllowed.has(path.resolve(f))) {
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
