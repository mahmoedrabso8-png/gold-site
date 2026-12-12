// ═══════════════════════════════════════════════════════════════
//  مصدر سعر الذهب (XAU/USD) — نقطة واحدة لكل الوحدات
//
//  السبب: api.gold-api.com أوقف الاستخدام المفتوح (كل المسارات 404،
//  و/price/XAU يرجّع {"error":"Symbol not found"}) وطلب مفتاح API.
//  المصدر الأساسي الآن Swissquote: أسعار سبوت XAU/USD علنية بدون مفتاح.
//  gold-api.com يبقى احتياطيًا فقط، لو رجع أو لو أضفنا له مفتاحًا.
//
//  القاعدة: لا سعر مخترع. لو فشل كل مصدر نرمي خطأ، والمتصل يعرض
//  آخر سعر محفوظ بتاريخه بدل أن يعرض رقمًا بلا مصدر.
// ═══════════════════════════════════════════════════════════════

const SQ = sym => 'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/' + sym + '/USD';
const GOLD_API = sym => 'https://api.gold-api.com/price/' + sym;

function timestamp(value) {
  const ms = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(ms) && ms > 0 && ms <= 8.64e15 ? new Date(ms).toISOString() : null;
}

export async function fetchMetal(sym = 'XAU', opts = {}) {
  const MIN = sym === 'XAG' ? 5 : 500;
  const timeout = opts.timeout || 12000;
  const errors = [];

  // 1) Swissquote — سبوت XAU/USD علني، بدون مفتاح
  try {
    const r = await fetch(SQ(sym), {
      signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': 'maelumatii-price/1.0 (+https://www.maelumatii.com)' },
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    const row = Array.isArray(d) ? d[0] : null;
    const p = row && Array.isArray(row.spreadProfilePrices) ? row.spreadProfilePrices[0] : null;
    const bid = +((p && p.bid) || 0);
    const ask = +((p && p.ask) || 0);
    if (!(bid > MIN && ask > MIN && ask >= bid)) throw new Error('bad quote ' + bid + '/' + ask);
    const mid = +(((bid + ask) / 2).toFixed(3));
    // responseAt: ساعة المصدر كما وردت في ترويسة الرد — دليل أن الرد نفسه طازج لا من ذاكرة وسيطة.
    // quoteAt: ختم الاقتباس في حمولة المصدر (قد يكون ختم جلسة/يوم، لا سعر لحظي).
    const hdr = r.headers.get('date');
    return {
      usd: mid, bid, ask, source: 'swissquote',
      sourceAt: new Date().toISOString(),
      responseAt: timestamp(hdr),
      quoteAt: timestamp(row?.ts),
    };
  } catch (e) {
    errors.push('swissquote: ' + e.message);
  }

  // 2) gold-api.com — المصدر القديم، احتياطي فقط
  try {
    const r = await fetch(GOLD_API(sym), { signal: AbortSignal.timeout(timeout) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (!(d.price > MIN)) throw new Error('bad price ' + d.price);
    const hdr2 = r.headers.get('date');
    return {
      usd: +d.price, source: 'gold-api',
      sourceAt: d.updatedAt || new Date().toISOString(),
      responseAt: timestamp(hdr2),
      quoteAt: timestamp(d.updatedAt),
    };
  } catch (e) {
    errors.push('gold-api: ' + e.message);
  }

  throw new Error('no ' + sym + ' price source: ' + errors.join(' | '));
}

export const fetchXAU = (opts = {}) => fetchMetal('XAU', opts);
export const fetchXAG = (opts = {}) => fetchMetal('XAG', opts);
