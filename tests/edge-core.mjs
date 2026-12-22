// The snippet and cell formatters shared by the build and the edge function, and the DGJG archive rules.
import assert from 'node:assert/strict';
import { cellText, fillDesc } from '../edge-core.mjs';
import { addRead, dgjgDays, dgjgPrevious, dgjgTable, dubaiSlot, withFirst } from '../dgjg-history.mjs';
import { dgjgCell, dgjgChange, dgjgDay, dgjgPack, dgjgPrev, dgjgSentence, dgjgSlotOf, dgjgUnpack } from '../dgjg-move.mjs';

const at = Date.parse('2026-12-22T21:30:00Z');   // already 23 December in Dubai
const attrs = o => n => (n in o ? o[n] : null);
assert.equal(fillDesc('{d}: {r21} / {s21}', { lang: 'en', at, g24: 480, shop: { 21: 430.5 } }), '23 December 2026: 420.00 / 430.50');
assert.equal(fillDesc('{s21}', { lang: 'en', at, g24: 480, shop: null }), null, 'a missing price must not leave a gap');
assert.equal(fillDesc('{s21x8} / {r22x8}', { lang: 'en', at, g24: 480, shop: { 21: 383.75 } }), '3,070.00 / 3,520.00', 'an 8-gram coin');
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

// The day's move: what is compared with what, and how it is worded.
const g = s => Date.parse(s + '+04:00');
assert.equal(dgjgDay(g('2026-12-22T08:59')), '2026-12-21', 'before 9:00 the page still shows the previous evening');
assert.equal(dgjgDay(g('2026-12-22T09:00')), '2026-12-22');
assert.deepEqual(['08:59', '09:00', '13:00', '18:00', '23:59'].map(x => dgjgSlotOf(g('2026-12-22T' + x))), [null, 'am', 'pm', 'ev', 'ev']);
let a = withFirst({ days: [{ day: '2026-12-22', slots: { am: { at: '2026-12-22T05:30:00Z', k24: 433.25, k22: 401.25, k21: 384.75, k18: 329.75 } } }] });
assert.deepEqual(a.days.map(d => d.day), ['2026-12-21', '2026-12-22']);
assert.equal(withFirst(a), a, 'the first price is added once');
const later = { days: [{ day: '2027-01-05', slots: {} }] };
assert.equal(withFirst(later), later, 'only the archive that starts on 22 December gets it');
const days = dgjgDays(a), packed = dgjgPack(days);
assert.equal(packed, '2026-12-21,437,404.75,388,332.5;2026-12-22,433.25,401.25,384.75,329.75');
assert(!/["'&<>]/.test(packed), 'the list must survive an HTML attribute read without decoding');
assert.deepEqual(dgjgUnpack(''), []);
const noon = g('2026-12-22T12:00'), nowK = { 24: 432.25, 22: 400.25, 21: 383.75, 18: 329 }, prev = dgjgPrev(dgjgUnpack(packed), noon);
assert.equal(prev.day, '2026-12-21');
assert.deepEqual(dgjgPrevious(a, noon), prev);
assert.deepEqual(dgjgChange(nowK, prev, 21), { d: -4.25, dir: 'dn', text: '▼ 4.25' });
assert.equal(dgjgChange(nowK, null, 21), null);
assert.equal(dgjgChange({ 21: 388 }, prev, 21).text, '● 0.00');
assert.equal(dgjgSentence('ar', nowK, prev, noon, 21), 'أسعار الذهب منخفضة اليوم في الإمارات: غرام عيار 21 بـ383.75 درهم في محلات دبي، أقل من أمس بـ4.25 درهم.');
assert.equal(dgjgSentence('en', { 22: 406 }, prev, noon, 22), 'Gold is up in the UAE today: 22K is AED 406.00 per gram in Dubai shops, AED 1.25 more than yesterday.');
assert.match(dgjgSentence('ar', { 21: 388 }, prev, noon, 21), /^لم يتغير سعر محلات دبي المعلن عن أمس/);
assert.match(dgjgSentence('en', nowK, dgjgPrev(dgjgUnpack(packed), g('2026-12-23T01:00')), g('2026-12-23T01:00'), 22), /^Latest Dubai shop price \(22 December\)/, 'after midnight the day is named, not called today');
assert.match(dgjgSentence('en', nowK, dgjgPrev(dgjgUnpack(packed), g('2026-12-24T12:00')), g('2026-12-24T12:00'), 22), /22 December\.$/, 'a missed day is not called yesterday');
assert.equal(dgjgPrev(dgjgUnpack(packed), g('2026-12-28T12:00')), null, 'a gap of six days is not compared');
assert.equal(dgjgCell(attrs({ 'data-retail-cell': '21', 'data-retail-w': '10', 'data-retail-mc': '10', 'data-retail-pct': '5' }), nowK), '4,134.38');
assert.equal(dgjgCell(attrs({ 'data-retail-cell': '14' }), nowK), null);
console.log('edge core and DGJG archive tests passed');
