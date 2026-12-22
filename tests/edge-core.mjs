// The snippet and cell formatters shared by the build and the edge function, and the DGJG archive rules.
import assert from 'node:assert/strict';
import { cellText, fillDesc } from '../edge-core.mjs';
import { addRead, dgjgTable, dubaiSlot } from '../dgjg-history.mjs';

const at = Date.parse('2026-12-22T21:30:00Z');   // already 23 December in Dubai
const attrs = o => n => (n in o ? o[n] : null);
assert.equal(fillDesc('{d}: {r21} / {s21}', { lang: 'en', at, g24: 480, shop: { 21: 430.5 } }), '23 December 2026: 420.00 / 430.50');
assert.equal(fillDesc('{s21}', { lang: 'en', at, g24: 480, shop: null }), null, 'a missing price must not leave a gap');
assert.equal(cellText(attrs({ 'data-k': '21' }), 480), '420.00');
assert.equal(cellText(attrs({ 'data-k': '24', 'data-cur': 'usd' }), 3.6725), '1.00');
assert.equal(cellText(attrs({ 'data-k': '21', 'data-w': '10', 'data-mc': '3' }), 480), '4,230.00');
assert.equal(cellText(attrs({ 'data-m': 'ag' }), 480), null);
assert.equal(cellText(attrs({ 'data-k': '24', 'data-cur': 'egp' }), 480), null);

assert.equal(dubaiSlot('2026-12-22T04:48:00Z'), null, '08:48 in Dubai can still be last evening\'s price');
assert.deepEqual(dubaiSlot('2026-12-22T05:30:00Z'), { day: '2026-12-22', slot: 'am' });
assert.deepEqual(dubaiSlot('2026-12-22T19:59:00Z'), { day: '2026-12-22', slot: 'ev' });
const read = (readAt, k) => ({ readAt, karats: { 24: k, 22: k - 32, 21: k - 49, 18: k - 104 } });
let h = { days: [] };
assert.equal(addRead(h, null), h);
assert.equal(addRead(h, read('2026-12-22T04:48:00Z', 437)), h);
h = addRead(h, read('2026-12-22T05:30:00Z', 433.25));
assert.equal(dgjgTable(h, 'ar'), '', 'one reading compares to nothing');
h = addRead(h, read('2026-12-22T10:00:00Z', 435));
assert(dgjgTable(h, 'ar').includes('433.25') && dgjgTable(h, 'en').includes('435.00'));
h = addRead(h, read('2026-12-23T06:00:00Z', 440));
assert.equal(h.days.length, 2);
assert(dgjgTable(h, 'en').includes('22 December'));
console.log('edge core and DGJG archive tests passed');
