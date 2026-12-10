// /api/vn-sjc — SJC gold bar market price in VND, same-origin for the Vietnam page.
// Source: webgia.com SJC table (SJC's own site blocks server-side requests). Cached a few minutes.
const VN_URL = 'https://webgia.com/gia-vang/';
const CHI_GRAMS = 3.75;
const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': 'public, max-age=60, s-maxage=240',
};
const TTL_MS = 4 * 60 * 1000;
let cache = null;
const num = s => Number(String(s).replace(/\./g, '').replace(/,/g, ''));

export async function onRequestGet() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return new Response(JSON.stringify({ ...cache.body, stale: false, cached: true }), { headers: HEADERS });
  }
  try {
    const r = await fetch(VN_URL, {
      signal: AbortSignal.timeout(9000),
      headers: { 'user-agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)', 'accept-language': 'vi,en;q=0.8' },
    });
    if (!r.ok) throw new Error('webgia HTTP ' + r.status);
    const html = await r.text();
    const upd = /Cập nhật lúc\s*(\d{1,2}):(\d{2}):(\d{2})\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(html);
    let sourceAt = null;
    if (upd) sourceAt = new Date(Date.UTC(+upd[6], +upd[5] - 1, +upd[4], +upd[1] - 7, +upd[2], +upd[3])).toISOString();
    const row = /title="Giá vàng SJC"[^>]*><strong>SJC<\/strong><\/a><\/td>\s*<td[^>]*>([\d.,]+)<\/td>\s*<td[^>]*>([\d.,]+)<\/td>/.exec(html);
    if (!row) throw new Error('no SJC row');
    const buy = num(row[1]), sell = num(row[2]);
    if (!(sell > 1e6 && buy > 1e6 && sell >= buy)) throw new Error('bad SJC row');
    const body = {
      buy, sell,
      buyPerGram: Math.round(buy / CHI_GRAMS), sellPerGram: Math.round(sell / CHI_GRAMS),
      buyPerLuong: buy * 10, sellPerLuong: sell * 10,
      sourceAt, readAt: new Date().toISOString(), source: 'webgia.com (SJC table)',
    };
    cache = { at: Date.now(), body };
    return new Response(JSON.stringify({ ...body, stale: false }), { headers: HEADERS });
  } catch (e) {
    if (cache) return new Response(JSON.stringify({ ...cache.body, stale: true, cached: true, error: String(e && e.message || e) }), { headers: HEADERS });
    return new Response(JSON.stringify({ error: 'vn sjc unavailable', detail: String(e && e.message || e) }), { status: 502, headers: { ...HEADERS, 'cache-control': 'no-store' } });
  }
}
