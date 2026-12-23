import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import puppeteer from 'puppeteer-core';
import { behaviour } from '../src/behaviour.mjs';
import { VIEWPORTS } from '../src/session.mjs';

// These tests open a real browser. Set CHROMIUM_PATH (`nix develop` does).
const chrome = process.env.CHROMIUM_PATH;
const opts = { skip: chrome ? false : 'set CHROMIUM_PATH to run the browser tests' };
let browser, server, html;
before(async () => {
  if (!chrome) return;
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  server = http.createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(html));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
});
after(async () => { await browser?.close(); server?.close(); });

async function rules(body) {
  html = `<!doctype html><meta name=viewport content="width=device-width"><style>body{margin:0;font:16px sans-serif} section{height:852px} button,a{display:block;height:44px}</style>${body}`;
  const found = await behaviour({ browser, url: `http://127.0.0.1:${server.address().port}/`, viewport: VIEWPORTS[0] });
  return found.map((f) => f.rule);
}

// Scroll snap with two stops, a screen apart: a small scroll falls back.
const snap = (to) => `<style>html{scroll-snap-type:y mandatory} section{scroll-snap-align:start}</style>
<section><button onclick="window.scrollTo({top:${to},behavior:'instant'})">See how it works</button></section><section>Second</section>`;

test('dead-scroll: scroll snap pulls the page back after a tap', opts, async () => {
  assert.deepEqual(await rules(snap(140)), ['dead-scroll']);
});

test('dead-scroll: a tap that reaches the next screen is fine', opts, async () => {
  assert.deepEqual(await rules(snap(852)), []);
});

test('dead-scroll: an in-page link that a script stops', opts, async () => {
  const link = (js) => `<section><a href="#two" onclick="${js}">Details</a></section><section id="two">Second</section>`;
  assert.deepEqual(await rules(link('event.preventDefault()')), ['dead-scroll']);
  assert.deepEqual(await rules(link('')), []);
});

const late = (ms) => `<section><button onclick="window.scrollTo(0,852); setTimeout(() => { document.querySelector('p').hidden = false }, ${ms})">Learn more</button></section><section><p hidden>Words</p></section>`;

test('late-text: the words come 3 s after a tap', opts, async () => {
  assert.deepEqual(await rules(late(3000)), ['late-text']);
});

test('late-text: words within a second are fine', opts, async () => {
  assert.deepEqual(await rules(late(600)), []);
});

test('lands-low: a script leaves the page at the bottom', opts, async () => {
  const page = (js) => `<section>One</section><section>Two</section><script>${js}</script>`;
  assert.deepEqual(await rules(page("addEventListener('load', () => scrollTo(0, 9999))")), ['lands-low']);
  assert.deepEqual(await rules(page('')), []);
});
