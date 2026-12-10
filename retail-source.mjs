// DGJG suggested retail price (Dubai Jewellery Group), read from dubaicityofgold.com.
// The source is an undocumented WordPress admin-ajax POST that returns HTML fragments.
// We parse the 24/22/21/18/14 karat rows and never derive karats from pure-metal maths:
// DGJG's own ratios are 0.8877 (21K) and 0.9257 (22K), and its prices reflect those.
export const DGJG_URL = 'https://dubaicityofgold.com/wp-admin/admin-ajax.php';
export const DGJG_SOURCE = 'DGJG (dubaicityofgold.com)';

export function parseDgjg(html) {
  const karats = {};
  const re = /sortd-gold-type">\s*(\d{1,2})K Gold[\s\S]{0,200}?sortd-gold-value">\s*AED\s*([\d.,]+)/g;
  let m;
  while ((m = re.exec(html))) {
    const k = Number(m[1]);
    const v = Number(m[2].replace(/,/g, ''));
    if (k >= 10 && k <= 24 && v > 0) karats[k] = v;
  }
  const note = /Updated\s+([^<]{1,40})/i.exec(html);
  return { karats, sourceNote: note ? 'Updated ' + note[1].trim() : null };
}

export async function fetchDgjg(opts = {}) {
  const timeout = opts.timeout || 12000;
  const date = opts.date || new Date().toISOString().slice(0, 10);
  const r = await fetch(DGJG_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)',
      referer: 'https://dubaicityofgold.com/',
    },
    body: 'action=sortd_gold_price&date=' + date,
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error('dgjg HTTP ' + r.status);
  const j = await r.json();
  if (!j || j.success !== true || typeof j.data !== 'string') throw new Error('dgjg bad payload');
  const { karats, sourceNote } = parseDgjg(j.data);
  if (!(karats[24] > 0)) throw new Error('dgjg no 24K row');
  if (!(karats[22] > 0 && karats[21] > 0)) throw new Error('dgjg missing karat rows');
  return { karats, sourceNote, readAt: new Date().toISOString(), source: DGJG_SOURCE };
}

// Retail 24K should sit about 1.5% to 3.5% above the raw spot 24K gram price.
export function retailBand(retail24, spot24) {
  if (!(retail24 > 0) || !(spot24 > 0)) return { ratio: null, inBand: false };
  const ratio = retail24 / spot24;
  return { ratio, inBand: ratio >= 1.015 && ratio <= 1.035 };
}
