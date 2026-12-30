// Blocks used on more than one page: the invoice with the drawn bar, the price chart, the day's three prices,
// and the tables by weight, bar, coin and making charge.
import { KS, STAMP, T, TOLA, TROY, date, fmt, kName, shortDate, url, withK } from './core.mjs';
import { pieceSvg } from './piece.mjs';
import { chartStats, chartSvg } from './chart.mjs';

const last = d => d && (d.slots.ev || d.slots.pm || d.slots.am);
export const pieceLabel = (L, g, k) => T(L, `سبيكة ${fmt(g, g % 1 ? 2 : 0)} غرام عيار ${k} بجانب عملة درهم`, `A ${fmt(g, g % 1 ? 2 : 0)} gram ${k}K bar beside a one-dirham coin`);

export function makeBlocks(ctx, ui) {
  const { raw, retail, chg, table, sec, tiles } = ui;

  const invoice = (L, { k = 21, g = 10, mc = 10, h = true } = {}) => {
    const row = (id, t, v, cls = '') => `<tr${cls ? ` class="${cls}"` : ''}><th scope="row">${t}</th><td id="${id}">${v}</td></tr>`;
    return `<section class="scale google-anno-skip" id="uae-quick-calc"><h2 class="google-anno-skip">${h ? T(L, 'كم ستدفع في المحل؟', 'What will you pay in the shop?') : T(L, 'أدخل أرقام المحل', 'Enter the shop’s numbers')}</h2>
<p>${T(L, 'غيّر الوزن وشاهد حجم القطعة بجانب عملة الدرهم.', 'Change the weight and see the size of the piece beside a one-dirham coin.')}</p>
<div class="scale-form"><div class="piece" id="q-piece">${pieceSvg(g, k, pieceLabel(L, g, k))}</div>
<fieldset><legend>${T(L, 'العيار', 'Karat')}</legend><div class="pick">${withK(k).map(x => `<label><input type="radio" name="q-k" value="${x}"${x === k ? ' checked' : ''}><span>${x}</span></label>`).join('')}</div></fieldset>
<fieldset><label class="lab" for="q-g">${T(L, 'الوزن بالغرام', 'Weight in grams')}</label><div class="grams"><input type="range" id="q-r" min="0" max="100" value="${Math.round(Math.log10(g) / 3 * 100)}" style="--v:${Math.round(Math.log10(g) / 3 * 100)}%" aria-label="${T(L, 'الوزن', 'Weight')}"><span class="numf"><input id="q-g" inputmode="decimal" value="${g}" autocomplete="off"></span></div></fieldset>
<fieldset><label class="lab" for="q-m">${T(L, 'المصنعية بالدرهم لكل غرام', 'Making charge, dirhams per gram')}</label><div class="grams"><input type="range" id="q-mr" min="0" max="60" value="${mc}" style="--v:${Math.round(mc / 60 * 100)}%" aria-label="${T(L, 'المصنعية', 'Making charge')}"><span class="numf"><input id="q-m" inputmode="decimal" value="${mc}" autocomplete="off"></span></div></fieldset>
<fieldset><legend>${T(L, 'الضريبة', 'VAT')}</legend><div class="pick"><label><input type="radio" name="q-v" value="5" checked><span>${T(L, '5% للمشغولات', '5% for jewellery')}</span></label><label><input type="radio" name="q-v" value="0"><span>${T(L, '0% لسبائك 24', '0% for 24K bars')}</span></label></div></fieldset></div>
<div class="bill google-anno-skip"><table><caption class="vh">${T(L, 'الفاتورة التقديرية', 'Estimated invoice')}</caption><tbody>
${row('q-gold', `${T(L, 'الذهب', 'Gold')}<small id="q-gold-n">${fmt(g, 0)} ${T(L, 'غرام', 'g')} × ${retail(k)}</small>`, retail(k, g))}
${row('q-make', T(L, 'المصنعية', 'Making charge'), fmt(mc * g))}
${row('q-vat', T(L, 'ضريبة القيمة المضافة', 'VAT'), retail(k, g, { mc, pct: -95 }))}
${row('q-total', T(L, 'الإجمالي بالدرهم', 'Total in dirhams'), retail(k, g, { mc, pct: 5 }), 'total')}
${row('q-per', T(L, 'الغرام عليك بـ', 'Cost per gram'), retail(k, 1, { mc, pct: 5 }))}
</tbody></table><p>${T(L, 'السعر من مجموعة دبي للذهب (DGJG). رقم المصنعية مثال، فاكتب رقم المحل. نسبة الصفر للذهب بنقاء 99% فأكثر المتداول كسبائك.', 'The gram price comes from the Dubai Jewellery Group (DGJG). The making charge is an example, so type the shop’s. The zero rate is for gold of 99% purity or more traded as bullion.')}</p></div></section>`;
  };

  // Raw gold, one reading a day. The live price closes the line.
  const series = k => {
    const pts = ctx.year.map(r => [r.day, r.v * k / 24]);
    if (ctx.g24) { if (pts.length && pts[pts.length - 1][0] === ctx.today) pts.pop(); pts.push([ctx.today, ctx.g24 * k / 24]); }
    return pts;
  };
  const since = (pts, days) => { const from = new Date(Date.parse(ctx.today) - days * 864e5).toISOString().slice(0, 10); return pts.filter(p => p[0] >= from); };

  const chart = (L, k = 21) => {
    const all = series(k), pts = since(all, 30);
    if (pts.length < 5) return '';
    const s = chartStats(pts), y = chartStats(all), cur = s.last[1], pos = Math.round((cur - s.lo) / (s.hi - s.lo || 1) * 100), gap = (cur / y.hi - 1) * 100;
    const start = all[0][0], vals = [], map = new Map(all.map(p => [p[0], p[1] * 24 / k]));
    for (let t = Date.parse(start); t <= Date.parse(ctx.today); t += 864e5) { const v = map.get(new Date(t).toISOString().slice(0, 10)); vals.push(v ? +v.toFixed(1) : 0); }
    const more = cur >= s.avg;
    return sec(T(L, 'هل سعر الذهب مرتفع أم منخفض هذه الأيام؟', 'Is gold expensive or cheap right now?'), `
<p>${T(L, `غرام عيار ${k} الخام اليوم ${more ? 'أعلى' : 'أقل'} من متوسط آخر 30 يوماً بـ${fmt(Math.abs(cur - s.avg))} درهم. وأعلى سعر سجّلناه خلال سنة كان ${fmt(y.hi)} درهم يوم ${date(L, y.hiDay)}، والسعر الآن ${gap < -0.05 ? `أقل منه بـ${fmt(Math.abs(gap), 1)}%` : 'عند هذا المستوى'}.`, `Raw ${k}K gold is ${fmt(Math.abs(cur - s.avg))} dirhams a gram ${more ? 'above' : 'below'} its 30-day average today. The highest price we recorded in a year was ${fmt(y.hi)} on ${date(L, y.hiDay)}, and today’s price is ${gap < -0.05 ? `${fmt(Math.abs(gap), 1)}% below it` : 'at that level'}.`)}</p>
<div class="c-pick"><span data-range>${[[30, T(L, '30 يوماً', '30 days')], [180, T(L, '6 شهور', '6 months')], [366, T(L, 'سنة', '1 year')]].map(([d, t], i) => `<button type="button" data-d="${d}" aria-pressed="${!i}">${t}</button>`).join('')}</span><span data-karat>${withK(k).map(x => `<button type="button" data-k="${x}" aria-pressed="${x === k}">${kName(L, x)}</button>`).join('')}</span></div>
<p class="c-read" id="c-read" aria-live="polite">${T(L, 'اليوم', 'Today')}: <b>${fmt(cur)}</b> ${T(L, 'درهم للغرام الخام', 'dirhams a gram, raw')}</p>
<div class="chart" id="chart">${chartSvg(pts, { label: T(L, `حركة سعر عيار ${k} الخام خلال 30 يوماً`, `Raw ${k}K gold over 30 days`), day: d => shortDate(L, d) })}</div>
<script type="application/json" id="series">${JSON.stringify({ s: start, v: vals })}</script>
<div class="range" id="range"><div class="range-bar" style="--end:${T(L, 'left', 'right')}"><i style="inset-inline-start:${pos}%"></i></div><div><span>${T(L, 'أقل سعر', 'Lowest')}<b>${fmt(s.lo)}</b>${shortDate(L, s.loDay)}</span><span style="text-align:end">${T(L, 'أعلى سعر', 'Highest')}<b>${fmt(s.hi)}</b>${shortDate(L, s.hiDay)}</span></div></div>
<p class="note">${T(L, 'سعر الذهب الخام مرة كل يوم، والأيام الناقصة لا نقدّرها. ', 'One raw gold reading a day; missing days are left out, not estimated. ')}<a href="${url(L, 'history')}">${T(L, 'أرشيف الأسعار يوماً بيوم', 'Price archive, day by day')}</a></p>`, { id: 'trend' });
  };

  // Morning, afternoon and evening: the shop price changes a few times a day.
  // The three slot columns are TODAY's and the last column is the previous day's. Without a date on the
  // first slot column a reader takes the row as one day: on 30 Dec 2026 a 21K row reading 380.75, 380.00
  // and 380.75 was read as 29 December's, and the 6.50 gap against that day's 386.50 headline looked like
  // the archive had rewritten history. The date now sits on the first slot column the way it sits on the
  // last. Numbers are untouched; this is the header only.
  const slots = L => {
    const days = ctx.hist.days || [];
    if (days.length < 2 || !ctx.shop) return '';
    const cur = days[days.length - 1], before = days[days.length - 2], v = (s, k) => s && s['k' + k] > 0 ? s['k' + k].toFixed(2) : '—';
    return sec(T(L, 'سعر محلات دبي صباحاً وظهراً ومساءً', 'Dubai shop price: morning, afternoon, evening'), `<div class="tbl-wrap"><table class="tbl google-anno-skip" data-slot-day="${cur.day}"><thead><tr><th scope="col">${T(L, 'العيار', 'Karat')}</th><th scope="col">${shortDate(L, cur.day)}<br><small>${T(L, 'صباحاً', 'Morning')}</small></th><th scope="col">${T(L, 'ظهراً', 'Afternoon')}</th><th scope="col">${T(L, 'مساءً', 'Evening')}</th><th scope="col">${shortDate(L, before.day)}</th></tr></thead><tbody>${KS.map(k => `<tr><th scope="row">${kName(L, k)}</th>${['am', 'pm', 'ev'].map(s => `<td><bdi data-slot="${s}" data-slot-k="${k}">${v(cur.slots[s], k)}</bdi></td>`).join('')}<td>${v(last(before), k)}</td></tr>`).join('')}</tbody></table></div><p class="note">${T(L, `أسعار ${shortDate(L, cur.day)} بالدرهم للغرام. كل عمود هو آخر سعر معلن قرأناه في تلك الفترة بتوقيت دبي.`, `Prices for ${shortDate(L, cur.day)}, dirhams per gram. Each column is the last published price we read in that part of the day, Dubai time.`)}</p>`);
  };

  const lastDays = (L, n = 10) => {
    const shopDays = new Map((ctx.hist.days || []).map(d => [d.day, last(d)]));
    return ctx.year.filter(r => r.day < ctx.today).slice(-n).reverse().map(r => {
      const s = shopDays.get(r.day);
      return [shortDate(L, r.day), s ? s.k21.toFixed(2) : '—', ...KS.map(k => fmt(r.v * k / 24))];
    });
  };

  const weights = (L, k, ws = [1, 2, 4, 5, 8, 10, 20, 50, 100, TOLA, TROY]) => table(
    [T(L, 'الوزن', 'Weight'), T(L, 'ذهب خام', 'Raw gold'), T(L, 'محلات دبي', 'Dubai shops'), T(L, 'بالمصنعية والضريبة', 'With making and VAT')],
    ws.map(w => [w === TOLA ? T(L, 'تولة <small>11.66 غرام</small>', 'Tola <small>11.66 g</small>') : w === TROY ? T(L, 'أونصة <small>31.1 غرام</small>', 'Ounce <small>31.1 g</small>') : T(L, `${w} غرام`, `${w} g`), raw(k, w), retail(k, w), retail(k, w, { mc: 10, pct: 5 })]),
    { cap: T(L, `سعر عيار ${k} حسب الوزن بالدرهم`, `${k}K price by weight in dirhams`), note: T(L, 'بالدرهم. العمود الأخير مثال بمصنعية 10 دراهم للغرام وضريبة 5%.', 'In dirhams. The last column is an example with 10 dirhams a gram for making and 5% VAT.') });

  const making = L => table([T(L, 'المصنعية للغرام', 'Making per gram'), ...[5, 10, 20, 30].map(m => T(L, `${m} درهم`, `${m} AED`))],
    [21, 22, 18].map(k => [kName(L, k), ...[5, 10, 20, 30].map(m => retail(k, 1, { mc: m, pct: 5 }))]),
    { cap: T(L, 'سعر الغرام بالمصنعية والضريبة', 'Price per gram with making charge and VAT'), note: T(L, 'سعر الغرام النهائي بالدرهم شاملاً ضريبة 5%. اسأل المحل عن مصنعيته، فهي تختلف من قطعة لأخرى.', 'Final price per gram in dirhams, including 5% VAT. Ask the shop for its making charge; it differs from piece to piece.') });

  const used = L => table([T(L, 'العيار', 'Karat'), T(L, 'تشتريه جديداً', 'Buying new'), T(L, 'قيمة الذهب عند البيع', 'Gold value when you sell'), T(L, 'بعد خصم 3%', 'After a 3% cut'), T(L, 'بعد خصم 7%', 'After a 7% cut')],
    [21, 22, 18, 24].map(k => [kName(L, k), retail(k), raw(k), raw(k, 1, { pct: -3 }), raw(k, 1, { pct: -7 })]),
    { cap: T(L, 'سعر الذهب المستعمل للغرام', 'Used gold price per gram'), note: T(L, 'بالدرهم للغرام. نسب الخصم أمثلة حسابية، وكل محل يحدد خصمه.', 'Dirhams per gram. The cuts are worked examples; each shop sets its own.') });

  const BARS = [1, 2.5, 5, 10, 20, TROY, 50, 100, 116.638, 250, 500, 1000];
  const barName = (L, w) => w === TROY ? T(L, 'أونصة <small>31.1 غرام</small>', '1 ounce <small>31.1 g</small>') : w === 116.638 ? T(L, '10 تولة <small>116.64 غرام</small>', '10 tola <small>116.64 g</small>') : w === 1000 ? T(L, 'كيلو', '1 kilo') : T(L, `${w} غرام`, `${w} g`);
  const bars = (L, ws = BARS) => table([T(L, 'السبيكة', 'Bar'), T(L, 'ذهب خام', 'Raw gold'), T(L, 'بسعر محلات دبي', 'At the Dubai shop rate'), T(L, 'الخام بالدولار', 'Raw, in dollars')],
    ws.map(w => [barName(L, w), raw(24, w), retail(24, w), raw(24, w, { cur: 'usd' })]),
    { cap: T(L, 'أسعار سبائك الذهب عيار 24', '24K gold bar prices'), note: T(L, 'بالدرهم قبل علاوة السبيكة. كلما كبرت السبيكة قلّت العلاوة على الغرام.', 'In dirhams, before the bar’s premium. The bigger the bar, the smaller the premium per gram.') });

  const COINS = [[8, 21, 'جنيه ذهب <small>8 غرام عيار 21</small>', 'Gold pound <small>8 g, 21K</small>'], [4, 21, 'نصف جنيه <small>4 غرام عيار 21</small>', 'Half pound <small>4 g, 21K</small>'], [2, 21, 'ربع جنيه <small>2 غرام عيار 21</small>', 'Quarter pound <small>2 g, 21K</small>'], [8, 22, 'بافان <small>8 غرام عيار 22</small>', 'Pavan <small>8 g, 22K</small>'], [7.98, 22, 'جنيه أو ليرة إنجليزي <small>7.98 غرام عيار 22</small>', 'British sovereign <small>7.98 g, 22K</small>'], [3.99, 22, 'نصف إنجليزي <small>3.99 غرام عيار 22</small>', 'Half sovereign <small>3.99 g, 22K</small>'], [7.216, 22, 'ليرة رشادي <small>7.216 غرام عيار 22</small>', 'Reshad gold lira <small>7.216 g, 22K</small>'], [3.608, 22, 'نصف ليرة رشادي <small>3.608 غرام عيار 22</small>', 'Half Reshad lira <small>3.608 g, 22K</small>']];
  const coins = (L, rows = COINS) => table([T(L, 'العملة', 'Coin'), T(L, 'القيمة الخام', 'Raw value'), T(L, 'بسعر محلات دبي', 'At the Dubai shop rate'), T(L, 'مع ضريبة 5%', 'With 5% VAT')],
    rows.map(([w, k, a, e]) => [T(L, a, e), raw(k, w), retail(k, w), retail(k, w, { pct: 5 })]),
    { cap: T(L, 'أسعار العملات الذهبية', 'Gold coin prices'), note: T(L, 'بالدرهم قبل علاوة المحل.', 'In dirhams, before the shop’s premium.') });

  const cards = L => tiles(KS.map(k => [url(L, `gold-${k}k`), T(L, `سعر عيار ${k} بالتفصيل`, `${k}K price in detail`), T(L, `كل الأوزان، ختم ${STAMP[k]}`, `Every weight, stamp ${STAMP[k]}`)]));
  const share = L => `<div class="share"><button type="button" class="btn main" data-share>${T(L, 'شارك سعر اليوم', 'Share today’s price')}</button><a class="btn" href="${url(L, 'price-alerts')}">${T(L, 'نبّهني عند سعر معيّن', 'Alert me at a price')}</a></div>`;
  return { invoice, chart, slots, lastDays, weights, making, used, bars, coins, cards, share, series, since, last, chg };
}
