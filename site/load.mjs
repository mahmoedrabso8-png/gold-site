// Prices and history for the build: the live quote (with the last stored one as a fallback), the daily ticks kept in
// the database, silver and exchange rates.
import { fetchXAU, fetchXAG } from '../price-source.mjs';

const TROY = 31.1035;
const AED = 3.6725;
const SB_URL = 'https://kmvadxkjehxfxpeveekg.supabase.co';
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_kWJE1YujD-0VdmAOET0dVw_xOUNu2d1';

// ── Data ──────────────────────────────────────────────────────
async function getJSON(url, opts = {}) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(url + ' → ' + r.status);
  return r.status === 201 || r.status === 204 ? null : r.json();
}
const sbHeaders = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };

// A tick only belongs in the history if the quote it carries is fresh. Two ways a stale price got written
// under a new fetched_at: the source sometimes serves a cached quote, and the DB fallback serves the last
// stored one. That is how a 13 December quote (440.6073, sourceAt 2026-12-13T23:22:36Z) landed inside the
// 15 December row and gave it a high above its own open, and how 13 December itself came out flat all day.
// A failed or stale fetch must leave a gap in the data, never invent a day.
const QUOTE_MAX_AGE_MS = 10 * 60 * 1000;
let priceHistoryWritten = false;

export async function loadPrice() {
  try {
    const q = await fetchXAU();
    // quoteAt: the timestamp the source itself stamps on this quote (Swissquote payload `ts`), i.e. the time of
    // the price these karat numbers come from. sourceAt is the moment we fetched it; they are not the same thing.
    const d = { price: q.usd, updatedAt: q.sourceAt, source: q.source, quoteAt: q.quoteAt || null };
    if (!(d.price > 500)) throw new Error('bad price');
    const g24 = d.price * AED / TROY;
    if (process.env.WRITE_DB === '1') {
      const quoteTs = Date.parse(d.quoteAt || d.updatedAt || '');
      const quoteAgeMs = Number.isFinite(quoteTs) ? Date.now() - quoteTs : Infinity;
      if (!Number.isFinite(quoteAgeMs) || quoteAgeMs > QUOTE_MAX_AGE_MS) {
        console.warn(`price history: write skipped, quote is ${Number.isFinite(quoteAgeMs) ? Math.round(quoteAgeMs / 60000) + ' min' : 'undated'} old (sourceAt ${d.updatedAt || 'none'})`);
      } else if (priceHistoryWritten) {
        console.warn('price history: write skipped, one tick per run is enough');
      } else {
      priceHistoryWritten = true;
      const saved=await fetch(SB_URL + '/rest/v1/gold_prices', {
        method: 'POST', headers: { ...sbHeaders, Prefer: 'return=minimal' },
        body: JSON.stringify({ currency: 'AED', price_24k: +g24.toFixed(4), price_22k: +(g24 * 22 / 24).toFixed(4),
          price_21k: +(g24 * 21 / 24).toFixed(4), price_18k: +(g24 * 18 / 24).toFixed(4), price_troy: +(g24 * TROY).toFixed(4),
          raw_json: { priceUSD: d.price, usdToAed: AED, source: 'build', sourceAt: d.updatedAt || null, quoteAt: d.quoteAt || null } })
      }).catch(e=>{console.warn('Price history write failed:',e.message);return null;});
      if(saved&&!saved.ok)console.warn('Price history write returned HTTP',saved.status);
      }
    }
    return { g24, usd: d.price, at: d.updatedAt || null, sourceAt: d.updatedAt || null, quoteAt: d.quoteAt || null, fetchedAt: new Date().toISOString(), storedAt: null };
  } catch (e) {
    console.warn('live price failed:', e.message);
    try {
      const [row] = await getJSON(SB_URL + '/rest/v1/gold_prices?order=fetched_at.desc&limit=1&select=fetched_at,price_24k,raw_json', { headers: sbHeaders });
      if (row) {
        // A saved quote is a fallback, never today's price: refuse one that is older than a long market closure.
        const at = row.raw_json?.sourceAt || row.fetched_at;
        const age = Date.now() - Date.parse(at);
        if (!Number.isFinite(age) || age > 72 * 3600000) { console.warn('stored price too old to publish:', at); return { g24: null, usd: null, at: null }; }
        // No tick is written on this path: re-stamping a stored quote under a new fetched_at is what put
        // yesterday's price into today's history row.
        console.warn('price history: serving stored quote, no tick written (live fetch failed)');
        return { g24: +row.price_24k, usd: row.raw_json?.priceUSD ?? null, at, sourceAt: row.raw_json?.sourceAt || null, quoteAt: row.raw_json?.quoteAt || null, storedAt: row.fetched_at, fetchedAt: new Date().toISOString() };
      }
    } catch (e2) { console.warn('db fallback failed:', e2.message); }
    return { g24: null, at: null };
  }
}

const dubaiDay = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });

export async function loadDaily() {
  // Bucketed by the QUOTE's own time, not by our fetch time, and rows whose quote was already stale when
  // we stored it are dropped. 14 Dec: a 13 Dec quote re-stamped with a fresh fetched_at landed in the
  // 15 Dec row and gave it a high of 440.6073 on a day that opened at 432.8422, and 36% of that day's
  // ticks were stale. The gold_daily view in supabase.sql still buckets on fetched_at, so the build no
  // longer reads it; the grouping is done here instead, from the raw rows.
  const STALE_MS = 10 * 60 * 1000;
  const from = new Date(Date.now() - 400 * 86400000).toISOString();
  try {
    const all = [];
    for (let off = 0; off < 200000; off += 1000) {
      const part = await getJSON(SB_URL + `/rest/v1/gold_prices?fetched_at=gte.${from}&order=fetched_at.asc&select=fetched_at,price_24k,raw_json&limit=1000&offset=${off}`, { headers: sbHeaders });
      all.push(...part);
      if (part.length < 1000) break;
    }
    const ticks = [];
    for (const r of all) {
      const v = +r.price_24k; if (!(v > 100)) continue;
      const fetched = Date.parse(r.fetched_at); if (!Number.isFinite(fetched)) continue;
      const quote = r.raw_json?.sourceAt ? Date.parse(r.raw_json.sourceAt) : fetched;
      if (!Number.isFinite(quote) || quote < fetched - STALE_MS) continue;   // stored stale, not a tick of that day
      ticks.push({ t: quote, v });
    }
    ticks.sort((a, b) => a.t - b.t);
    // One planted row must not move a day's high or low: drop anything more than 5% off that day's median.
    const byDay = new Map();
    for (const { t, v } of ticks) { const d = dubaiDay(new Date(t).toISOString()); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(v); }
    const median = new Map([...byDay].map(([d, vs]) => [d, vs.slice().sort((x, y) => x - y)[vs.length >> 1]]));
    const map = new Map();
    for (const { t, v } of ticks) {
      const d = dubaiDay(new Date(t).toISOString());
      if (Math.abs(v / median.get(d) - 1) > 0.05) continue;
      const m = map.get(d);
      if (!m) map.set(d, { day: d, open: v, close: v, high: v, low: v, n: 1 });
      else { m.close = v; m.high = Math.max(m.high, v); m.low = Math.min(m.low, v); m.n++; }
    }
    const rows = [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
    console.log('price history:', rows.length, 'days from', ticks.length, 'fresh ticks,', all.length - ticks.length, 'stale rows skipped');
    return rows;
  } catch (e) { console.warn('history failed:', e.message); return []; }
}

export async function loadSilver() {
  try { const q = await fetchXAG(); return q.usd > 1 ? q.usd * AED / TROY : null; }
  catch (e) { console.warn('silver failed:', e.message); return null; }
}

export async function loadFx() {
  try { return (await getJSON('https://open.er-api.com/v6/latest/USD')).rates || {}; }
  catch (e) { console.warn('fx failed:', e.message); return {}; }
}
