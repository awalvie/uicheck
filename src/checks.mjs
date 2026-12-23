// Checks that run inside the page. `inPage` must stay self-contained: it is sent to the browser as text.
export function inPage(vw, isTouch) {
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
  const tiny = (el) => { // a screen-reader-only box: a 1px parent that clips its children
    for (let p = el; p && p !== document.body; p = p.parentElement) { if (getComputedStyle(p).display === 'contents') continue; const b = p.getBoundingClientRect(); if (b.width <= 1 && b.height <= 1) return true; }
    return false;
  };
  // The part of a box that its scroll boxes show, or null. Text scrolled out of view is not under or over anything.
  const inView = (el, r) => {
    let { left, right, top, bottom } = r;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      // A box that hides its overflow cuts the text too (an ellipsis, a line clamp).
      if (!/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) continue;
      const b = p.getBoundingClientRect();
      left = Math.max(left, b.left); right = Math.min(right, b.right); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom);
    }
    return right - left > 1 && bottom - top > 1 ? { left, right, top, bottom, width: right - left, height: bottom - top } : null;
  };
  // Text under a bar that is fixed or sticky at the edge of the page, when a scroll of the page brings the text clear of it.
  const pinned = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return p; return null; };
  const scrollsPast = (el, c, t) => {
    const bar = pinned(c);
    if (!bar || pinned(el)) return false;
    const b = bar.getBoundingClientRect();
    if (b.width < vw - 1 || b.height > innerHeight / 3) return false;
    const down = document.documentElement.scrollHeight - innerHeight - scrollY; // how far the page still goes
    if (b.top <= 1) return t.top + scrollY >= b.bottom - 1;
    return b.bottom >= innerHeight - 1 && t.bottom - down <= b.top + 1;
  };
  const stretched = (el) => { // a link whose ::after covers a 44px box: the whole row is the hit area
    const a = getComputedStyle(el, '::after');
    return a.position === 'absolute' && parseFloat(a.width) >= 44 && parseFloat(a.height) >= 44;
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
    if (isTouch && !el.closest('[aria-hidden=true], [inert]') && !tiny(el) && !stretched(el) && el.matches('button, a[href], [role=button], input:not([type=hidden]), select') && (r.width < 44 || r.height < 44) && !(el.matches('a') && st.display === 'inline')) out.push({ rule: 'tap-target', msg: `${label(el)} is ${Math.round(r.width)}x${Math.round(r.height)}px ("${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}")` });
  }
  if (isTouch) { // text-under-control: text box overlaps a control that is not its ancestor or descendant
    const onTop = (c, b = c.getBoundingClientRect()) => { // not covered by a dialog or sheet
      const x = Math.min(Math.max(b.left + b.width / 2, 0), vw - 1), y = Math.min(Math.max(b.top + b.height / 2, 0), innerHeight - 1);
      const top = document.elementFromPoint(x, y);
      return !top || c.contains(top) || top.contains(c);
    };
    const ctl = [...document.body.querySelectorAll('button, a[href], [role=button]')].filter((c) => !hidden(c) && c.getBoundingClientRect().width && onTop(c));
    let k = 0;
    for (const el of document.body.querySelectorAll('*')) {
      if (hidden(el) || !el.checkVisibility() || el.children.length || !el.textContent.trim() || el.closest('[aria-hidden=true], [inert]')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const rg = document.createRange(); rg.selectNodeContents(el);
      const t = inView(el, rg.getBoundingClientRect()); // the text itself, not the box
      if (!t || !onTop(el, t)) continue; // covered by a dialog or sheet
      for (const c of ctl) {
        if (c.contains(el) || el.contains(c)) continue;
        const b = c.getBoundingClientRect();
        if (scrollsPast(el, c, t) || scrollsPast(c, el, b)) continue; // the bar can hold the control or the text
        if (t.left < b.right - 1 && t.right > b.left + 1 && t.top < b.bottom - 1 && t.bottom > b.top + 1 && k++ < 8) out.push({ rule: 'text-under-control', msg: `"${el.textContent.trim().slice(0, 30)}" runs under ${label(c)}` });
      }
    }
  }

  // ---- checks on layout and words ----
  const seen = new Set();
  const add = (rule, msg) => { const k = rule + msg; if (!seen.has(k)) { seen.add(k); out.push({ rule, msg }); } };
  const shown = (el) => !hidden(el) && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
  const kids = (el) => [...el.children].filter((c) => shown(c) && getComputedStyle(c).position !== 'absolute' && getComputedStyle(c).position !== 'fixed');
  const alpha = (c) => { const cm = c.match(/^color\(.*\/\s*([\d.]+%?)\)$/); if (cm) return cm[1].endsWith('%') ? parseFloat(cm[1]) / 100 : +cm[1]; if (/^color\(/.test(c)) return 1; const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return c === 'transparent' ? 0 : 1; const p = m[1].split(/[ ,/]+/); return p.length > 3 ? +p[3] : 1; };
  const boxed = (el) => {
    const s = getComputedStyle(el);
    if (alpha(s.backgroundColor) > 0.05 || s.backgroundImage !== 'none' || (s.boxShadow !== 'none' && s.boxShadow !== '')) return true;
    return ['Top', 'Right', 'Bottom', 'Left'].some((d) => parseFloat(s['border' + d + 'Width']) > 0 && alpha(s['border' + d + 'Color']) > 0.05);
  };
  const box = (r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  const union = (a, b) => (!a ? b : !b ? a : { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) });
  // The part of an element a person sees: its box if it is drawn, else its text and drawings.
  const visual = (el) => {
    if (!shown(el)) return null;
    if (boxed(el) || el.matches('img, svg, canvas, video, input, select, textarea, hr')) return box(el.getBoundingClientRect());
    let u = null;
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); u = union(u, box(rg.getBoundingClientRect())); }
      else if (n.nodeType === 1) u = union(u, visual(n));
    }
    return u;
  };
  const flatKids = (el, withAbsolute = false) => (withAbsolute ? [...el.children].filter(shown) : kids(el)).map((c) => ({ el: c, v: visual(c), grow: parseFloat(getComputedStyle(c).flexGrow) > 0 })).filter((x) => x.v).sort((a, b) => a.v.left - b.v.left);

  // floating-block: the main content has empty space above and below it.
  const main = document.querySelector('main, [role=main], [data-uicheck-main]');
  const floating = () => {
    let node = main;
    while (kids(node).length === 1 && !boxed(kids(node)[0])) node = kids(node)[0];
    const items = kids(node).map((c) => ({ el: c, v: visual(c) })).filter((x) => x.v).sort((a, b) => a.v.top - b.v.top);
    const nr = main.getBoundingClientRect();
    if (!items.length) return;
    let band = null;
    let rest = items;
    if (items.length > 1 && items[0].v.right - items[0].v.left >= 0.8 * nr.width && items[0].v.bottom - items[0].v.top <= 0.35 * nr.height) { band = items[0]; rest = items.slice(1); }
    const c = rest.reduce((u, x) => union(u, x.v), null);
    const top = band ? band.v.bottom : nr.top;
    const bottom = Math.min(nr.bottom, innerHeight);
    const topGap = c.top - top;
    const bottomGap = bottom - c.bottom;
    if (topGap > 64 && bottomGap > 64 && c.bottom - c.top < 0.6 * (bottom - top)) add('floating-block', `content sits ${Math.round(topGap)}px under the top and ${Math.round(bottomGap)}px above the bottom, alone in empty space`);
  };
  if (main && shown(main)) {
    // data-uicheck-scene="free": the content moves on a drawing (skip). "centred": a panel on a drawing, which must sit in the middle.
    const scene = main.getAttribute('data-uicheck-scene');
    const panel = scene === 'centred' ? main.querySelector('[data-uicheck-panel]') : null;
    if (scene === null || (scene === 'centred' && !panel)) floating();
    else if (scene === 'centred') {
      const mr = main.getBoundingClientRect(), pr = panel.getBoundingClientRect();
      if (pr.height >= 0.9 * mr.height) floating(); // on a phone the panel is the whole screen
      else {
        const off = (pr.top + pr.bottom) / 2 - (mr.top + mr.bottom) / 2;
        if (Math.abs(off) > 0.1 * mr.height) add('floating-block', `the panel sits ${Math.round(Math.abs(off))}px ${off < 0 ? 'above' : 'below'} the middle of its scene`);
      }
    }
  }

  // button-lines: a button's text on more than 2 lines.
  for (const b of document.body.querySelectorAll('button, [role=button]')) {
    if (!shown(b)) continue;
    const rows = []; // [middle, left, right] of each line of text
    const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim() || t.parentElement.closest('svg') || hidden(t.parentElement) || tiny(t.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      // A line that a line clamp cuts does not count. Its top may still stick into the padding.
      for (const r of rg.getClientRects()) if (r.width && r.height && (inView(t.parentElement, r)?.height ?? 0) > r.height / 2) rows.push({ y: (r.top + r.bottom) / 2, left: r.left, right: r.right });
    }
    // An emoji or a number that stands beside the text is not a line of it: it counts only if some text stands over or under it.
    const stacked = rows.filter((r) => rows.length === 1 || rows.some((o) => Math.abs(o.y - r.y) > 6 && o.left < r.right && r.left < o.right));
    const tops = stacked.map((r) => r.y).sort((a, b) => a - b);
    const lines = tops.reduce((n, y, i) => (i === 0 || y - tops[i - 1] > 6 ? n + 1 : n), 0);
    if (lines > 2) add('button-lines', `${label(b)} shows its text on ${lines} lines ("${b.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}")`);
  }

  // Rows: flex rows and grid rows with two or more parts side by side.
  for (const row of document.body.querySelectorAll('*')) {
    const s = getComputedStyle(row);
    const isFlex = /flex/.test(s.display) && /^row/.test(s.flexDirection) && s.flexWrap === 'nowrap';
    const isGrid = /grid/.test(s.display);
    if (!(isFlex || isGrid) || !shown(row)) continue;
    const rr = row.getBoundingClientRect();
    if (rr.height > 160) continue;
    const parts = flatKids(row);
    if (parts.length < 2) continue;
    if (isGrid && !parts.slice(1).every((p, i) => p.v.left >= parts[i].v.right - 1 && Math.min(p.v.bottom, parts[i].v.bottom) > Math.max(p.v.top, parts[i].v.top))) continue;
    // tight-gap: parts side by side with under 8px between them.
    for (let i = 1; i < parts.length; i++) {
      const a = parts[i - 1].v, b = parts[i].v;
      const gap = b.left - a.right;
      if (gap >= 0 && gap < 8 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) add('tight-gap', `${label(parts[i - 1].el)} and ${label(parts[i].el)} are ${Math.round(gap)}px apart in ${label(row)}`);
    }
    // inset-mismatch: the row's inner space on the left and on the right. A part that grows, or a grid cell, counts by its box.
    const fills = isGrid || parts.some((p) => p.grow) || s.justifyContent === 'space-between';
    if (fills && rr.width >= 200 && (boxed(row) || row.matches('li, [role=row], [role=option], [role=listitem], a, button'))) {
      // Without a box of its own, a part counts by the texts and pictures in it, without what an ellipsis cuts.
      const uncut = (el) => {
        if (boxed(el) || !el.childNodes.length || el.matches('svg, select, video, canvas')) return inView(el.parentElement, el.getBoundingClientRect());
        let u = null;
        for (const n of el.childNodes) {
          if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); const v = inView(el, rg.getBoundingClientRect()); if (v) u = union(u, v); }
          else if (n.nodeType === 1 && shown(n)) { const v = uncut(n); if (v) u = union(u, v); }
        }
        return u;
      };
      const counted = (p) => ((p.grow || isGrid) && !/absolute|fixed/.test(getComputedStyle(p.el).position) ? inView(p.el.parentElement, p.el.getBoundingClientRect()) : uncut(p.el)) ?? p.v;
      const edge = (p, side) => counted(p)[side];
      // Absolutely placed parts (a chevron that sits in the padding) count for the inset too.
      const all = flatKids(row, true);
      const first = all.reduce((m, p) => (edge(p, 'left') < edge(m, 'left') ? p : m), all[0]);
      const last = all.reduce((m, p) => (edge(p, 'right') > edge(m, 'right') ? p : m), all[0]);
      const left = edge(first, 'left') - rr.left;
      const right = rr.right - edge(last, 'right');
      if (Math.abs(left - right) >= 4) add('inset-mismatch', `${label(row)} has ${Math.round(left)}px inside on the left and ${Math.round(right)}px on the right`);
    }
  }

  // uneven-gap: three or more icon buttons in one line with unlike space between them, as a person sees it.
  {
    const seenText = (el) => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) if (t.textContent.trim() && !t.parentElement.closest('svg') && !tiny(t.parentElement) && t.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return true;
      return false;
    };
    const icons = [...document.body.querySelectorAll('button, a[href], summary, [role=button]')]
      .filter((el) => shown(el) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[aria-hidden=true], [inert]') && !tiny(el) && !seenText(el))
      .map((el) => ({ el, v: visual(el) }))
      .filter(({ v }) => v && v.right - v.left >= 8 && v.right - v.left <= 56 && v.bottom - v.top >= 8 && v.bottom - v.top <= 56)
      .sort((a, b) => a.v.left - b.v.left);
    const mid = (v) => (v.top + v.bottom) / 2;
    const around = (a, b) => { let p = a.parentElement; while (p && !p.contains(b)) p = p.parentElement; return p; };
    // A line or a word between two buttons parts them on purpose.
    const parted = (box, a, b) => [...box.querySelectorAll('*')].some((e) => {
      if (e.contains(a.el) || e.contains(b.el) || a.el.contains(e) || b.el.contains(e) || !shown(e) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const v = visual(e);
      return v && v.left >= a.v.right - 1 && v.right <= b.v.left + 1 && v.top < mid(a.v) && v.bottom > mid(a.v);
    });
    const next = (a) => icons.find((b) => {
      if (b === a || Math.abs(mid(b.v) - mid(a.v)) > 6 || a.el.contains(b.el) || b.el.contains(a.el)) return false;
      const gap = b.v.left - a.v.right;
      if (gap < 1 || gap > 40) return false;
      const box = around(a.el, b.el);
      // A toolbar or a set of tabs groups its buttons by space.
      return box && box.getBoundingClientRect().height <= 160 && !box.closest('[role=toolbar], [role=radiogroup], [role=tablist]') && !parted(box, a, b);
    });
    const used = new Set();
    for (const first of icons) {
      if (used.has(first)) continue;
      const run = [first];
      for (let b = next(first); b && !used.has(b); b = next(b)) { run.push(b); used.add(b); }
      const gaps = run.slice(1).map((x, i) => Math.round(x.v.left - run[i].v.right));
      const min = Math.min(...gaps), max = Math.max(...gaps);
      if (gaps.length > 1 && max - min > 4 && max >= 1.3 * min) add('uneven-gap', `the space between the buttons from ${label(first.el)} to ${label(run.at(-1).el)} is ${gaps.join(', ')}px`);
    }
  }

  // covered-text: a line of text that a dialog or sheet hides in part. A heavy scrim (75% or more) hides all of it, which is fine.
  {
    let k = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t && k < 8; t = walker.nextNode()) {
      const host = t.parentElement;
      if (!t.textContent.trim() || !host || host.closest('script, style, svg') || hidden(host) || !host.checkVisibility()) continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      const states = []; // over all lines of this text
      for (const line of rg.getClientRects()) {
        const r = inView(host, line);
        if (!r || r.width < 8 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > vw) continue;
        const y = Math.min(Math.max((r.top + r.bottom) / 2, 0), innerHeight - 1);
        for (let i = 1; i <= 5; i++) {
          const x = Math.min(Math.max(r.left + (r.width * i) / 6, 0), vw - 1);
          let seeThrough = 1; // how much of the text still shows
          let hit = false;
          let listed = false;
          for (const c of document.elementsFromPoint(x, y)) {
            if (c === host) { hit = true; break; }
            if (host.contains(c) || c.contains(host)) continue;
            const cs = getComputedStyle(c);
            if (cs.pointerEvents === 'none' || scrollsPast(host, c, r)) continue;
            // An open list hangs over the page for one pick, wherever its button is: what it hides does not count.
            if (c.closest('[role=listbox], [role=menu]') || c.querySelector(':scope > [role=listbox], :scope > [role=menu]')) { listed = true; break; }
            const a = alpha(cs.backgroundColor);
            if (a >= 0.9) { seeThrough = 0; hit = true; break; }
            seeThrough *= 1 - a;
          }
          if (listed) continue;
          if (!hit && seeThrough === 1) { states.push('ok'); continue; }
          states.push(seeThrough === 0 || seeThrough <= 0.25 ? 'gone' : 'ok');
        }
      }
      if (states.includes('ok') && states.includes('gone')) { k++; add('covered-text', `"${t.textContent.trim().slice(0, 30)}" is partly hidden by something over it`); }
    }
  }

  // wordy-block: a long block of text, or a panel with more than one line under its title.
  const user = (el) => el.closest('[data-uicheck-user], [contenteditable], input, textarea, pre, code');
  const inline = (el) => [...el.children].every((c) => /^inline/.test(getComputedStyle(c).display) || !shown(c));
  const isText = (el) => shown(el) && !el.matches('h1, h2, h3, h4, h5, h6, button, [role=button], [role=heading], a, label, svg, script, style') && !el.closest('button, [role=button], svg, h1, h2, h3, h4, h5, h6, [role=heading], [aria-hidden=true]') && !/^inline/.test(getComputedStyle(el).display) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && inline(el);
  const words = (el) => (el.innerText || '').trim().split(/\s+/).filter(Boolean).length;
  for (const el of document.body.querySelectorAll('*')) {
    if (!isText(el) || user(el)) continue;
    const w = words(el);
    if (w > 25) add('wordy-block', `${label(el)} has ${w} words ("${el.innerText.trim().slice(0, 30)}...")`);
  }
  // A panel (a page block, a dialog or a sheet) under a title: all its text together is at most 2 sentences and 20 words.
  const plain = (n) => { // text that counts: not a heading, a control, a label or a key
    const e = n.parentElement;
    return e && shown(e) && !tiny(e) && !e.closest('h1, h2, h3, h4, h5, h6, [role=heading], button, [role=button], a, label, svg, nav, table, kbd, script, style, [aria-hidden=true], [data-uicheck-user], [data-uicheck-prose], [contenteditable], input, textarea, pre, code');
  };
  for (const h of document.body.querySelectorAll('h1, h2, [role=heading][aria-level="1"], [role=heading][aria-level="2"]')) {
    if (!shown(h) || user(h) || h.closest('[data-uicheck-prose]')) continue;
    let panel = h.parentElement;
    if (panel && kids(panel).length === 1 && panel.parentElement) panel = panel.parentElement;
    if (!panel || panel === document.body) continue;
    const ctl = (e) => e.querySelectorAll('button, [role=button], a[href]').length;
    // The buttons may sit next to the text block, not inside it.
    if (!ctl(panel) && panel.parentElement && panel.parentElement !== document.body && !panel.parentElement.matches('main, [role=main]')) panel = panel.parentElement;
    if (main && panel.contains(main) && panel !== main) continue;
    if (!ctl(panel)) continue;
    const parts = [];
    const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent.trim() && plain(n)) parts.push(n.textContent.trim());
    const text = parts.join(' ');
    const w = text.split(/\s+/).filter(Boolean).length;
    const chunks = text.split(/[.!?]+(?:\s|$)/).map((x) => x.trim()).filter(Boolean);
    const endsWithStop = /[.!?]\s*$/.test(text);
    // A sentence ends with a stop. A short loose tail ("Version 0.1.0") is a label, not a sentence.
    const sentences = endsWithStop ? chunks.length : chunks.length - 1 + (chunks.length && chunks.at(-1).split(/\s+/).length >= 4 ? 1 : 0);
    if (sentences > 2 || w > 20) add('wordy-block', `the panel under "${h.textContent.trim().slice(0, 30)}" has ${sentences} sentences and ${w} words; a title, one short line and buttons is the aim (2 sentences or 20 words at most)`);
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push({ rule: 'overflow', msg: `page scrollWidth ${document.documentElement.scrollWidth} > ${vw}` });
  return out;
}
