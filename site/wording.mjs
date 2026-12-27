// The two freshness sentences under a price: one for the shop price, one for raw gold. Used by the build, the edge
// function and the browser, so no Node or browser APIs here. Times are Dubai times.
const clock = (L, ms) => new Intl.DateTimeFormat(L === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
const day = ms => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
const when = (L, ms, now) => day(ms) === day(now) ? clock(L, ms) : new Intl.DateTimeFormat(L === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'long' }).format(new Date(ms)) + (L === 'en' ? ', ' : '، ') + clock(L, ms);

// state: live | delayed | stale
export function shopNote(L, state, ms, now = Date.now()) {
  if (!Number.isFinite(ms)) return L === 'en' ? 'Dubai shop price: time unknown.' : 'سعر محلات دبي: وقت القراءة غير معروف.';
  const t = when(L, ms, now);
  if (state === 'stale') return L === 'en' ? `Dubai shop price: last saved reading, ${t}.` : `سعر محلات دبي: آخر قراءة محفوظة ${t}.`;
  return L === 'en' ? `Dubai shop price read from DGJG at ${t}.` : `سعر محلات دبي من مجموعة دبي للذهب (DGJG)، آخر قراءة ${t}.`;
}

// state: LIVE | DELAYED | STALE | CLOSED | UNAVAILABLE (price-state.mjs)
export function rawNote(L, state, at, now = Date.now()) {
  const ms = typeof at === 'number' ? at : Date.parse(at || '');
  if (state === 'UNAVAILABLE' || !Number.isFinite(ms)) return L === 'en' ? 'Raw gold: no quote right now.' : 'الذهب الخام: لا يوجد سعر الآن.';
  if (state === 'CLOSED') return L === 'en' ? 'The world gold market is closed for the weekend and opens early on Monday.' : 'السوق العالمي مغلق في عطلة الأسبوع ويفتح فجر الاثنين.';
  if (state === 'STALE') return L === 'en' ? `Raw gold: last saved quote, ${when(L, ms, now)}.` : `الذهب الخام: آخر سعر محفوظ ${when(L, ms, now)}.`;
  return L === 'en' ? `Raw gold updated at ${when(L, ms, now)}.` : `الذهب الخام محدَّث ${when(L, ms, now)}.`;
}
