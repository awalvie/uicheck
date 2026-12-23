// Checks on what the page does: after its first load, and after a tap on a control that scrolls.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Buttons with these words are safe to tap and likely to scroll. In-page links are found by their href.
const CUE = /how it works|see how|learn more|read more|find out|see more|scroll|explore|discover|back to top/i;

// Runs before the page: keep what a tap asks the page to scroll.
function spy() {
  const asks = (window.__uicheckAsks = []);
  const page = () => document.scrollingElement;
  const note = (el, to) => {
    if (!window.__uicheckTapped || !Number.isFinite(to)) return;
    const box = el === window ? page() : el;
    const from = box.scrollTop;
    const ask = Math.abs(Math.min(Math.max(to, 0), box.scrollHeight - box.clientHeight) - from);
    asks.push({ ask, moved: () => Math.abs(box.scrollTop - from) });
  };
  for (const [host, el] of [[window, () => window], [Element.prototype, (self) => self]]) {
    for (const name of ['scrollTo', 'scroll', 'scrollBy']) {
      const real = host[name];
      host[name] = function (...args) {
        const target = el(this);
        const top = typeof args[0] === 'object' ? args[0]?.top : args[1];
        const now = (target === window ? page() : target).scrollTop;
        note(target, name === 'scrollBy' ? now + top : top);
        return real.apply(this, args);
      };
    }
  }
  const real = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args) {
    const r = this.getBoundingClientRect();
    // Only a target that is mostly off the screen must move.
    if (window.__uicheckTapped && (r.top > innerHeight * 0.75 || r.bottom < 0)) {
      const room = page().scrollHeight - innerHeight - scrollY;
      asks.push({ ask: r.bottom < 0 ? -r.top : Math.min(r.top, room), moved: () => Math.abs(this.getBoundingClientRect().top - r.top) });
    }
    return real.apply(this, args);
  };
}

// Controls on the first screen that should scroll the page.
function findCues(source) {
  const word = new RegExp(source, 'i');
  const out = [];
  for (const el of document.querySelectorAll('a[href], button, [role=button], [data-uicheck-scrolls]')) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.top < 0 || r.bottom > innerHeight || r.right > innerWidth + 1 || r.left < -1) continue;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top || !(el.contains(top) || top.contains(el))) continue;
    const name = (el.textContent.trim() || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 30);
    let id = null;
    if (el.matches('a[href]')) {
      const u = new URL(el.href, location.href);
      if (u.hash.length < 2 || u.origin + u.pathname + u.search !== location.origin + location.pathname + location.search) continue;
      id = decodeURIComponent(u.hash.slice(1));
      if (!document.getElementById(id)?.checkVisibility()) continue;
    } else if (!el.hasAttribute('data-uicheck-scrolls') && (!word.test(name) || (el.form && el.type === 'submit'))) continue;
    el.setAttribute('data-uicheck-cue', out.length);
    out.push({ name, id });
  }
  return out;
}

// Is there a word on the screen, outside the bars that stay? Hidden-from-readers text is a picture, not words.
function readable() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const host = t.parentElement;
    if (!t.textContent.trim() || host.closest('script, style, noscript, header, [role=banner], [aria-hidden=true]') || !host.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    let fixed = false;
    const range = document.createRange(); range.selectNodeContents(t);
    let { left, right, top, bottom } = range.getBoundingClientRect();
    for (let p = host; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.position === 'fixed') fixed = true;
      if (!/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) continue;
      const b = p.getBoundingClientRect();
      left = Math.max(left, b.left); right = Math.min(right, b.right); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom);
    }
    if (!fixed && Math.min(right, innerWidth) - Math.max(left, 0) > 4 && Math.min(bottom, innerHeight) - Math.max(top, 0) > 4) return true;
  }
  return false;
}

export async function behaviour({ browser, url, viewport }) {
  const out = [];
  const ctx = await browser.createBrowserContext();
  try {
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    await page.evaluateOnNewDocument(spy);
    const open = async () => {
      await page.goto('about:blank');
      await page.goto(url, { waitUntil: 'networkidle0' });
      await wait(700);
      return page.evaluate(findCues, CUE.source);
    };
    const cues = await open();

    // lands-low: the first load ends at the bottom of the page.
    const low = await page.evaluate(() => {
      const max = document.scrollingElement.scrollHeight - innerHeight;
      return !location.hash && max > innerHeight / 2 && scrollY >= max - 2 ? Math.round(scrollY) : 0;
    });
    if (low) out.push({ rule: 'lands-low', msg: `the first load ends at the bottom of the page (scrolled ${low}px)` });

    for (let i = 0; i < Math.min(cues.length, 3); i++) {
      if (i) await open();
      const { name, id } = cues[i];
      const el = await page.$(`[data-uicheck-cue="${i}"]`);
      if (!el) continue;
      // An in-page link: the browser scrolls by itself, so measure its target.
      const before = await page.evaluate((id) => {
        window.__uicheckTapped = true;
        if (id === null) return null;
        const top = document.getElementById(id).getBoundingClientRect().top;
        return { top, ask: Math.min(top, document.scrollingElement.scrollHeight - innerHeight - scrollY) };
      }, id);
      const start = Date.now();
      await (viewport.hasTouch ? el.tap() : el.click());
      await wait(1000);
      // null: the tap went to another page.
      const after = await page.evaluate((id, before) => {
        if (!window.__uicheckTapped) return null;
        const asks = window.__uicheckAsks.filter((a) => a.ask >= 40);
        if (before && before.ask >= 40) asks.push({ ask: before.ask, moved: () => Math.abs(document.getElementById(id).getBoundingClientRect().top - before.top) });
        return { scrolls: asks.length > 0, stuck: asks.length > 0 && asks.every((a) => a.moved() < 8), ask: Math.round(asks[0]?.ask ?? 0) };
      }, id, before);
      if (!after?.scrolls) continue;
      if (after.stuck) {
        out.push({ rule: 'dead-scroll', msg: `a tap on "${name}" asks for a ${after.ask}px scroll, but 1 s later the page is at the same place` });
        continue;
      }
      // late-text: nothing to read after the scroll, and then words come without a touch.
      await wait(Math.max(0, start + 1500 - Date.now()));
      if (await page.evaluate(readable)) continue;
      while (Date.now() - start < 7000) {
        await wait(250);
        if (!(await page.evaluate(readable))) continue;
        out.push({ rule: 'late-text', msg: `after a tap on "${name}" the screen has no words for ${((Date.now() - start) / 1000).toFixed(1)} s` });
        break;
      }
    }
  } catch (e) {
    out.push({ rule: 'walk', msg: e.message.split('\n')[0].slice(0, 200) });
  } finally {
    await ctx.close();
  }
  return out;
}
