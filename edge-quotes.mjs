// Gold quote and DGJG price for Pages Functions, shared through the Cloudflare cache so that traffic to
// the site does not become traffic to the sources.
import { fetchDgjg } from './retail-source.mjs';

const SWISSQUOTE = 'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD';
const GOLD_API = 'https://api.gold-api.com/price/XAU';
const KEY = 'https://edge-cache.maelumatii.internal/v1/';

async function fromSwissquote(timeout) {
  const r = await fetch(SWISSQUOTE, { signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)' } });
  if (!r.ok) throw new Error('swissquote HTTP ' + r.status);
  const d = await r.json();
  const p = Array.isArray(d) && d[0] && Array.isArray(d[0].spreadProfilePrices) ? d[0].spreadProfilePrices[0] : null;
  const bid = Number(p && p.bid), ask = Number(p && p.ask);
  if (!(bid > 500 && ask >= bid && ask / bid < 1.02)) throw new Error('swissquote bad quote');
  return { price: +(((bid + ask) / 2).toFixed(3)), source: 'swissquote', updatedAt: new Date().toISOString() };
}

async function fromGoldApi(timeout) {
  const r = await fetch(GOLD_API, { signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error('gold-api HTTP ' + r.status);
  const d = await r.json();
  if (!(d.price > 500)) throw new Error('gold-api bad price');
  return { price: +d.price, source: 'gold-api', updatedAt: d.updatedAt || new Date().toISOString() };
}

async function read(name, maxAgeMs) {
  try {
    const hit = await caches.default.match(KEY + name);
    if (!hit) return null;
    const v = await hit.json();
    return Date.now() - v.storedAt <= maxAgeMs ? v : null;
  } catch { return null; }
}

async function store(name, body, seconds) {
  const v = { body, storedAt: Date.now() };
  try { await caches.default.put(KEY + name, new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` } })); } catch { /* the cache is an optimisation */ }
  return body;
}

async function loadGold(timeout) {
  const errors = [];
  for (const fn of [fromSwissquote, fromGoldApi]) {
    try { return await store('xau', await fn(timeout), 300); } catch (e) { errors.push(String((e && e.message) || e)); }
  }
  throw new Error(errors.join(' | '));
}

// Up to a minute old: as is. Up to four: as is, refreshed behind the response. Older: fetched now.
export async function goldQuote(context, timeout = 8000) {
  const hit = await read('xau', 4 * 60000);
  if (hit) {
    if (Date.now() - hit.storedAt > 60000) context.waitUntil(loadGold(8000).catch(() => {}));
    return hit.body;
  }
  return loadGold(timeout);
}

// The page never waits for the shop price: it uses the last read under 30 minutes and renews it behind.
export async function shopPrice(context) {
  const hit = await read('dgjg', 30 * 60000);
  if (!hit || Date.now() - hit.storedAt > 4 * 60000) {
    context.waitUntil(fetchDgjg({ timeout: 9000 }).then(d => store('dgjg', { karats: d.karats, readAt: d.readAt }, 1800)).catch(() => {}));
  }
  return hit ? hit.body : null;
}
