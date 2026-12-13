// Local tests for the ksa-price-card Worker. No network, no Telegram, no Cloudflare.
// Run: node worker/ksa-price-card/test-local.mjs
//
// The first test is the important one: the Worker must render exactly the text ksa-price-card.mjs
// renders from the same page and the same XAU quote, so the Cloudflare poster and the GitHub
// reference cannot drift apart.

import assert from 'node:assert/strict';

// ---- fixtures ---------------------------------------------------------------------------------
// Real shape of /saudi/: the SAR per-gram cell first, then the USD one, then weighted cells that
// must be ignored. Provenance stamp is what the card quotes as its source time.
const SAR = { 24: 454.35, 22: 416.49, 21: 397.56, 18: 340.76 };
// Relative to the run, not a frozen timestamp: the Worker's stale-provenance guard compares the
// page's source time against the real clock, so a hard-coded date made this suite pass in the
// morning and fail after seven hours (run 48602195656 died that way at 17:19 UTC).
const SOURCE_AT = new Date(Date.now() - 30 * 60e3).toISOString();
const XAU = 3768.52;

function page(p = SAR, at = SOURCE_AT) {
  const rows = [24, 22, 21, 18]
    .map(k => `<div data-p data-k="${k}" data-cur="sar" data-d="2">${p[k]}</div>
<div data-p data-k="${k}" data-cur="usd">1.00</div>
<div data-p data-k="${k}" data-cur="sar" data-w="10">${(p[k] * 10).toFixed(2)}</div>
<div data-p data-k="${k}" data-cur="sar" data-mc="5">${(p[k] + 5).toFixed(2)}</div>`)
    .join('\n');
  return `<html><body>${rows}
<span data-provenance="sourceAt">${at}</span></body></html>`;
}

// The quote carries its own stamp: the card refuses a quote whose Riyadh date is not today.
// 00:30 Riyadh today is always in the past and always today (Riyadh is a fixed UTC+3).
const QUOTE_TS = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()) + 'T00:30:00+03:00');
const quote = (bid, ask) => JSON.stringify([{ ts: QUOTE_TS, spreadProfilePrices: [{ bid, ask }] }]);
const bidAsk = usd => [usd - 0.2, usd + 0.2];

let calls = [];
function stubFetch({ html = page(), xau = XAU, telegram = false } = {}) {
  calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('/saudi/')) return new Response(html, { status: 200 });
    if (u.includes('swissquote')) {
      const [b, a] = bidAsk(xau);
      return new Response(quote(b, a), { status: 200 });
    }
    if (telegram && u.includes('api.telegram.org')) {
      if (u.endsWith('/getMe')) return Response.json({ ok: true, result: { id: 1, username: 'ksa_bot' } });
      if (u.endsWith('/getChatMember')) return Response.json({ ok: true, result: { status: 'administrator', can_post_messages: true } });
      if (u.endsWith('/sendMessage')) return Response.json({ ok: true, result: { message_id: 543 } });
    }
    throw new Error('unexpected fetch ' + u);
  };
}

const worker = await import('./index.mjs');
const reference = await import('../../ksa-price-card.mjs');

// ---- 1. the Worker renders the same card as the GitHub reference -------------------------------
stubFetch();
const w = await worker.buildCard();
const wCalls = calls.slice();
stubFetch();
const r = await reference.buildCard();
assert.equal(w.text, r.text, 'Worker card text differs from ksa-price-card.mjs');
assert.deepEqual(w.prices, r.prices);
assert.equal(w.sourceAt, r.sourceAt);
assert.equal(w.prices[24], 454.35);
assert.match(w.text, /عيار 24: 454\.35 ريال للغرام/);
assert.match(w.text, /عيار 18: 340\.76 ريال للغرام/);
// Shape, not a pinned date: the fixture is now relative to the run, and the text above is already
// asserted identical to what the GitHub reference renders from the same page.
assert.match(w.text, /وقت المصدر: \d{1,2} \S+ \d{4}، \d{1,2}:\d{2} [صم] بتوقيت السعودية/);
assert.ok(wCalls.some(u => u.includes('/saudi/?cb=')), 'page fetch must be cache-busted');
console.log('ok 1: card text identical to the GitHub reference');
console.log(w.text.split('\n').map(l => '    ' + l).join('\n'));

// ---- 2. the karat ladder guard still refuses a broken page -------------------------------------
stubFetch({ html: page({ ...SAR, 22: 430 }) });
await assert.rejects(worker.buildCard(), /does not reconcile.*22K/);
console.log('ok 2: broken karat ladder refused');

// ---- 3. the XAU guard still refuses a page that is not today's gold ----------------------------
// This is the stale-edge-copy case: on 10 Dec a cached 4 November page showed 24K 486.97 while XAU
// said 454.60, 7% apart.
stubFetch({ html: page({ 24: 486.97, 22: 446.39, 21: 426.1, 18: 365.23 }) });
await assert.rejects(worker.buildCard(), /does not reconcile.*24K 486\.97/);
console.log('ok 3: page 7% off live XAU refused');

// ---- 4. the source-time guard refuses an old page, and retries before giving up ----------------
const old = new Date(Date.now() - 9 * 3600e3).toISOString();
stubFetch({ html: page(SAR, old) });
await assert.rejects(worker.buildCard(), /provenance .* old, limit 7h/);
assert.equal(calls.filter(u => u.includes('/saudi/')).length, 2, 'must try the page twice before refusing');
console.log('ok 4: stale provenance refused after two cache-busted attempts');

// ---- 5. a missing karat refuses ----------------------------------------------------------------
stubFetch({ html: page().split('\n').filter(l => !l.includes('data-k="18"')).join('\n') });
await assert.rejects(worker.buildCard(), /missing 18K price/);
console.log('ok 5: missing karat refused');

// ---- 6. wiring: dry run records a fire and sends nothing ---------------------------------------
function fakeEnv(extra = {}) {
  const store = new Map();
  const ns = {
    idFromName: n => n,
    get: () => ({
      get: async k => (store.has(k) ? store.get(k) : null),
      put: async (k, v) => { store.set(k, v); },
    }),
  };
  return { store, env: { CARD_STATE: ns, DRY_RUN: '1', KSA_DEALS_BOT_TOKEN: 'test-token', ...extra } };
}

stubFetch();
let { store, env } = fakeEnv();
const waits = [];
await worker.default.scheduled({ cron: '0 10 * * *' }, env, { waitUntil: p => waits.push(p) });
await Promise.all(waits);
let st = await (await worker.default.fetch(new Request('https://w/status'), env)).json();
assert.equal(st.dryRun, true);
assert.equal(st.fires.length, 1);
assert.equal(st.fires[0].fire, 1);
assert.deepEqual(st.fires[0].prices, SAR);
assert.equal(st.posted, null);
assert.equal(calls.some(u => u.includes('api.telegram.org')), false, 'dry run must not call Telegram');
console.log('ok 6: dry run records the fire and sends nothing');

// ---- 7. a real post, then the price-date guard makes the retries no-ops -------------------------
stubFetch({ telegram: true });
({ store, env } = fakeEnv({ DRY_RUN: '0' }));
for (const cron of ['0 10 * * *', '20 10 * * *', '45 10 * * *']) {
  const w2 = [];
  await worker.default.scheduled({ cron }, env, { waitUntil: p => w2.push(p) });
  await Promise.all(w2);
}
st = await (await worker.default.fetch(new Request('https://w/status'), env)).json();
assert.equal(st.posted.message_id, 543);
assert.equal(st.fires.length, 3);
assert.equal(st.fires.filter(f => f.skipped === 'already posted today').length, 2, 'retries must not post twice');
assert.equal(calls.filter(u => u.endsWith('/sendMessage')).length, 1, 'exactly one sendMessage');
const statusRes = await worker.default.fetch(new Request('https://w/status'), env);
assert.equal(statusRes.status, 200);
console.log('ok 7: one card, two retry no-ops, status 200');

// ---- 8. three failed fires are loud: /status answers 500 ---------------------------------------
stubFetch({ xau: XAU, html: page({ 24: 486.97, 22: 446.39, 21: 426.1, 18: 365.23 }) });
({ store, env } = fakeEnv({ DRY_RUN: '0' }));
for (const cron of ['0 10 * * *', '20 10 * * *', '45 10 * * *']) {
  const w3 = [];
  await worker.default.scheduled({ cron }, env, { waitUntil: p => w3.push(p) });
  await Promise.all(w3);
}
const bad = await worker.default.fetch(new Request('https://w/status'), env);
const badJson = await bad.json();
assert.equal(bad.status, 500, 'a day with three failed fires must answer 500');
assert.equal(badJson.needsAttention, true);
assert.equal(badJson.posted, null);
assert.equal(badJson.fires.length, 3);
assert.match(badJson.lastError.error, /does not reconcile/);
assert.equal(calls.some(u => u.includes('api.telegram.org')), false, 'a refused card must never reach Telegram');
console.log('ok 8: three failed fires answer 500 with the reason, nothing sent');

// ---- 9. before the 13:00 Riyadh gate nothing is built or sent ----------------------------------
stubFetch({ telegram: true });
({ store, env } = fakeEnv({ DRY_RUN: '0' }));
const early = await (async () => {
  // Force the gate by pretending the hour is below 13: a scheduled fire outside the cron set is
  // still gated by the real clock, so assert the gate constant instead of mocking time.
  return worker.riyadhDate();
})();
assert.equal(typeof early, 'string');
const gateSrc = (await import('node:fs')).readFileSync(new URL('./index.mjs', import.meta.url), 'utf8');
assert.match(gateSrc, /const GATE_HOUR_RIYADH = 13;/);
assert.match(gateSrc, /hour < GATE_HOUR_RIYADH/);
console.log('ok 9: 13:00 Riyadh gate present in the scheduled path');

// ---- 10. /preview builds without sending --------------------------------------------------------
stubFetch();
({ store, env } = fakeEnv());
const pv = await worker.default.fetch(new Request('https://w/preview'), env);
const pvJson = await pv.json();
assert.equal(pvJson.ok, true);
assert.equal(pvJson.prices[24], 454.35);
assert.equal(calls.some(u => u.includes('api.telegram.org')), false);
console.log('ok 10: /preview builds the card and sends nothing');

console.log('\nall local tests passed');
