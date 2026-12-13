import assert from 'node:assert/strict';
import { buildCard, lastSessionClose } from '../ksa-price-card.mjs';

const closed = 'آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع، وهذا آخر سعر مرجعي';
const prices = {24:449.62,22:412.15,21:393.42,18:337.22};

// Fixed clocks, so the session calendar is exercised the same way every run.
const SUN = Date.parse('2026-12-13T07:45:00Z');   // Sunday morning, market shut since Friday 22:00Z
const TUE = Date.parse('2026-12-15T10:00:00Z');   // Tuesday, market open
const MON_NIGHT = Date.parse('2026-12-14T22:30:00Z'); // Monday, after Monday's close
const FRI_CLOSE = Date.parse('2026-12-11T22:00:00Z');

// The most recent completed session is the last weekday 22:00 UTC close.
assert.equal(lastSessionClose(SUN), FRI_CLOSE);
assert.equal(lastSessionClose(Date.parse('2026-12-14T02:00:00Z')), FRI_CLOSE); // Monday pre-open: still Friday's close
assert.equal(lastSessionClose(Date.parse('2026-12-12T12:00:00Z')), FRI_CLOSE); // Saturday
assert.equal(lastSessionClose(Date.parse('2026-12-11T23:00:00Z')), FRI_CLOSE); // Friday night
assert.equal(lastSessionClose(MON_NIGHT), Date.parse('2026-12-14T22:00:00Z')); // Monday's close has landed

function stub({status='CLOSED', fetchedAt='2026-12-13T04:15:01.994Z', omit=0, source='2026-12-13T04:15:01.039Z', ladder=prices, xau=3729.28, quoteTs=FRI_CLOSE}={}) {
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.endsWith('/saudi/')) return new Response(
      Object.entries(ladder).filter(([k])=>+k!==omit).map(([k,v])=>`<div data-p data-k="${k}" data-cur="sar">${v}</div>`).join('') +
      `<div data-price-state="${status}" role="status">${status==='CLOSED' ? closed+' · 13/12/2026' : 'recent'}</div>` +
      `<span data-provenance="sourceAt">${source}</span><span data-provenance="fetchedAt">${fetchedAt}</span>`);
    if (u.includes('swissquote')) return Response.json([{ts:quoteTs,spreadProfilePrices:[{bid:xau-0.1,ask:xau+0.1}]}]);
    throw Error('unexpected request');
  };
}

// ---- a shut market: the last close is posted, dated, and never as "today" ----
stub();
const card = await buildCard({ now: SUN });
assert.deepEqual(card.prices, prices);
assert.equal(card.sourceAt, '2026-12-13T04:15:01.039Z');
assert.ok(card.text.startsWith('🥇 أسعار الذهب في السعودية — آخر إغلاق'), card.text.split('\n')[0]);
assert.doesNotMatch(card.text, /اليوم/);
assert.ok(card.text.includes(closed));
assert.match(card.text,/آخر جلسة مغلقة: 12 ديسمبر 2026، 1:00 ص بتوقيت السعودية/);
assert.match(card.text,/وقت تحديث بيانات الموقع:.*7:15 ص/);
assert.match(card.text,/لا يمكن تأكيد حداثته/);
assert.doesNotMatch(card.text,/وقت المصدر:/); // the site refresh is never called a quote time

// same shut market, page has no usable refresh stamp and no CLOSED marker
stub({status:'LIVE', fetchedAt:'invalid'});
const shutNoLabels = await buildCard({ now: SUN });
assert.ok(!shutNoLabels.text.includes(closed)); // no page CLOSED marker to copy
assert.doesNotMatch(shutNoLabels.text,/وقت تحديث بيانات الموقع/);
assert.match(shutNoLabels.text,/آخر جلسة مغلقة/);
assert.match(shutNoLabels.text,/لا يمكن تأكيد حداثته/);

// ---- an open market: today's card, no close line ----
stub({status:'LIVE', source:'2026-12-15T09:15:00.000Z', fetchedAt:'2026-12-15T09:15:00.500Z', quoteTs:TUE-60000});
const open = await buildCard({ now: TUE });
assert.ok(open.text.startsWith('🥇 أسعار الذهب في السعودية اليوم'), open.text.split('\n')[0]);
assert.doesNotMatch(open.text,/آخر إغلاق|آخر جلسة مغلقة/);

// ---- the session gate: refuse only real staleness, a missing stamp, or a future stamp ----
stub({quoteTs: FRI_CLOSE - 30*3600e3});           // Thursday's session: older than Friday's close
await assert.rejects(buildCard({ now: SUN }), /older than the last completed session/);
stub({quoteTs: FRI_CLOSE, source:'2026-12-14T21:00:00.000Z'}); // Friday's close is stale once Monday's session closes
await assert.rejects(buildCard({ now: MON_NIGHT }), /older than the last completed session/);
stub({quoteTs: null});
await assert.rejects(buildCard({ now: SUN }), /carries no timestamp/);
stub({quoteTs: SUN + 3600e3});
await assert.rejects(buildCard({ now: SUN }), /in the future/);
stub({source: '2026-12-12T04:15:01.039Z'});        // page not rebuilt today
await assert.rejects(buildCard({ now: SUN }), /not rebuilt today/);

// ---- the original price guards still refuse ----
stub({omit:18}); await assert.rejects(buildCard({ now: SUN }),/missing 18K/);
stub({source:''}); await assert.rejects(buildCard({ now: SUN }),/missing source time/);
stub({ladder:{...prices,22:425}}); await assert.rejects(buildCard({ now: SUN }),/does not reconcile.*22K/);
stub({xau:4000}); await assert.rejects(buildCard({ now: SUN }),/does not reconcile.*24K/);

console.log('KSA card: session/close labels, session gate and original price guards passed; no sends.');
