import assert from 'node:assert/strict';
import { buildCard } from '../ksa-price-card.mjs';

const closed = 'آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع، وهذا آخر سعر مرجعي';
const prices = {24:449.62,22:412.15,21:393.42,18:337.22};
const sourceAt = '2026-12-13T04:15:01.039Z';
// A quote stamped inside today's Riyadh date, whenever this suite runs: 00:30 Riyadh today.
// Riyadh is a fixed UTC+3, so this is always in the past and always today.
const RIYADH_TODAY_TS = Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh'}).format(new Date()) + 'T00:30:00+03:00');
function stub({status='CLOSED', fetchedAt='2026-12-13T04:15:01.994Z', omit=0, source=sourceAt, ladder=prices, xau=3729.28, quoteTs=RIYADH_TODAY_TS}={}) {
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
stub();
const card = await buildCard();
assert.deepEqual(card.prices, prices);
assert.equal(card.sourceAt, sourceAt);
assert.ok(card.text.includes(closed));
assert.match(card.text,/وقت تحديث بيانات الموقع:.*7:15 ص/);
assert.match(card.text,/لا يمكن تأكيد حداثته/);
assert.doesNotMatch(card.text,/وقت المصدر:|1:00 ص/);
stub({status:'LIVE', fetchedAt:'invalid'});
const open = await buildCard();
assert.doesNotMatch(open.text,/آخر إغلاق|وقت تحديث بيانات الموقع/);
assert.match(open.text,/لا يمكن تأكيد حداثته/);
stub({omit:18}); await assert.rejects(buildCard(),/missing 18K/);
stub({source:''}); await assert.rejects(buildCard(),/missing source time/);
stub({ladder:{...prices,22:425}}); await assert.rejects(buildCard(),/does not reconcile.*22K/);
stub({xau:4000}); await assert.rejects(buildCard(),/does not reconcile.*24K/);
// The date gate: a card headed "today" may only carry numbers dated today in Riyadh.
// 13 Dec 2026: the market shut since Friday 22:00Z, so the newest quote was dated 12 Dec.
const yesterday = RIYADH_TODAY_TS - 24*3600e3;
stub({quoteTs: yesterday});
await assert.rejects(buildCard(), /newest Saudi quote is dated .*not today.*refusing to post a day-old price/);
stub({quoteTs: null});
await assert.rejects(buildCard(), /carries no timestamp/);
stub({quoteTs: Date.now() + 3600e3});
await assert.rejects(buildCard(), /in the future/);
stub({source: new Date(yesterday).toISOString()});
await assert.rejects(buildCard(), /Saudi page snapshot is dated .*not today.*day-old card/);
stub();
const stillGood = await buildCard();
assert.ok(stillGood.text.includes(closed));
console.log('KSA card: session/refresh labels, date gate and original price guards passed; no sends.');
