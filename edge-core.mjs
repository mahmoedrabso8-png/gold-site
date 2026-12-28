// Shared by the build and the edge function: one formatter and one snippet template, so a page refilled at
// request time reads exactly like a page that was just built. No Node or browser APIs here.
export const AED = 3.6725;
export const TROY = 31.1035;
const KS = [24, 22, 21, 18, 14];

export const num = (v, d = 2) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

export const dayText = (lang, at) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'long', year: 'numeric' }).format(at);

// Returns null when a number the template needs is missing: a snippet is never published with a gap in it.
export function fillDesc(tpl, { lang, at, g24, shop }) {
  let ok = true;
  // {d} = the day, {r21} = raw 21K gram, {s21} = Dubai shop 21K gram, {s21x8} = 8 grams of it
  const out = String(tpl).replace(/\{(?:(d)|([rs])(\d\d)(?:x([\d.]+))?)\}/g, (_, d, kind, karat, w) => {
    if (d) return dayText(lang, at);
    const k = Number(karat);
    const v = (!KS.includes(k) ? 0 : kind === 'r' ? g24 * k / 24 : Number(shop && shop[k])) * Number(w || 1);
    if (!(v > 0)) { ok = false; return ''; }
    return num(v);
  });
  return ok ? out : null;
}

// The text of one <span data-p> cell, or null for a cell the edge must leave alone (silver, other currencies).
export function cellText(attr, g24) {
  if (attr('data-m')) return null;
  const cur = attr('data-cur') || 'aed';
  if (cur !== 'aed' && cur !== 'usd') return null;
  let v = (g24 * Number(attr('data-k') || 24) / 24 + Number(attr('data-mc') || 0)) * (1 + Number(attr('data-pct') || 0) / 100) * Number(attr('data-w') || 1);
  if (cur === 'usd') v /= AED;
  if (!Number.isFinite(v) || v <= 0) return null;
  const d = attr('data-d');
  return num(v, d != null ? Number(d) : v >= 100000 ? 0 : 2);
}
