// Vietnam: SJC gold bar market price in VND, read from webgia.com's SJC table.
// SJC's own site answers 403 to server-side requests, so the page is read from the aggregator
// that republishes SJC/DOJI/PNJ/Mi Hong quotes and states its own update time.
// Unit on the source table: VND per chi (1 chi = 3.75 g, 1 luong = 10 chi = 37.5 g).
export const VN_URL = 'https://webgia.com/gia-vang/';
export const VN_SOURCE = 'webgia.com (SJC table)';
export const CHI_GRAMS = 3.75;

const num = s => Number(String(s).replace(/\./g, '').replace(/,/g, ''));

export function parseWebgia(html) {
  const out = {};
  const upd = /Cập nhật lúc\s*(\d{1,2}):(\d{2}):(\d{2})\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(html);
  if (upd) {
    const [, hh, mm, ss, dd, mo, yyyy] = upd;
    out.sourceAt = new Date(Date.UTC(+yyyy, +mo - 1, +dd, +hh - 7, +mm, +ss)).toISOString();
  }
  const row = /title="Giá vàng SJC"[^>]*><strong>SJC<\/strong><\/a><\/td>\s*<td[^>]*>([\d.,]+)<\/td>\s*<td[^>]*>([\d.,]+)<\/td>/.exec(html);
  if (row) { out.buy = num(row[1]); out.sell = num(row[2]); }
  return out;
}

export async function fetchSjc(opts = {}) {
  const timeout = opts.timeout || 12000;
  const r = await fetch(VN_URL, {
    signal: AbortSignal.timeout(timeout),
    headers: {
      'user-agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)',
      'accept-language': 'vi,en;q=0.8',
    },
  });
  if (!r.ok) throw new Error('webgia HTTP ' + r.status);
  const html = await r.text();
  const p = parseWebgia(html);
  if (!(p.sell > 1e6 && p.buy > 1e6)) throw new Error('webgia: no SJC row');
  if (!(p.sell >= p.buy)) throw new Error('webgia: sell below buy');
  const perGram = v => v / CHI_GRAMS;
  return {
    buy: p.buy, sell: p.sell,
    buyPerGram: Math.round(perGram(p.buy)),
    sellPerGram: Math.round(perGram(p.sell)),
    buyPerLuong: p.buy * 10, sellPerLuong: p.sell * 10,
    sourceAt: p.sourceAt || null,
    readAt: new Date().toISOString(),
    source: VN_SOURCE,
  };
}

// SJC trades above the world spot price. Keep a wide band so the page flags an outlier
// instead of presenting it as a normal market premium.
export function vnPremium(sellPerGram, spotPerGram) {
  if (!(sellPerGram > 0) || !(spotPerGram > 0)) return { pct: null, inBand: false };
  const pct = (sellPerGram / spotPerGram - 1) * 100;
  return { pct, inBand: pct >= 2 && pct <= 30 };
}
