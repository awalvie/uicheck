import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { check } from '../src/static.mjs';

const fx = (n) => path.join(import.meta.dirname, 'fixtures', n);
const rules = (n) => check(fx(n)).map((f) => `${f.rule}:${f.file}:${f.line}`);

test('good project has no findings', () => assert.deepEqual(rules('good'), []));
test('viewport without viewport-fit=cover', () => assert.deepEqual(rules('bad-viewport'), ['safe-area:index.html:1']));
test('fixed bottom rule without the inset', () => assert.deepEqual(rules('bad-bottom'), ['safe-area:src/app.css:1']));
test('raw hex outside the tokens file', () => assert.deepEqual(rules('bad-hex'), ['raw-hex:src/app.css:1']));
test('rawHexAllowed skips only that rule, and only in the named file', () => assert.deepEqual(rules('allowed-hex').sort(), ['insecure-context:src/foreign.ts:2', 'raw-hex:src/other.ts:1']));
test('randomUUID without a guard', () => assert.deepEqual(rules('bad-secure'), ['insecure-context:src/id.ts:1']));
test('text-wrap balance with nowrap', () => assert.deepEqual(rules('bad-balance'), ['balance-nowrap:src/app.css:1']));
