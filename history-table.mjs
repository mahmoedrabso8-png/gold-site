// Server-rendered 30-day data table and CSV for country pages. Same dated snapshots as the chart.
import { historySeries, carriedDays, CARRY } from './history-core.mjs';
const KS = [24, 22, 21, 18];
const TXT = {
  en: { h: 'Last 30 days: daily reference prices', cap: (c) => `Daily raw gold reference price per gram in ${c}, by karat`, date: 'Date', k: (k) => `${k}K`, csv: 'Download CSV (30 days)', older: n => `Show the ${n} earlier days`, about: 'About this table', note: 'The table lists every available daily snapshot from the last 30 days. Missing days are left out, not estimated. Reference prices only: no shop premium, making charges or tax.', src: 'Source' },
  ar: { h: 'آخر 30 يوماً: الأسعار المرجعية اليومية', cap: (c) => `السعر المرجعي اليومي للذهب الخام للغرام بالعملة ${c}، حسب العيار`, date: 'التاريخ', k: (k) => `عيار ${k}`, csv: 'تنزيل CSV (30 يوماً)', older: n => `عرض الأيام الأقدم (${n})`, about: 'عن هذا الجدول', note: 'الجدول يضم كل لقطة يومية متاحة في آخر 30 يوماً. الأيام المفقودة لا تُقدَّر بل تُحذف. أسعار مرجعية فقط بدون هامش البائع أو المصنعية أو الضريبة.', src: 'المصدر' },
};
const f2 = v => (v >= 10 ? v.toFixed(2) : v.toFixed(3));
const nf = v => new Intl.NumberFormat('en-US', { minimumFractionDigits: v >= 10 ? 2 : 3, maximumFractionDigits: v >= 10 ? 2 : 3 }).format(v);
export const csvPath = cur => `/assets/history/${cur.toLowerCase()}-30d.csv`;
export function historyCsv(data, cur, asOf) {
  const rows = historySeries(data, cur, 24, '30', asOf), cf = carriedDays(rows);
  return ['date,currency,karat_24_per_gram,karat_22_per_gram,karat_21_per_gram,karat_18_per_gram,carried_forward_market_closed', ...rows.map(p => [p.day, cur, ...KS.map(k => f2(p.value * k / 24)), cf.has(p.day) ? 'yes' : 'no'].join(','))].join('\n') + '\n';
}
const pc = v => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
export function commentaryFor(data, market, L, asOf, karat, live) { return historyCommentary(historySeries(data, market.currency, 24, '30', asOf), market.currency, L, karat, live); }
export function historyCommentary(rows, cur, L, karat, live) {
  if (rows.length < 5) return '';
  const k = karat / 24, last = rows.at(-1), first = rows[0], en = L === 'en';
  const hi = rows.reduce((a, b) => (b.value >= a.value ? b : a)), lo = rows.reduce((a, b) => (b.value <= a.value ? b : a));
  const d7 = new Date(Date.parse(last.day) - 7 * 864e5).toISOString().slice(0, 10);
  const base = rows.filter(r => r.day <= d7).at(-1);
  const v = x => nf(x * k), fromHi = (last.value / hi.value - 1) * 100;
  const w7 = base ? (en ? `Against ${base.day} (7 days earlier) it is ${pc((last.value / base.value - 1) * 100)}. ` : `مقارنة بيوم ${base.day} (قبل 7 أيام): ${pc((last.value / base.value - 1) * 100)}. `) : '';
  const hiTxt = fromHi > -0.005 ? (en ? 'the latest snapshot is the highest of the period' : 'آخر لقطة هي الأعلى في الفترة') : (en ? `the latest is ${Math.abs(fromHi).toFixed(2)}% below the high` : `آخر لقطة أدنى من أعلى سعر بنسبة ${Math.abs(fromHi).toFixed(2)}%`);
  let out = en
    ? `<p><strong>Archive reading, ${last.day}.</strong> In our daily snapshots, ${karat}K raw gold was ${cur} ${v(last.value)} per gram on ${last.day}. ${w7}Since ${first.day} (${rows.length} snapshots) the change is ${pc((last.value / first.value - 1) * 100)}. The period high was ${v(hi.value)} on ${hi.day} (${hiTxt}); the low was ${v(lo.value)} on ${lo.day}.</p>`
    : `<p><strong>قراءة الأرشيف، ${last.day}.</strong> في لقطاتنا اليومية بلغ ذهب عيار ${karat} الخام ${v(last.value)} ${cur} للغرام يوم ${last.day}. ${w7}منذ ${first.day} (${rows.length} لقطة) التغير ${pc((last.value / first.value - 1) * 100)}. أعلى سعر في الفترة ${v(hi.value)} يوم ${hi.day} (${hiTxt}) وأدنى سعر ${v(lo.value)} يوم ${lo.day}.</p>`;
  out += en ? '<p class="note">Computed automatically from the table below when the site is rebuilt. Our own arithmetic on raw-gold snapshots, not shop prices, a forecast or advice.</p>' : '<p class="note">حساب آلي من الجدول أدناه عند كل تحديث للموقع. حساباتنا نحن على لقطات الذهب الخام، وليست أسعار محلات ولا توقعاً ولا نصيحة.</p>';
  if (live && live.v > 0) {
    const a = live.v * k, b = last.value * k, d = (a / b - 1) * 100, t = live.at ? String(live.at).slice(0, 16).replace('T', ' ') + ' UTC' : '';
    out += en
      ? `<p class="note"><strong>Why this table can differ from the price at the top of the page:</strong> the top price is a Swissquote XAU/USD quote (${t}) converted with the open.er-api.com rate, while each table row is a single daily snapshot (XAU and same-day FX, one per date). When this page was built, ${karat}K was ${nf(a)} at the top and ${nf(b)} in the ${last.day} row (${pc(d)}). The gap comes from source and time, not from shop margins.</p>`
      : `<p class="note"><strong>لماذا قد يختلف الجدول عن السعر أعلى الصفحة:</strong> السعر في أعلى الصفحة سعر الذهب من Swissquote (${t}) محوّلاً بسعر open.er-api.com، أما كل صف في الجدول فلقطة يومية واحدة (سعر الذهب وسعر الصرف في اليوم نفسه). عند بناء الصفحة كان عيار ${karat}: ${nf(a)} أعلى الصفحة و${nf(b)} في صف ${last.day} (${pc(d)}). سبب الفرق اختلاف المصدر والوقت، وليس هوامش المحلات.</p>`;
  }
  return `<div class="history-commentary">${out}</div>`;
}
export function historyTable30(data, market, L, asOf, karat = 24, live = null, noComm = false) {
  const t = TXT[L], cur = market.currency, rows = historySeries(data, cur, 24, '30', asOf);
  if (rows.length < 2) return '';
  const cf = carriedDays(rows), trs = rows.slice().reverse().map(p => `<tr><td dir="ltr">${p.day}${cf.has(p.day) ? ` <small class="carry-tag">(${CARRY[L].tag})</small>` : ''}</td>${KS.map(k => `<td class="n" dir="ltr">${nf(p.value * k / 24)}</td>`).join('')}</tr>`);
  // Four prices fit a phone's width while they stay under eight characters; longer currencies keep the card layout.
  // Ten days are open and the older ones fold, so a phone reader is not six screens away from the rest of the page.
  const tight = nf(Math.max(...rows.map(p => p.value))).length <= 8, OPEN = 10;
  const table = (cap, body) => `<div class="table-wrap"><table class="data-table${tight ? ' tight google-anno-skip' : ''}"><caption>${cap}</caption><thead><tr><th scope="col">${t.date}</th>${KS.map(k => `<th scope="col">${t.k(k)}</th>`).join('')}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
  return `<div class="history-table30"><h3>${t.h}</h3>${noComm ? '' : historyCommentary(rows, cur, L, karat, live)}${table(t.cap(cur), trs.slice(0, OPEN))}${trs.length > OPEN ? `<details class="faq"><summary>${t.older(trs.length - OPEN)}</summary>${table(t.cap(cur), trs.slice(OPEN))}</details>` : ''}<p class="note"><a href="${csvPath(cur)}" download>${t.csv}</a></p><details class="faq"><summary>${t.about}</summary><p>${t.note} ${CARRY[L].note}</p></details></div>`;
}
