// /api/retail — DGJG suggested retail price, same-origin for the page.
// Undocumented WordPress admin-ajax POST returning HTML; cached for a few minutes.
// Falls back to the last good value with its own timestamp instead of passing off a stale price as current.
const DGJG_URL = 'https://dubaicityofgold.com/wp-admin/admin-ajax.php';
const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': 'public, max-age=60, s-maxage=240',
};
const TTL_MS = 4 * 60 * 1000;
let cache = null;

function parse(html) {
  const karats = {};
  const re = /sortd-gold-type">\s*(\d{1,2})K Gold[\s\S]{0,200}?sortd-gold-value">\s*AED\s*([\d.,]+)/g;
  let m;
  while ((m = re.exec(html))) {
    const k = Number(m[1]);
    const v = Number(m[2].replace(/,/g, ''));
    if (k >= 10 && k <= 24 && v > 0) karats[k] = v;
  }
  return karats;
}

export async function onRequestGet() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return new Response(JSON.stringify({ ...cache.body, stale: false, cached: true }), { headers: HEADERS });
  }
  try {
    const date = new Date().toISOString().slice(0, 10);
    const r = await fetch(DGJG_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'user-agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)',
        referer: 'https://dubaicityofgold.com/',
      },
      body: 'action=sortd_gold_price&date=' + date,
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) throw new Error('dgjg HTTP ' + r.status);
    const j = await r.json();
    if (!j || j.success !== true || typeof j.data !== 'string') throw new Error('dgjg bad payload');
    const karats = parse(j.data);
    if (!(karats[24] > 0)) throw new Error('dgjg no 24K row');
    const body = { karats, readAt: new Date().toISOString(), source: 'DGJG (dubaicityofgold.com)' };
    cache = { at: Date.now(), body };
    return new Response(JSON.stringify({ ...body, stale: false }), { headers: HEADERS });
  } catch (e) {
    if (cache) {
      return new Response(JSON.stringify({ ...cache.body, stale: true, cached: true, error: String(e && e.message || e) }), { headers: HEADERS });
    }
    return new Response(JSON.stringify({ error: 'dgjg unavailable', detail: String(e && e.message || e) }), {
      status: 502,
      headers: { ...HEADERS, 'cache-control': 'no-store' },
    });
  }
}
