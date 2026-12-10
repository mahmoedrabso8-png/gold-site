// /api/gold — سعر XAU/USD لجلب الصفحة نفسه (same-origin، بدون CORS)
// Swissquote هو المصدر الأساسي، وgold-api.com احتياطي. لا مفتاح ولا تخزين.
// الرد: {price, updatedAt, source, fetchedAt} أو 502 مع سبب الفشل.

const SWISSQUOTE = 'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD';
const GOLD_API = 'https://api.gold-api.com/price/XAU';

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': 'no-store, max-age=0',
};

async function fromSwissquote(timeout) {
  const r = await fetch(SWISSQUOTE, {
    signal: AbortSignal.timeout(timeout),
    headers: { 'User-Agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)' },
  });
  if (!r.ok) throw new Error('swissquote HTTP ' + r.status);
  const d = await r.json();
  const row = Array.isArray(d) ? d[0] : null;
  const p = row && Array.isArray(row.spreadProfilePrices) ? row.spreadProfilePrices[0] : null;
  const bid = +((p && p.bid) || 0);
  const ask = +((p && p.ask) || 0);
  if (!(bid > 500 && ask > 500 && ask >= bid)) throw new Error('swissquote bad quote');
  return { price: +(((bid + ask) / 2).toFixed(3)), source: 'swissquote', updatedAt: new Date().toISOString() };
}

async function fromGoldApi(timeout) {
  const r = await fetch(GOLD_API, { signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error('gold-api HTTP ' + r.status);
  const d = await r.json();
  if (!(d.price > 500)) throw new Error('gold-api bad price');
  return { price: +d.price, source: 'gold-api', updatedAt: d.updatedAt || new Date().toISOString() };
}

export async function onRequestGet() {
  const errors = [];
  for (const fn of [fromSwissquote, fromGoldApi]) {
    try {
      const q = await fn(8000);
      return new Response(JSON.stringify({ ...q, fetchedAt: new Date().toISOString() }), { headers: HEADERS });
    } catch (e) {
      errors.push(String((e && e.message) || e));
    }
  }
  return new Response(JSON.stringify({ error: 'no gold source', detail: errors }), { status: 502, headers: HEADERS });
}
