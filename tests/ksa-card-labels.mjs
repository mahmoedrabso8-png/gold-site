import assert from 'node:assert/strict';
import { buildCard } from '../ksa-price-card.mjs';

const closed = 'آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع، وهذا آخر سعر مرجعي';
const prices = {24:449.62,22:412.15,21:393.42,18:337.22};
const sourceAt = '2026-12-13T04:15:01.039Z';
function stub({status='CLOSED', fetchedAt='2026-12-13T04:15:01.994Z', omit=0, source=sourceAt, ladder=prices, xau=3729.28}={}) {
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.endsWith('/saudi/')) return new Response(
      Object.entries(ladder).filter(([k])=>+k!==omit).map(([k,v])=>`<div data-p data-k="${k}" data-cur="sar">${v}</div>`).join('') +
      `<div data-price-state="${status}" role="status">${status==='CLOSED' ? closed+' · 13/12/2026' : 'recent'}</div>` +
      `<span data-provenance="sourceAt">${source}</span><span data-provenance="fetchedAt">${fetchedAt}</span>`);
    if (u.includes('swissquote')) return Response.json([{ts:Date.parse('2026-12-11T22:00:00Z'),spreadProfilePrices:[{bid:xau-0.1,ask:xau+0.1}]}]);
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
console.log('KSA card: session/refresh labels and original price guards passed; no sends.');
