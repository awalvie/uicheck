import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { inPage } from '../src/checks.mjs';

// These tests open a real browser. Set CHROMIUM_PATH (`nix develop` does).
const chrome = process.env.CHROMIUM_PATH;
const opts = { skip: chrome ? false : 'set CHROMIUM_PATH to run the browser tests' };
let browser;
before(async () => { if (chrome) browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] }); });
after(async () => { await browser?.close(); });

const css = `body{margin:0;font:16px/1.4 sans-serif} .row{display:flex;align-items:center;background:#eee;width:360px;height:64px;box-sizing:border-box}`;
async function rules(html, { width = 390, height = 800, touch = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.setContent(`<!doctype html><style>${css}</style>${html}`);
  const found = await page.evaluate(inPage, width, touch);
  await page.close();
  return [...new Set(found.map((f) => f.rule))].sort();
}

test('floating-block: content alone in the middle of main', opts, async () => {
  const floating = '<main style="height:700px;display:grid;align-content:center"><section><h2>No decks yet.</h2><button>Import</button></section></main>';
  assert.deepEqual(await rules(floating), ['floating-block']);
});

test('floating-block: a main marked as a scene is skipped', opts, async () => {
  const ok = '<main data-uicheck-scene="free" style="height:700px;display:grid;align-content:center"><section><h2>Norsk is in.</h2><button>Study</button></section></main>';
  assert.deepEqual(await rules(ok), []);
});

test('floating-block: content under the top is fine', opts, async () => {
  const ok = '<main style="height:700px;padding-top:32px"><h2>No decks yet.</h2><button>Import</button></main>';
  assert.deepEqual(await rules(ok), []);
});

test('floating-block: a long page is fine', opts, async () => {
  const ok = '<main style="padding-top:32px"><h2>Decks</h2>' + '<p>row</p>'.repeat(60) + '</main>';
  assert.deepEqual(await rules(ok), []);
});

test('button-lines: three lines in a button', opts, async () => {
  const bad = '<button style="width:90px;font:16px sans-serif"><span>Good</span><br><span>10 days</span><br><span>3</span></button>';
  assert.deepEqual(await rules(bad), ['button-lines']);
});

test('button-lines: two lines are fine', opts, async () => {
  const ok = '<button style="width:90px"><span>Good</span><br><span>10 days</span></button>';
  assert.deepEqual(await rules(ok), []);
});

test('inset-mismatch: 12px on the left, 4px on the right', opts, async () => {
  const bad = '<div class="row" style="padding:0 4px 0 12px;gap:12px"><span>A</span><span style="flex:1">Name</span><button style="width:40px;height:40px">Go</button></div>';
  assert.deepEqual(await rules(bad), ['inset-mismatch']);
});

test('inset-mismatch: a grid row with 12px on the left and 8px on the right', opts, async () => {
  const bad = '<div class="row" style="display:grid;grid-template-columns:1fr auto;gap:12px;padding:0 8px 0 12px"><span>Name</span><button style="width:40px;height:40px">Go</button></div>';
  assert.deepEqual(await rules(bad), ['inset-mismatch']);
});

test('inset-mismatch: equal insets are fine', opts, async () => {
  const ok = '<div class="row" style="padding:0 12px;gap:12px"><span>A</span><span style="flex:1">Name</span><button style="width:40px;height:40px">Go</button></div>';
  assert.deepEqual(await rules(ok), []);
});

test('inset-mismatch: a menu item with left-aligned content is fine', opts, async () => {
  const ok = '<a href="#" class="row" style="padding:0 12px;gap:12px"><span>i</span><span>Decks</span></a>';
  assert.deepEqual(await rules(ok), []);
});

test('tight-gap: icon touches the name', opts, async () => {
  const bad = '<div class="row" style="padding:0 12px"><svg width="24" height="24"><rect width="24" height="24"/></svg><span style="margin-left:2px">Name</span></div>';
  assert.deepEqual(await rules(bad), ['tight-gap']);
});

test('tight-gap: 12px between parts is fine', opts, async () => {
  const ok = '<div class="row" style="padding:0 12px;gap:12px"><svg width="24" height="24"><rect width="24" height="24"/></svg><span>Name</span></div>';
  assert.deepEqual(await rules(ok), []);
});

test('wordy-block: a paragraph of 30 words', opts, async () => {
  const bad = `<main style="padding-top:32px"><p>${'word '.repeat(30)}</p></main>`;
  assert.deepEqual(await rules(bad), ['wordy-block']);
});

test('wordy-block: a result panel with three sentences under the title', opts, async () => {
  const bad = '<main style="padding-top:32px"><section><h1>Norsk is in.</h1><p>5 cards.</p><p>No history, so all cards start new.</p><p>Tick the box next time.</p><button>Study</button></section></main>';
  assert.deepEqual(await rules(bad), ['wordy-block']);
});

test('wordy-block: buttons beside the text block count', opts, async () => {
  const bad = '<main style="padding-top:32px"><section><div><h1>Norsk is done.</h1><p>6 cards in 1 minute.</p><p>Next card in 2 days.</p><p>Well done.</p></div><div><button>Back</button></div></section></main>';
  assert.deepEqual(await rules(bad), ['wordy-block']);
});

test('wordy-block: title, one line and buttons are fine', opts, async () => {
  const ok = '<main style="padding-top:32px"><section><h1>Norsk is in.</h1><p>5 cards, progress kept</p><button>Study</button><button>Back</button></section></main>';
  assert.deepEqual(await rules(ok), []);
});

test('wordy-block: user content is not counted', opts, async () => {
  const ok = `<main style="padding-top:32px"><div data-uicheck-user><p>${'word '.repeat(40)}</p></div></main>`;
  assert.deepEqual(await rules(ok), []);
});

test('tap-target: a link stretched over its row is fine', opts, async () => {
  const ok = '<div class="row" style="position:relative;padding:0 12px"><a href="#" style="font-size:16px" id="l">Norsk</a><style>#l::after{content:"";position:absolute;inset:0}</style></div>';
  assert.deepEqual(await rules(ok, { touch: true }), []);
});

test('tap-target: a small link is flagged', opts, async () => {
  const bad = '<div class="row" style="padding:0 12px"><a href="#" style="display:block">Norsk</a></div>';
  assert.deepEqual(await rules(bad, { touch: true }), ['tap-target']);
});

const over = (scrim) => `<main style="padding-top:32px"><p style="margin:0 0 0 20px;font-size:20px">Drop an .apkg file here</p></main>
<div style="position:fixed;inset:0;background:rgba(0,0,0,${scrim})"></div>
<div style="position:fixed;left:60px;top:20px;width:120px;height:200px;background:#fff;color:#000">Dialog</div>`;

test('covered-text: a dialog hides the middle of a line, a light scrim', opts, async () => {
  assert.deepEqual(await rules(over(0.45)), ['covered-text']);
});

test('covered-text: a heavy scrim hides the whole line, which is fine', opts, async () => {
  assert.deepEqual(await rules(over(0.8)), []);
});

test('covered-text: an open list over the middle of a line is fine', opts, async () => {
  const list = '<main style="padding-top:32px"><p style="margin:0">A line of text that goes on behind the list</p></main><div style="position:fixed;left:20px;top:20px;width:120px;height:200px;background:#fff"><ul role="listbox" style="margin:0"><li role="option">One</li></ul></div>';
  assert.deepEqual((await rules(list)).filter((r) => r === 'covered-text'), []);
});

test('covered-text: a list on a heavy scrim is fine too', opts, async () => {
  const menu = '<main style="padding-top:32px"><p style="margin:0">A line of text that goes on behind the list</p></main><div style="position:fixed;inset:0;background:rgb(0 0 0 / 0.8)"><div style="position:absolute;left:20px;top:20px;width:120px;height:200px;background:#fff"><ul role="listbox" style="margin:0;height:200px"><li role="option">One</li></ul></div></div>';
  assert.deepEqual((await rules(menu)).filter((r) => r === 'covered-text'), []);
});

test('covered-text: a line beside the dialog is fine', opts, async () => {
  const ok = '<main style="padding-top:32px"><p style="margin:0 0 0 220px">Beside it</p></main><div style="position:fixed;left:20px;top:20px;width:120px;height:200px;background:#fff">Dialog</div>';
  assert.deepEqual(await rules(ok), []);
});

test('text scrolled out of its own box is not covered and not under a control', opts, async () => {
  const ok = '<main><div style="height:60px;overflow:auto;width:200px;font:16px/20px sans-serif">one<br>two<br>three<br>four<br>five<br>six</div><button style="display:block;width:200px;height:80px;background:#000;color:#fff">Go</button></main>';
  assert.deepEqual((await rules(ok)).filter((r) => r === 'covered-text' || r === 'text-under-control'), []);
});

// A page with a bar fixed at the bottom. `room` is the space under the text, where a scroll can bring it clear of the bar.
const tabBar = (room) => `<main style="padding:0 16px"><div style="height:527px"></div><p style="margin:0;font:16px/20px sans-serif">The last line of the page</p><div style="height:${room}px"></div></main>
<nav style="position:fixed;left:0;right:0;bottom:0;height:60px;background:#000"><button style="width:100%;height:60px;background:#000;color:#fff">Decks</button></nav>`;
const overBar = (html) => rules(html, { height: 600, touch: true }).then((all) => all.filter((r) => r === 'covered-text' || r === 'text-under-control'));

test('text behind a fixed bar is fine when the page scrolls it clear', opts, async () => {
  assert.deepEqual(await overBar(tabBar(200)), []);
});

test('a link scrolled behind the words of a fixed bar is fine', opts, async () => {
  const ok = `<main style="padding:505px 16px 0"><a href="#x" style="display:block;height:44px;font:16px/44px sans-serif">A deck with a name</a><div style="height:300px"></div></main>
<div style="position:fixed;left:0;right:0;bottom:0;height:60px"><p style="margin:0;font:16px/20px sans-serif">banki</p></div>`;
  assert.deepEqual(await overBar(ok), []);
});

test('text behind a fixed bar that no scroll brings clear is under a control', opts, async () => {
  assert.ok((await overBar(tabBar(0))).includes('text-under-control'));
});

test('covered-text: text in a closed details does not count', opts, async () => {
  const ok = '<main><details><summary>How?</summary><p style="margin:0">A line that no one sees yet</p></details><p style="margin:0 0 0 120px;background:#fff">Next</p></main>';
  assert.deepEqual(await overBar(ok), []);
});

test('text that an ellipsis cuts is not under what is beside it', opts, async () => {
  const ok = '<main style="display:flex"><p style="margin:0;width:120px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">A name that is much longer than its box</p><button style="width:120px;height:44px">Go</button></main>';
  assert.deepEqual(await overBar(ok), []);
});

test('wordy-block: two paragraphs joined into one still count', opts, async () => {
  const bad = '<main style="padding-top:32px"><section><h1>Done.</h1><p>6 cards in 1 minute. Next card due in 2 days. Come back tomorrow for more.</p><button>Back</button></section></main>';
  assert.deepEqual(await rules(bad), ['wordy-block']);
});

test('wordy-block: over 20 words in two sentences', opts, async () => {
  const bad = `<main style="padding-top:32px"><section><h1>Done.</h1><p>${'word '.repeat(12)}here. ${'more '.repeat(10)}there.</p><button>Back</button></section></main>`;
  assert.deepEqual(await rules(bad), ['wordy-block']);
});

test('wordy-block: a dialog with a long body is checked too', opts, async () => {
  const bad = `<div role="dialog"><h2>About</h2><p>${'word '.repeat(10)}one. ${'word '.repeat(5)}two. Three. </p><button>Close</button></div>`;
  assert.deepEqual(await rules(bad), ['wordy-block']);
});

test('wordy-block: two short sentences in a dialog are fine', opts, async () => {
  const ok = '<div role="dialog"><h2>Backup</h2><p>No backup yet. A backup is one file.</p><button>Back up</button></div>';
  assert.deepEqual(await rules(ok), []);
});

test('button-lines: screen-reader-only text is not a line', opts, async () => {
  const ok = '<button style="width:120px"><span>Undo</span><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">Undo the last rating, in words</span><br><span>1m</span></button>';
  assert.deepEqual(await rules(ok), []);
});

test('tight-gap: parts that overlap are not a gap', opts, async () => {
  const ok = '<div class="row" style="padding:0 12px"><span style="position:relative;z-index:1">Name</span><span style="margin-left:-10px;background:#ccc">badge</span></div>';
  assert.ok(!(await rules(ok)).includes('tight-gap'));
});

test('inset-mismatch: a name that an ellipsis cuts does not count past its box', opts, async () => {
  const row = (pad) => `<div class="row" style="padding:0 ${pad}px 0 12px;gap:8px"><span style="flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">a-very-long-file-name-that-does-not-fit-in-the-row-at-all.wav</span><button style="width:44px;height:44px">x</button></div>`;
  assert.deepEqual(await rules(row(12)), []);
  assert.deepEqual(await rules(row(40)), ['inset-mismatch']);
});

test('inset-mismatch: a long name in a list button that an ellipsis cuts does not count past its box', opts, async () => {
  const button = (pad) => `<button style="display:flex;justify-content:space-between;gap:8px;width:360px;height:44px;padding:0 ${pad}px 0 16px;border:0"><span style="display:flex;min-width:0"><span style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">A deck with a very long name that goes on and on past the end of the button and further</span></span><span>v</span></button>`;
  assert.deepEqual(await rules(button(16)), []);
  assert.deepEqual(await rules(button(40)), ['inset-mismatch']);
});

test('inset-mismatch: an absolutely placed chevron in the padding counts', opts, async () => {
  const ok = '<div class="row" style="position:relative;display:flex;padding:0 56px 0 12px"><span style="flex:1">Name</span><button style="position:absolute;right:12px;top:12px;width:32px;height:32px">v</button></div>';
  assert.deepEqual(await rules(ok), []);
});

test('floating-block: a scene panel off the middle is flagged', opts, async () => {
  const bad = '<main data-uicheck-scene="centred" style="height:700px;position:relative"><section data-uicheck-panel style="position:absolute;top:40px;left:20px;width:300px;height:200px;background:#ddd"><h1>Norsk is in.</h1></section></main>';
  assert.deepEqual(await rules(bad), ['floating-block']);
});

test('floating-block: a scene panel in the middle is fine', opts, async () => {
  const ok = '<main data-uicheck-scene="centred" style="height:700px;display:grid;place-items:center"><section data-uicheck-panel style="width:300px;height:200px;background:#ddd"><h1>Norsk is in.</h1></section></main>';
  assert.deepEqual(await rules(ok), []);
});

test('button-lines: lines that a line clamp cuts do not count', opts, async () => {
  const button = (clamp) => `<button style="width:200px;border:0;padding:8px"><span style="display:-webkit-box;-webkit-box-orient:vertical;${clamp};overflow:hidden;padding:4px 0">A name that is so long that it takes four or five lines in this narrow button, or more</span></button>`;
  assert.deepEqual((await rules(button('-webkit-line-clamp:2'))).filter((r) => r === 'button-lines'), []);
  assert.deepEqual((await rules(button(''))).filter((r) => r === 'button-lines'), ['button-lines']);
});

test('button-lines: an emoji beside two lines is not a third line', opts, async () => {
  const button = (words) => `<button style="display:flex;align-items:center;gap:8px;width:200px;border:0;padding:8px"><span>🌍</span><span>${words}</span></button>`;
  assert.deepEqual((await rules(button('A name<br>on two lines'))).filter((r) => r === 'button-lines'), []);
  assert.deepEqual((await rules(button('A name<br>on three<br>lines'))).filter((r) => r === 'button-lines'), ['button-lines']);
});

// A store button, a store button and a menu button whose 44px box holds 24px lines.
const bar = (pad, extra = '') => {
  const store = '<button style="width:36px;height:36px;border:0;padding:0;background:#070"></button>';
  return `<header style="display:flex;align-items:center;gap:${pad}px;padding:0 16px">${store}${extra}${store}<details><summary aria-label="Menu" style="list-style:none;width:44px;height:44px;display:grid;place-items:center"><i style="width:24px;height:16px;background:#000"></i></summary></details></header>`;
};

test('uneven-gap: the menu lines stand farther off than the two buttons', opts, async () => {
  assert.deepEqual(await rules(bar(10)), ['uneven-gap']);
});

test('uneven-gap: the same space to the lines is fine', opts, async () => {
  const ok = bar(14).replace('<details>', '<details style="margin-left:-10px">');
  assert.deepEqual(await rules(ok), []);
});

test('uneven-gap: a toolbar or a line between buttons groups them on purpose', opts, async () => {
  assert.deepEqual(await rules(bar(10).replace('<header', '<header role="toolbar"')), []);
  const b = '<button style="width:36px;height:36px;border:0;background:#070"></button>';
  const line = '<span style="width:1px;height:24px;background:#000"></span>';
  assert.deepEqual(await rules(`<div style="display:flex;align-items:center;gap:8px;height:48px">${b}${b}${line}${b}</div>`), []);
});
