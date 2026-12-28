// Shared helpers of the UAE gold site: languages, addresses, numbers, price cells and tables.
// A price in the page is always a "cell": the build writes the number, the edge function rewrites it when the page
// is requested (functions/_middleware.js), and the browser keeps it current (site/app.js). All three read the same
// data attributes, so a new cell only has to be made here.
import { fillDesc } from '../edge-core.mjs';
import { dgjgCell, dgjgChange, dgjgSentence } from '../dgjg-move.mjs';
import { rawNote, shopNote } from './wording.mjs';

export const SITE = 'https://www.maelumatii.com';
export const AED = 3.6725;
export const TROY = 31.1035;
export const TOLA = 11.6638;
export const KS = [24, 22, 21, 18];   // on the board and in every table; 14K has its own page only
export const PURITY = { 24: '99.99%', 22: '91.7%', 21: '87.5%', 18: '75%', 14: '58.5%' };
export const STAMP = { 24: '999', 22: '916', 21: '875', 18: '750', 14: '585' };
export const withK = k => (KS.includes(k) ? KS : [...KS, k]);

export const T = (L, ar, en) => (L === 'en' ? en : ar);
export const url = (L, slug = '') => (L === 'en' ? '/en/' : '/') + (slug ? slug + '/' : '');
export const kName = (L, k) => T(L, `عيار ${k}`, `${k}K`);
export const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const strip = s => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
export const date = (L, iso, o = { day: 'numeric', month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat(T(L, 'ar-EG-u-nu-latn', 'en-GB'), { timeZone: 'UTC', ...o }).format(new Date(String(iso).slice(0, 10) + 'T00:00:00Z'));
export const shortDate = (L, iso) => date(L, iso, { day: 'numeric', month: 'long' });
export const list = (items, tag = 'ul') => `<${tag}>${items.map(x => `<li>${x}</li>`).join('')}</${tag}>`;
export const ext = (u, t) => `<a href="${u}" rel="noopener">${t}</a>`;

export function makeUi(ctx) {
  const { g24, ag, shop, prev, now, fx } = ctx;

  // Raw metal: spot price x karat, optionally with a making charge (mc), a percentage (pct), a weight and a currency.
  const raw = (k = 24, w = 1, { mc = 0, pct = 0, cur = 'aed', d } = {}) => {
    const rate = cur === 'aed' ? 1 : cur === 'usd' ? 1 / AED : fx[cur.toUpperCase()] / AED;
    const v = g24 == null || !rate ? null : (g24 * k / 24 + mc) * (1 + pct / 100) * w * rate;
    const dp = d != null ? d : v >= 100000 ? 0 : 2;
    return `<span data-p data-k="${k}"${w !== 1 ? ` data-w="${w}"` : ''}${mc ? ` data-mc="${mc}"` : ''}${pct ? ` data-pct="${pct}"` : ''}${cur !== 'aed' ? ` data-cur="${cur}"` : ''}${d != null ? ` data-d="${d}"` : ''}>${fmt(v, dp)}</span>`;
  };
  // Dubai shop price (DGJG). Falls back to the raw price when the build has no reading, so a table is never empty.
  const retail = (k = 24, w = 1, { mc = 0, pct = 0 } = {}) => {
    if (!shop || !(shop[k] > 0)) return raw(k, w, { mc, pct });
    const a = { 'data-retail-cell': k, 'data-retail-w': w, 'data-retail-mc': mc, 'data-retail-pct': pct };
    return `<bdi data-retail-cell="${k}"${w !== 1 ? ` data-retail-w="${w}"` : ''}${mc ? ` data-retail-mc="${mc}"` : ''}${pct ? ` data-retail-pct="${pct}"` : ''}>${dgjgCell(n => a[n], shop)}</bdi>`;
  };
  // Silver: f is the fineness (1 for 999, 0.925 for sterling).
  const silver = (f = 1, w = 1, { cur = 'aed' } = {}) => `<span data-p data-m="ag"${f !== 1 ? ` data-f="${f}"` : ''}${w !== 1 ? ` data-w="${w}"` : ''}${cur !== 'aed' ? ` data-cur="${cur}"` : ''}>${fmt(ag == null ? null : ag * f * w / (cur === 'usd' ? AED : 1))}</span>`;

  const chg = k => {
    const c = shop && dgjgChange(shop, prev, k);
    return c ? `<span class="k-chg ${c.dir}" data-k-chg="${k}">${c.text}</span>` : `<span class="k-chg fl" data-k-chg="${k}"></span>`;
  };
  // "Gold is up today ..." — the answer to the question most visitors arrive with.
  const move = (L, k = 21) => {
    const s = shop && dgjgSentence(L, shop, prev, now, k);
    return `<p class="move" data-day-move="${k}">${s || T(L, 'سعر الغرام بالدرهم قبل المصنعية والضريبة.', 'Price per gram in dirhams, before making charges and VAT.')}</p>`;
  };
  const notes = L => `<p class="stamp"><span data-retail-state>${shop ? shopNote(L, ctx.shopState, Date.parse(ctx.shopAt)) : T(L, 'سعر محلات دبي غير متاح الآن', 'The Dubai shop price is not available right now')}</span> <span data-price-state="${ctx.state}">${rawNote(L, ctx.state, ctx.price.sourceAt)}</span> <button type="button" class="link-btn" id="refresh">${T(L, 'حدّث الآن', 'Refresh now')}</button></p>`;
  const retailAttr = shop ? ` data-retail data-state="${ctx.shopState}" data-read-at="${ctx.shopAt}"` : '';

  // The price board. On a phone one unit shows at a time; on a wide screen all of them.
  const board = L => `<div class="units" role="radiogroup" aria-label="${T(L, 'نوع السعر', 'Price type')}">${[['shop', T(L, 'محلات دبي', 'Dubai shops')], ['raw', T(L, 'ذهب خام', 'Raw gold')], ['usd', T(L, 'بالدولار', 'In dollars')]].map(([id, t], i) => `<label><input type="radio" name="unit" value="${id}"${i ? '' : ' checked'}><span>${t}</span></label>`).join('')}</div>
<table class="board google-anno-skip"${retailAttr}><caption class="vh">${T(L, 'سعر غرام الذهب اليوم في الإمارات حسب العيار', 'Gold price per gram in the UAE today, by karat')}</caption>
<thead><tr><th scope="col">${T(L, 'العيار', 'Karat')}</th><th scope="col" class="u-shop">${T(L, 'محلات دبي (درهم)', 'Dubai shops (AED)')}</th><th scope="col" class="u-chg">${T(L, 'عن أمس', 'vs yesterday')}</th><th scope="col" class="u-raw">${T(L, 'الخام (درهم)', 'Raw gold (AED)')}</th><th scope="col" class="u-usd">${T(L, 'الخام (دولار)', 'Raw gold (USD)')}</th></tr></thead>
<tbody>${KS.map(k => `<tr><th scope="row"><a href="${url(L, `gold-${k}k`)}">${kName(L, k)}</a></th><td class="u-shop">${retail(k)}</td><td class="u-chg">${chg(k)}</td><td class="u-raw">${raw(k)}</td><td class="u-usd">${raw(k, 1, { cur: 'usd' })}</td></tr>`).join('')}</tbody></table>`;

  const table = (head, rows, { note = '', cap = '' } = {}) => `<div class="tbl-wrap"><table class="tbl google-anno-skip">${cap ? `<caption class="vh">${cap}</caption>` : ''}<thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>${note ? `<p class="note">${note}</p>` : ''}`;
  const sec = (h, html, { id = '', cls = '' } = {}) => `<section class="sec${cls ? ' ' + cls : ''}"${id ? ` id="${id}"` : ''}>${h ? `<h2 class="google-anno-skip">${h}</h2>` : ''}${html}</section>`;
  const faq = (L, items) => sec(T(L, 'أسئلة شائعة', 'Common questions'), items.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join(''), { cls: 'faq', id: 'faq' });
  const tiles = items => `<ul class="tiles">${items.map(([href, t, d]) => `<li><a href="${href}"><b>${t}</b><span>${d}</span></a></li>`).join('')}</ul>`;
  const sources = (L, day, items) => sec(T(L, 'المصادر', 'Sources'), `<p>${T(L, `راجعناها يوم ${date('ar', day)}.`, `Checked on ${date('en', day)}.`)}</p>${list(items.map(([u, t]) => ext(u, t)))}`, { cls: 'prose src' });

  // A description with today's prices in it. The template travels in data-live, so the edge function refills it.
  const liveDesc = (L, shopTpl, rawTpl, plain) => {
    for (const tpl of [shopTpl, rawTpl]) {
      const desc = fillDesc(tpl, { lang: L, at: now, g24, shop });
      if (desc) return { desc, live: tpl };
    }
    return { desc: plain };
  };
  return { raw, retail, silver, chg, move, notes, board, retailAttr, table, sec, faq, tiles, sources, liveDesc };
}
