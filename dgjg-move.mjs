// The day's move of the Dubai shop price (DGJG), worded once for the build, the edge function and the browser.
// No Node or browser APIs here: build.mjs also inlines this file into app.js, so every name is prefixed.
// A "days" list is [[day, k24, k22, k21, k18], …], oldest first: the last DGJG price this site read on each day.
export const DGJG_KS = [24, 22, 21, 18];
const dgjgLocal = ms => new Date(ms + 4 * 3600000);   // the UAE has no daylight saving

// The day a price belongs to. Before 9:00 the page still carries the previous evening's price.
export function dgjgDay(ms) { return dgjgLocal(ms - (dgjgLocal(ms).getUTCHours() < 9 ? 86400000 : 0)).toISOString().slice(0, 10); }
export function dgjgSlotOf(ms) { const h = dgjgLocal(ms).getUTCHours(); return h < 9 ? null : h < 13 ? 'am' : h < 18 ? 'pm' : 'ev'; }
export function dgjgStamp(ms) { return Number.isFinite(ms) ? dgjgLocal(ms).toISOString().slice(0, 16).replace('T', ' ') : '—'; }

// The last archived price before the day the current price belongs to, or null. A gap of more than four days
// (a long closure, or reads we missed) is not "the previous day", so nothing is compared across it.
export function dgjgPrev(days, ms) {
  const day = dgjgDay(ms), row = (days || []).filter(d => d[0] < day).pop();
  if (!row || Date.parse(day) - Date.parse(row[0]) > 4 * 86400000) return null;
  return { day: row[0], karats: Object.fromEntries(DGJG_KS.map((k, i) => [k, Number(row[i + 1])])) };
}

// How the list travels in the page. No quotes in it: the edge function reads attributes without decoding entities.
export const dgjgPack = days => (days || []).map(d => d.join(',')).join(';');
export const dgjgUnpack = s => String(s || '').split(';').map(d => d.split(',')).filter(d => /^\d{4}-\d\d-\d\d$/.test(d[0]));

const dgjgF = v => v.toFixed(2);
const dgjgDate = (day, en) => new Intl.DateTimeFormat(en ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(day + 'T00:00:00Z'));

// {dir, text} for one karat's change, or null without a previous price.
export function dgjgChange(now, prev, k) {
  const a = Number(now && now[k]), b = Number(prev && prev.karats[k]);
  if (!(a > 0 && b > 0)) return null;
  const d = +(a - b).toFixed(2), dir = d > 0 ? 'up' : d < 0 ? 'dn' : 'fl';
  return { d, dir, text: (dir === 'up' ? '▲ ' : dir === 'dn' ? '▼ ' : '● ') + dgjgF(Math.abs(d)) };
}

// One sentence under the page title: is gold up or down today, and by how much. Null without both prices.
export function dgjgSentence(lang, now, prev, ms, k) {
  const c = dgjgChange(now, prev, k);
  if (!c) return null;
  const en = lang === 'en', day = dgjgDay(ms), today = dgjgLocal(ms).toISOString().slice(0, 10) === day, p = dgjgF(Number(now[k])), d = dgjgF(Math.abs(c.d));
  const yesterday = Date.parse(day) - Date.parse(prev.day) === 86400000;
  if (en) {
    const than = today && yesterday ? 'yesterday' : dgjgDate(prev.day, true);
    if (!today) return `Latest Dubai shop price (${dgjgDate(day, true)}): ${k}K at AED ${p} per gram, ` + (c.dir === 'fl' ? `the same as on ${than}.` : `AED ${d} ${c.dir === 'up' ? 'more' : 'less'} than on ${than}.`);
    return c.dir === 'fl' ? `The Dubai shop price has not changed since ${than}: ${k}K is AED ${p} per gram.`
      : `Gold is ${c.dir === 'up' ? 'up' : 'down'} in the UAE today: ${k}K is AED ${p} per gram in Dubai shops, AED ${d} ${c.dir === 'up' ? 'more' : 'less'} than ${than}.`;
  }
  const than = today && yesterday ? 'أمس' : 'يوم ' + dgjgDate(prev.day, false);
  const cmp = c.dir === 'fl' ? `بنفس سعر ${than}` : `${c.dir === 'up' ? 'أعلى' : 'أقل'} من ${than} بـ${d} درهم`;
  if (today && c.dir === 'fl') return `لم يتغير سعر محلات دبي المعلن عن ${than}: غرام عيار ${k} بـ${p} درهم.`;
  if (!today) return `آخر سعر معلن في محلات دبي (${dgjgDate(day, false)}): غرام عيار ${k} بـ${p} درهم، ${cmp}.`;
  return `أسعار الذهب ${c.dir === 'up' ? 'مرتفعة' : 'منخفضة'} اليوم في الإمارات: غرام عيار ${k} بـ${p} درهم في محلات دبي، ${cmp}.`;
}

// Freshness line of the DGJG block. state: live | delayed | stale
export function dgjgState(lang, state, ms) {
  const s = dgjgStamp(ms);
  if (lang === 'en') return (state === 'live' ? 'State: current · read ' : state === 'delayed' ? 'State: delayed · last read ' : 'State: last saved read · ') + s + ' (Dubai)';
  return (state === 'live' ? 'الحالة: حديثة · قُرئت ' : state === 'delayed' ? 'الحالة: متأخرة · آخر قراءة ' : 'الحالة: آخر قراءة محفوظة · ') + s + ' (دبي)';
}

// A shop-price cell: (gram price + making) × (1 + tax %) × weight. attr(name) reads a data attribute.
export function dgjgCell(attr, karats) {
  const g = Number(karats && karats[attr('data-retail-cell')]);
  if (!(g > 0)) return null;
  const v = (g + Number(attr('data-retail-mc') || 0)) * (1 + Number(attr('data-retail-pct') || 0) / 100) * Number(attr('data-retail-w') || 1);
  return v > 0 ? new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) : null;
}
