// ══════════════════════════════════════════════════════════════
//  مولّد موقع أسعار الذهب — maelumatii.com
//  التشغيل:  node build.mjs      → يبني الموقع في مجلد dist/
//  يجيب السعر الحالي ويكتبه داخل الـ HTML (عشان جوجل يشوفه)،
//  ويبني أرشيف الأسعار اليومي من قاعدة البيانات.
// ══════════════════════════════════════════════════════════════
import fs from 'node:fs/promises';
import { TRAVEL_SLUGS } from './travel-content.mjs';
import { SEO_SLUGS } from './seo-content.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MARKET_CONFIG, marketTime } from './market-config.mjs';
import { fetchXAU, fetchXAG } from './price-source.mjs';
import { fetchDgjg } from './retail-source.mjs';
import { dgjgDays, recordDgjg } from './dgjg-history.mjs';
import { dgjgPack } from './dgjg-move.mjs';
import { fetchSjc } from './vn-source.mjs';
// Name shown beside the update stamp on a market home page. The stamp must name the market's own
// clock: on 8 Dec the UAE home page printed Cairo time with "بتوقيت القاهرة".
const ZONE_LABEL={'Asia/Dubai':{ar:'الإمارات',en:'UAE'},'Asia/Riyadh':{ar:'السعودية',en:'Saudi Arabia'},'Africa/Cairo':{ar:'القاهرة',en:'Cairo'}};
const zoneLabel=(zone,lang)=>{const z=ZONE_LABEL[zone];if(z)return lang==='en'?z.en:z.ar;return String(zone||'').split('/').pop().replace(/_/g,' ');};
import { pages } from './content.mjs';
import { loadCountryHistory } from './history-data.mjs';
import { historySection } from './history-core.mjs';
import { historyTable30, historyCsv, commentaryFor } from './history-table.mjs';
import { ARTICLES, ARTICLES_EN } from './articles.mjs';
import { fillArticleTokens } from './articles-ar3.mjs';
import { priceState, priceLabel } from './price-state.mjs';

const SITE   = 'https://www.maelumatii.com';
const OUT    = 'dist';
const TROY   = 31.1035;
const AED    = 3.6725;
const SB_URL = 'https://kmvadxkjehxfxpeveekg.supabase.co';
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_kWJE1YujD-0VdmAOET0dVw_xOUNu2d1';
const TODAY  = new Date().toISOString().slice(0, 10);
// Only these pages pass through functions/_middleware.js; everything else is served as a plain file.
// Pages that are only about the UAE besides the home and karat pages: they carry the ar-AE/en-AE alternates too.
const UAE_ONLY = new Set(['used-gold-price', 'gold-bars', 'gold-price-yesterday', 'gold-coin-price', 'uae-gold-markets']);
const EDGE_ROUTES = ['', 'gold-21k/', 'gold-24k/', 'gold-22k/', 'gold-18k/', 'gold-bars/', 'used-gold-price/', 'gold-coin-price/', 'uae-gold-markets/', 'gold-price-yesterday/'].flatMap(x => ['/' + x, '/en/' + x]);
// Cairo (SIL Open Font License), served from the site itself: no render-blocking request to another host.
// The names carry the font's version, so the files can be cached for a year (see _headers).
const FONTS = ['/fonts/cairo-arabic.v531.woff2', '/fonts/cairo-latin.v531.woff2', '/fonts/cairo-latin-ext.v531.woff2'];
const ASSET_V = { js: TODAY, css: TODAY, assist: TODAY };

// ── Data ──────────────────────────────────────────────────────
async function getJSON(url, opts = {}) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(url + ' → ' + r.status);
  return r.status === 201 || r.status === 204 ? null : r.json();
}
const sbHeaders = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };

// A tick only belongs in the history if the quote it carries is fresh. Two ways a stale price got written
// under a new fetched_at: the source sometimes serves a cached quote, and the DB fallback serves the last
// stored one. That is how a 13 December quote (440.6073, sourceAt 2026-12-13T23:22:36Z) landed inside the
// 15 December row and gave it a high above its own open, and how 13 December itself came out flat all day.
// A failed or stale fetch must leave a gap in the data, never invent a day.
const QUOTE_MAX_AGE_MS = 10 * 60 * 1000;
let priceHistoryWritten = false;

async function loadPrice() {
  try {
    const q = await fetchXAU();
    // quoteAt: the timestamp the source itself stamps on this quote (Swissquote payload `ts`), i.e. the time of
    // the price these karat numbers come from. sourceAt is the moment we fetched it; they are not the same thing.
    const d = { price: q.usd, updatedAt: q.sourceAt, source: q.source, quoteAt: q.quoteAt || null };
    if (!(d.price > 500)) throw new Error('bad price');
    const g24 = d.price * AED / TROY;
    if (process.env.WRITE_DB === '1') {
      const quoteTs = Date.parse(d.quoteAt || d.updatedAt || '');
      const quoteAgeMs = Number.isFinite(quoteTs) ? Date.now() - quoteTs : Infinity;
      if (!Number.isFinite(quoteAgeMs) || quoteAgeMs > QUOTE_MAX_AGE_MS) {
        console.warn(`price history: write skipped, quote is ${Number.isFinite(quoteAgeMs) ? Math.round(quoteAgeMs / 60000) + ' min' : 'undated'} old (sourceAt ${d.updatedAt || 'none'})`);
      } else if (priceHistoryWritten) {
        console.warn('price history: write skipped, one tick per run is enough');
      } else {
      priceHistoryWritten = true;
      const saved=await fetch(SB_URL + '/rest/v1/gold_prices', {
        method: 'POST', headers: { ...sbHeaders, Prefer: 'return=minimal' },
        body: JSON.stringify({ currency: 'AED', price_24k: +g24.toFixed(4), price_22k: +(g24 * 22 / 24).toFixed(4),
          price_21k: +(g24 * 21 / 24).toFixed(4), price_18k: +(g24 * 18 / 24).toFixed(4), price_troy: +(g24 * TROY).toFixed(4),
          raw_json: { priceUSD: d.price, usdToAed: AED, source: 'build', sourceAt: d.updatedAt || null, quoteAt: d.quoteAt || null } })
      }).catch(e=>{console.warn('Price history write failed:',e.message);return null;});
      if(saved&&!saved.ok)console.warn('Price history write returned HTTP',saved.status);
      }
    }
    return { g24, usd: d.price, at: d.updatedAt || null, sourceAt: d.updatedAt || null, quoteAt: d.quoteAt || null, fetchedAt: new Date().toISOString(), storedAt: null };
  } catch (e) {
    console.warn('live price failed:', e.message);
    try {
      const [row] = await getJSON(SB_URL + '/rest/v1/gold_prices?order=fetched_at.desc&limit=1&select=fetched_at,price_24k,raw_json', { headers: sbHeaders });
      if (row) {
        // A saved quote is a fallback, never today's price: refuse one that is older than a long market closure.
        const at = row.raw_json?.sourceAt || row.fetched_at;
        const age = Date.now() - Date.parse(at);
        if (!Number.isFinite(age) || age > 72 * 3600000) { console.warn('stored price too old to publish:', at); return { g24: null, usd: null, at: null }; }
        // No tick is written on this path: re-stamping a stored quote under a new fetched_at is what put
        // yesterday's price into today's history row.
        console.warn('price history: serving stored quote, no tick written (live fetch failed)');
        return { g24: +row.price_24k, usd: row.raw_json?.priceUSD ?? null, at, sourceAt: row.raw_json?.sourceAt || null, quoteAt: row.raw_json?.quoteAt || null, storedAt: row.fetched_at, fetchedAt: new Date().toISOString() };
      }
    } catch (e2) { console.warn('db fallback failed:', e2.message); }
    return { g24: null, at: null };
  }
}

const dubaiDay = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });

async function loadDaily() {
  // Bucketed by the QUOTE's own time, not by our fetch time, and rows whose quote was already stale when
  // we stored it are dropped. 14 Dec: a 13 Dec quote re-stamped with a fresh fetched_at landed in the
  // 15 Dec row and gave it a high of 440.6073 on a day that opened at 432.8422, and 36% of that day's
  // ticks were stale. The gold_daily view in supabase.sql still buckets on fetched_at, so the build no
  // longer reads it; the grouping is done here instead, from the raw rows.
  const STALE_MS = 10 * 60 * 1000;
  const from = new Date(Date.now() - 400 * 86400000).toISOString();
  try {
    const all = [];
    for (let off = 0; off < 200000; off += 1000) {
      const part = await getJSON(SB_URL + `/rest/v1/gold_prices?fetched_at=gte.${from}&order=fetched_at.asc&select=fetched_at,price_24k,raw_json&limit=1000&offset=${off}`, { headers: sbHeaders });
      all.push(...part);
      if (part.length < 1000) break;
    }
    const ticks = [];
    for (const r of all) {
      const v = +r.price_24k; if (!(v > 100)) continue;
      const fetched = Date.parse(r.fetched_at); if (!Number.isFinite(fetched)) continue;
      const quote = r.raw_json?.sourceAt ? Date.parse(r.raw_json.sourceAt) : fetched;
      if (!Number.isFinite(quote) || quote < fetched - STALE_MS) continue;   // stored stale, not a tick of that day
      ticks.push({ t: quote, v });
    }
    ticks.sort((a, b) => a.t - b.t);
    // One planted row must not move a day's high or low: drop anything more than 5% off that day's median.
    const byDay = new Map();
    for (const { t, v } of ticks) { const d = dubaiDay(new Date(t).toISOString()); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(v); }
    const median = new Map([...byDay].map(([d, vs]) => [d, vs.slice().sort((x, y) => x - y)[vs.length >> 1]]));
    const map = new Map();
    for (const { t, v } of ticks) {
      const d = dubaiDay(new Date(t).toISOString());
      if (Math.abs(v / median.get(d) - 1) > 0.05) continue;
      const m = map.get(d);
      if (!m) map.set(d, { day: d, open: v, close: v, high: v, low: v, n: 1 });
      else { m.close = v; m.high = Math.max(m.high, v); m.low = Math.min(m.low, v); m.n++; }
    }
    const rows = [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
    console.log('price history:', rows.length, 'days from', ticks.length, 'fresh ticks,', all.length - ticks.length, 'stale rows skipped');
    return rows;
  } catch (e) { console.warn('history failed:', e.message); return []; }
}

// ── Helpers shared with content.mjs ───────────────────────────
export const fmt = (v, d = 2, loc = 'en-US') => v == null || !isFinite(v) ? '—' : new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

function makeCtx(price, daily, extra = {}) {
  const g = price.g24, ag = extra.ag ?? null, fx = extra.fx || {};
  // عملات مربوطة بالدولار بسعر ثابت رسمي؛ غيرها (زي الدينار الكويتي والروبية) من سعر الصرف اليومي
  const PEG = { USD: 1, AED, SAR: 3.75, QAR: 3.64, OMR: 0.3845, BHD: 0.376, JOD: 0.709 };
  const rateOf = c => PEG[c.toUpperCase()] || fx[c.toUpperCase()] || null;
  const conv = (v, cur) => {
    if (v == null || cur === 'aed') return v;
    const r = rateOf(cur);
    return r ? v / AED * r : null;
  };
  const span = (attrs, v, d, loc) => `<span ${attrs}${d != null ? ` data-d="${d}"` : ''}>${fmt(v, d != null ? d : v >= 100000 ? 0 : 2, loc || 'en-US')}</span>`;
  // سعر ذهب قابل للتحديث: الرقم مكتوب في الـ HTML والـ JS بيحدّثه
  // pct: a percentage added on top of the metal value (a tax column), kept live in the browser.
  const P = (k = 24, w = 1, { cur = 'aed', mc = 0, pct = 0, d, loc } = {}) => {
    const v = conv(g == null ? null : (g * k / 24 + mc) * (1 + pct / 100) * w, cur);
    return span(`data-p data-k="${k}"${w !== 1 ? ` data-w="${w}"` : ''}${mc ? ` data-mc="${mc}"` : ''}${pct ? ` data-pct="${pct}"` : ''}${cur !== 'aed' ? ` data-cur="${cur}"` : ''}`, v, d, loc);
  };
  // سعر فضة: f = النقاء (1 = 999، 0.925 = استرليني)
  const S = (f = 1, w = 1, { cur = 'aed', d } = {}) => {
    const v = conv(ag == null ? null : ag * f * w, cur);
    return span(`data-p data-m="ag"${f !== 1 ? ` data-f="${f}"` : ''}${w !== 1 ? ` data-w="${w}"` : ''}${cur !== 'aed' ? ` data-cur="${cur}"` : ''}`, v, d);
  };
  const FX = c => `<span data-fx="${c}">${fx[c] ? fmt(fx[c] / AED, 4) : '—'}</span>`;
  // سعر الدولار بعملة معينة (قابل للتحديث لحظياً): w = عدد الدولارات، i = الاتجاه العكسي (من العملة إلى الدولار)
  const FXD = (c, { w = 1, i = false, d } = {}) => {
    const r = fx[c.toUpperCase()];
    const v = r == null ? null : (i ? w / r : r * w);
    const dd = d != null ? d : (v == null ? 2 : v < 10 ? 4 : v >= 100000 ? 0 : 2);
    return `<span data-fxd="${c.toUpperCase()}"${w !== 1 ? ` data-w="${w}"` : ''}${i ? ' data-i="1"' : ''} data-d="${dd}">${v == null ? '—' : fmt(v, dd)}</span>`;
  };
  const updated = lang => `<span data-upd>${price.sourceAt ? new Date(price.sourceAt).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', timeZone: 'Africa/Cairo' }) : (lang==='en'?'Source time unavailable':'وقت المصدر غير متاح')}</span>`;
  let chg = '';
  if (daily.length >= 2 && g) {
    const baseline=daily.filter(r=>r.day<dubaiDay(new Date())).at(-1);
    const prev=baseline?.close;

    const pct = (g - prev) / prev * 100;
    const dir = pct > 0.005 ? 'up' : pct < -0.005 ? 'dn' : 'fl';
    chg = `<span class="chg ${dir}" data-chg data-base="${prev}" data-base-day="${baseline?.day||''}" title="Stored daily baseline: ${baseline?.day||'unknown'} (Dubai archive), not rolling 24h">${dir === 'up' ? '▲' : dir === 'dn' ? '▼' : '●'} ${Number.isFinite(pct)?Math.abs(pct).toFixed(2):'—'}% · ${baseline?.day||'—'}</span>`;
  } else chg = '<span class="chg fl" data-chg hidden></span>';
  const markets = Object.entries(CNAMES).map(([slug, [ar, en]]) => ({slug, ar, en, currency: (COUNTRIES.find(c => c[2] === en || c[1] === ar) || ['EUR'])[0]}));
  return { markets, price, priceState:priceState(price), priceLabel, g24: g, ag, fx, PEG, rateOf, P, S, FX, FXD, updated, chg, daily, fmt, AED, TROY, SITE, TODAY, url };
}

// ── Layout ────────────────────────────────────────────────────
export const url = (lang, slug) => (lang === 'ar' ? '/' : `/${lang}/`) + (slug ? slug + '/' : '');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const NAV = {
  ar: [['', 'الرئيسية'], ['gold-21k', 'عيار 21'], ['gold-24k', 'عيار 24'], ['gold-22k', 'عيار 22'], ['gold-18k', 'عيار 18'], ['gcc', 'مقارنة الخليج'], ['gold-price-usd', 'السعر العالمي'], ['tahweel-folous', 'تحويل فلوس لمصر'], ['silver', 'الفضة'], ['silver-egypt','الفضة في مصر'], ['silver-saudi','الفضة في السعودية'], ['egp-exchange-rates','العملات مقابل الجنيه'], ['gold-bars', 'السبائك'], ['used-gold-price', 'الذهب المستعمل'], ['gold-coin-price', 'الجنيه الذهب'], ['uae-gold-markets', 'أسعار الإمارات'], ['gold-calculator', 'حاسبة الذهب'], ['gold-dca-calculator', 'الادخار الشهري'], ['gold-bar-calculator', 'حاسبة السبائك'], ['gold-shop-comparison', 'مقارنة العروض'], ['gold-portfolio', 'محفظة الذهب'], ['gold-resale-calculator', 'بيع الذهب'], ['gold-weight-converter', 'الوزن والنقاء'], ['price-alerts', 'تنبيهات السعر'], ['zakat-calculator', 'زكاة الذهب'], ['gold-price-yesterday', 'سعر أمس'], ['gold-forecast', 'توقعات الذهب'], ['articles', 'مقالات'], ['assistant', 'المساعد'], ['history', 'الأرشيف']],
  en: [['', 'Home'], ['gold-rate-today', 'Gold rate today'], ['gold-22k', '22K'], ['gold-24k', '24K'], ['gold-18k', '18K'], ['gold-21k', '21K'], ['gcc', 'Gulf compare'], ['gold-price-usd', 'Gold in USD'], ['silver', 'Silver'], ['silver-egypt','Silver in Egypt'], ['silver-saudi','Silver in Saudi Arabia'], ['egp-exchange-rates','Currencies vs EGP'], ['gold-melt-value-calculator','Melt value'], ['gold-rate-inr', 'In INR'], ['gold-rate-pkr', 'In PKR'], ['gold-bars', 'Gold Bars'], ['used-gold-price', 'Used gold'], ['gold-coin-price', 'Gold coins'], ['uae-gold-markets', 'By emirate'], ['gold-calculator', 'Calculator'], ['gold-dca-calculator', 'Monthly DCA'], ['gold-bar-calculator', 'Bar calculator'], ['gold-shop-comparison', 'Shop quotes'], ['gold-portfolio', 'Portfolio'], ['gold-resale-calculator', 'Resale'], ['gold-weight-converter', 'Weight & purity'], ['price-alerts', 'Price alerts'], ['gold-price-yesterday', 'Last 10 days'], ['zakat-calculator', 'Zakat'], ['articles', 'Articles'], ['assistant', 'Assistant']],
  tr: [['turkiye', 'Gram Altın'], ['turkiye/24-ayar-altin', '24 Ayar'], ['turkiye/22-ayar-altin', '22 Ayar'], ['turkiye/21-ayar-altin', '21 Ayar'], ['turkiye/18-ayar-altin', '18 Ayar']],
  hi: [['sone-ka-bhav', 'सोने का भाव'], ['sone-ka-bhav/24-karat', '24 कैरेट'], ['sone-ka-bhav/22-karat', '22 कैरेट'], ['sone-ka-bhav/18-karat', '18 कैरेट'], ['sone-ka-bhav/21-karat', '21 कैरेट']],
  ur: [['sone-ka-rate', 'سونے کا ریٹ'], ['sone-ka-rate/24-karat', '24 کیرٹ'], ['sone-ka-rate/22-karat', '22 کیرٹ'], ['sone-ka-rate/18-karat', '18 کیرٹ'], ['sone-ka-rate/21-karat', '21 کیرٹ']],
  id: [['harga-emas', 'Harga Emas'], ['harga-emas/24-karat', '24 Karat'], ['harga-emas/22-karat', '22 Karat'], ['harga-emas/18-karat', '18 Karat'], ['harga-emas/21-karat', '21 Karat']],
  bn: [['sonar-dam', 'সোনার দাম'], ['sonar-dam/24-karat', '২৪ ক্যারেট'], ['sonar-dam/22-karat', '২২ ক্যারেট'], ['sonar-dam/18-karat', '১৮ ক্যারেট'], ['sonar-dam/21-karat', '২১ ক্যারেট']],
  tl: [['presyo-ng-ginto', 'Presyo ng Ginto'], ['presyo-ng-ginto/24-karat', '24 Karat'], ['presyo-ng-ginto/22-karat', '22 Karat'], ['presyo-ng-ginto/21-karat', '21 Karat'], ['presyo-ng-ginto/18-karat', '18 Karat']],
  ms: [['harga-emas', 'Harga Emas'], ['harga-emas/24-karat', 'Emas 999'], ['harga-emas/22-karat', 'Emas 916'], ['harga-emas/21-karat', 'Emas 875'], ['harga-emas/18-karat', 'Emas 750']],
  de: [['goldpreis', 'Startseite'], ['goldpreis/gold-999', '999 (24 Karat)'], ['goldpreis/gold-750', '750 (18 Karat)'], ['goldpreis/gold-585', '585 (14 Karat)'], ['goldpreis/gold-333', '333 (8 Karat)']],
  es: [['precio-del-oro', 'Inicio'], ['precio-del-oro/quilates-24', '24 quilates'], ['precio-del-oro/quilates-22', '22 quilates'], ['precio-del-oro/quilates-18', '18 quilates'], ['precio-del-oro/quilates-14', '14 quilates']],
  fr: [['cours-de-l-or', 'Accueil']],
  pt: [['cotacao-do-ouro', 'Início']],
  ja: [['kinka', 'ホーム']],
  ko: [['geumsise', '홈']]
};

// قوائم اللغات وخرائط التنقل بين اللغات وبين صفحات الذهب والدولار
const LANGS = [['ar', 'العربية'], ['en', 'English'], ['tr', 'Türkçe'], ['hi', 'हिन्दी'], ['ur', 'اردو'], ['id', 'Indonesia'], ['bn', 'বাংলা'], ['tl', 'Filipino'], ['ms', 'Melayu'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français'], ['pt', 'Português'], ['ja', '日本語'], ['ko', '한국어']];
const LANG_HOME = { ar: '', en: '', tr: 'turkiye', hi: 'sone-ka-bhav', ur: 'sone-ka-rate', id: 'harga-emas', bn: 'sonar-dam', tl: 'presyo-ng-ginto', ms: 'harga-emas', de: 'goldpreis', es: 'precio-del-oro', fr: 'cours-de-l-or', pt: 'cotacao-do-ouro', ja: 'kinka', ko: 'geumsise' };
// دول لها صفحات عربية (غير enOnly) + الرئيسية للإمارات
const AR_CTRIES = new Set(['saudi', 'kuwait', 'qatar', 'oman', 'bahrain', 'egypt', 'iraq', 'jordan', 'morocco', 'algeria', 'lebanon', 'tunisia', 'libya', 'yemen']);
// دولة كل لغة تجريبية: [slug الدولة, slug الصفحة في اللغة]
const PILOT_CTRY = { tr: ['turkey', 'turkiye'], hi: ['india', 'sone-ka-bhav'], ur: ['pakistan', 'sone-ka-rate'], id: ['indonesia', 'harga-emas'], bn: ['bangladesh', 'sonar-dam'], tl: ['philippines', 'presyo-ng-ginto'], ms: ['malaysia', 'harga-emas'], de: ['germany', 'goldpreis'], es: ['spain', 'precio-del-oro'], fr: ['france', 'cours-de-l-or'], pt: ['brazil', 'cotacao-do-ouro'], ja: ['japan', 'kinka'] };
const CNAMES = { uae: ['الإمارات', 'UAE'], saudi: ['السعودية', 'Saudi Arabia'], kuwait: ['الكويت', 'Kuwait'], qatar: ['قطر', 'Qatar'], oman: ['عُمان', 'Oman'], bahrain: ['البحرين', 'Bahrain'], egypt: ['مصر', 'Egypt'], india: ['الهند', 'India'], pakistan: ['باكستان', 'Pakistan'], bangladesh: ['بنجلاديش', 'Bangladesh'], turkey: ['تركيا', 'Turkey'], usa: ['أمريكا', 'USA'], uk: ['بريطانيا', 'UK'], canada: ['كندا', 'Canada'], australia: ['أستراليا', 'Australia'], philippines: ['الفلبين', 'Philippines'], malaysia: ['ماليزيا', 'Malaysia'], nepal: ['نيبال', 'Nepal'], southafrica: ['جنوب أفريقيا', 'South Africa'], iraq: ['العراق', 'Iraq'], jordan: ['الأردن', 'Jordan'], morocco: ['المغرب', 'Morocco'], algeria: ['الجزائر', 'Algeria'], indonesia: ['إندونيسيا', 'Indonesia'], thailand: ['تايلاند', 'Thailand'], vietnam: ['فيتنام', 'Vietnam'], singapore: ['سنغافورة', 'Singapore'], srilanka: ['سريلانكا', 'Sri Lanka'], germany: ['ألمانيا', 'Germany'], japan: ['اليابان', 'Japan'], switzerland: ['سويسرا', 'Switzerland'], nigeria: ['نيجيريا', 'Nigeria'], ghana: ['غانا', 'Ghana'], kenya: ['كينيا', 'Kenya'], mexico: ['المكسيك', 'Mexico'], brazil: ['البرازيل', 'Brazil'], china: ['الصين', 'China'], france: ['فرنسا', 'France'], italy: ['إيطاليا', 'Italy'], spain: ['إسبانيا', 'Spain'], lebanon: ['لبنان', 'Lebanon'], tunisia: ['تونس', 'Tunisia'], libya: ['ليبيا', 'Libya'], yemen: ['اليمن', 'Yemen'] };

// Keep meta descriptions inside what search results show (about 155 characters), cut at a clause boundary.
function trimDesc(d){d=String(d||'');if(d.length<=158)return d;let c=d.slice(0,158);const i=Math.max(c.lastIndexOf('،'),c.lastIndexOf(','),c.lastIndexOf(':'),c.lastIndexOf(' —'),c.lastIndexOf('. '));c=(i>90?c.slice(0,i):c.slice(0,c.lastIndexOf(' '))).replace(/[\s،,:—-]+$/,'');return c+'.';}

// قائمة الدول اللي فوق
const COUNTRIES = [['AED', 'الإمارات', 'UAE'], ['SAR', 'السعودية', 'Saudi Arabia'], ['KWD', 'الكويت', 'Kuwait'], ['QAR', 'قطر', 'Qatar'], ['OMR', 'عُمان', 'Oman'], ['BHD', 'البحرين', 'Bahrain'], ['EGP', 'مصر', 'Egypt'], ['INR', 'الهند', 'India'], ['PKR', 'باكستان', 'Pakistan'], ['BDT', 'بنجلاديش', 'Bangladesh'], ['TRY', 'تركيا', 'Turkey'], ['USD', 'أمريكا', 'USA'], ['GBP', 'بريطانيا', 'UK'], ['CAD', 'كندا', 'Canada'], ['AUD', 'أستراليا', 'Australia'], ['PHP', 'الفلبين', 'Philippines'], ['MYR', 'ماليزيا', 'Malaysia'], ['NPR', 'نيبال', 'Nepal'], ['ZAR', 'جنوب أفريقيا', 'South Africa'], ['IQD', 'العراق', 'Iraq'], ['JOD', 'الأردن', 'Jordan'], ['MAD', 'المغرب', 'Morocco'], ['DZD', 'الجزائر', 'Algeria'], ['IDR', 'إندونيسيا', 'Indonesia'], ['THB', 'تايلاند', 'Thailand'], ['VND', 'فيتنام', 'Vietnam'], ['SGD', 'سنغافورة', 'Singapore'], ['LKR', 'سريلانكا', 'Sri Lanka'], ['EUR', 'ألمانيا', 'Germany'], ['JPY', 'اليابان', 'Japan'], ['CHF', 'سويسرا', 'Switzerland'], ['NGN', 'نيجيريا', 'Nigeria'], ['GHS', 'غانا', 'Ghana'], ['KES', 'كينيا', 'Kenya'], ['MXN', 'المكسيك', 'Mexico'], ['BRL', 'البرازيل', 'Brazil'], ['CNY', 'الصين', 'China'], ['LBP', 'لبنان', 'Lebanon'], ['TND', 'تونس', 'Tunisia'], ['LYD', 'ليبيا', 'Libya'], ['YER', 'اليمن', 'Yemen']];
// نعلّم كلمة "درهم" و"AED" في النص عشان تتغير لعملة الدولة المختارة
// (ما عدا جوه القوائم والسكريبتات، وجملة سعر الربط "3.6725 درهم للدولار")
function markCur(html) {
  let skip = 0;
  return html.split(/(<[^>]+>)/).map(t => {
    if (t.startsWith('<')) {
      if (/^<(option|script|title|textarea|select)\b/i.test(t)) skip++;
      else if (/^<\/(option|script|title|textarea|select)>/i.test(t)) skip = Math.max(0, skip - 1);
      return t;
    }
    if (skip) return t;
    return t.replace(/\bAED\b(?!\s*per (US )?dollar)/g, '<span data-cl="c">AED</span>')
      .replace(/(?<![\u0600-\u06FF])درهم(?![\u0600-\u06FF])(?!\s*للدولار)/g, '<span data-cl="n">درهم</span>');
  }).join('');
}

// German and Spanish chrome strings.
//
// The header brand, the nav, the FAQ heading and the footer are written inline for Arabic (and in
// places for English), and the seven pilot languages reuse the Arabic chrome. That is fine for a
// pilot page, not for a page that claims to be German or Spanish. Rather than rewrite a long chain
// of ternaries and risk touching the nine existing languages, the rendered HTML gets this map
// applied only when the page language is de or es. No other language reaches this code.
const DE_ES_TXT = {
  de: [
    ['أسعار الذهب اليوم', 'Goldpreis heute'],
    ['الرئيسية', 'Startseite'],
    ['أسئلة شائعة', 'Häufige Fragen'],
    ['سعر الذهب اليوم', 'Goldpreis heute'],
    ['أرشيف الأسعار', 'Preisarchiv'],
    ['أسعار الذهب في الخليج', 'Goldpreis im Golf'],
    ['تضمين ودجت الأسعار', 'Preis-Widget einbetten'],
    ['من نحن', 'Über uns'],
    ['المنهجية والمصادر', 'Methodik und Quellen'],
    ['سياسة التصحيح', 'Korrekturrichtlinie'],
    ['تواصل معنا', 'Kontakt'],
    ['سياسة الخصوصية', 'Datenschutz'],
    ['الشروط والأحكام', 'AGB'],
    ['مواقعنا:', 'Unsere Seiten:'],
    ['وظائف الخليج', 'Golf-Jobs'],
    ['أسعار الموبايلات', 'Handypreise'],
    ['أدوات الخليج (مواقيت الصلاة والمحولات)', 'Golf-Tools (Gebetszeiten und Rechner)'],
    ['دليل القهوة الخليجي', 'Golf-Kaffee-Guide'],
    ['مواقيتك', 'Mawaqitak'],
    ['مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.', 'Quelle: Swissquote (XAU/USD) · USD-Bindung 3,6725 AED · automatische Aktualisierung alle 5 Minuten, solange die Seite offen ist und die Quelle antwortet; Quellzeit und Status beachten.'],
    ['الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية', 'Die Preise enthalten weder Verarbeitung noch Mehrwertsteuer; sie dienen der Information und sind keine Anlageberatung'],
    ['Price source and data times', 'Quelle und Datenzeiten'],
    ['Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.', 'Goldreferenz: Swissquote XAU/USD. Automatische Aktualisierung alle 5 Minuten, solange die Seite offen ist und die Quelle antwortet. Die Umrechnung braucht einen gültigen Wechselkurs und ist kein Händlerpreis. Aktuell: bis 5 Minuten; verzögert: bis 15 Minuten; danach veraltet. Bei Marktschluss kann der letzte Kurs veraltet bleiben.'],
    ['Gold price time (Swissquote XAU/USD)', 'Zeit des Goldpreises (Swissquote XAU/USD)'],
    ['Page built', 'Seite erstellt'],
    ['Last saved quote', 'Zuletzt gespeicherter Kurs'],
    ['Last refreshed on your device', 'Zuletzt auf Ihrem Gerät aktualisiert'],
    ['FX rate time (open.er-api.com)', 'Zeit des Wechselkurses (open.er-api.com)'],
    ['LIVE · recent reference quote', 'LIVE · aktueller Referenzkurs'],
    ['DELAYED · delayed reference quote', 'VERZÖGERT · verzögerter Referenzkurs'],
    ['STALE · saved quote, not live', 'VERALTET · gespeicherter Kurs, nicht live'],
    ['UNAVAILABLE · no quote available', 'NICHT VERFÜGBAR · kein Kurs verfügbar'],
    ['LAST CLOSE · global gold market closed for the weekend, last reference quote', 'LETZTER SCHLUSS · Weltgoldmarkt am Wochenende geschlossen, letzter Referenzkurs'],
  ],
  es: [
    ['أسعار الذهب اليوم', 'Precio del oro hoy'],
    ['الرئيسية', 'Inicio'],
    ['أسئلة شائعة', 'Preguntas frecuentes'],
    ['سعر الذهب اليوم', 'Precio del oro hoy'],
    ['أرشيف الأسعار', 'Archivo de precios'],
    ['أسعار الذهب في الخليج', 'Precio del oro en el Golfo'],
    ['تضمين ودجت الأسعار', 'Insertar el widget de precios'],
    ['من نحن', 'Quiénes somos'],
    ['المنهجية والمصادر', 'Metodología y fuentes'],
    ['سياسة التصحيح', 'Política de correcciones'],
    ['تواصل معنا', 'Contacto'],
    ['سياسة الخصوصية', 'Privacidad'],
    ['الشروط والأحكام', 'Términos y condiciones'],
    ['مواقعنا:', 'Nuestros sitios:'],
    ['وظائف الخليج', 'Empleos del Golfo'],
    ['أسعار الموبايلات', 'Precios de móviles'],
    ['أدوات الخليج (مواقيت الصلاة والمحولات)', 'Herramientas del Golfo (horarios de oración y conversores)'],
    ['دليل القهوة الخليجي', 'Guía del café del Golfo'],
    ['مواقيتك', 'Mawaqitak'],
    ['مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.', 'Fuente: Swissquote (XAU/USD) · paridad del dirham 3,6725 AED · actualización automática cada 5 minutos mientras la página está abierta y la fuente responde; consulte la hora de la fuente y el estado.'],
    ['الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية', 'Los precios no incluyen fabricación ni IVA; son informativos y no constituyen asesoramiento de inversión'],
    ['Price source and data times', 'Fuente y horas de los datos'],
    ['Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.', 'Referencia del oro: Swissquote XAU/USD. Actualización automática cada 5 minutos mientras la página está abierta y la fuente responde. La conversión necesita un tipo de cambio válido y no es el precio de una joyería. Reciente: hasta 5 minutos; con retraso: hasta 15 minutos; después, desfasado. Con el mercado cerrado la última cotización puede quedar desfasada.'],
    ['Gold price time (Swissquote XAU/USD)', 'Hora del precio del oro (Swissquote XAU/USD)'],
    ['Page built', 'Página generada'],
    ['Last saved quote', 'Última cotización guardada'],
    ['Last refreshed on your device', 'Última actualización en su dispositivo'],
    ['FX rate time (open.er-api.com)', 'Hora del tipo de cambio (open.er-api.com)'],
    ['LIVE · recent reference quote', 'EN VIVO · referencia reciente'],
    ['DELAYED · delayed reference quote', 'CON RETRASO · referencia con retraso'],
    ['STALE · saved quote, not live', 'DESFASADO · cotización guardada, no en vivo'],
    ['UNAVAILABLE · no quote available', 'NO DISPONIBLE · sin cotización'],
    ['LAST CLOSE · global gold market closed for the weekend, last reference quote', 'ÚLTIMO CIERRE · mercado mundial del oro cerrado el fin de semana, última referencia'],
  ],
  fr: [
    ['أسعار الذهب اليوم', "Cours de l'or aujourd'hui"],
    ['الرئيسية', 'Accueil'],
    ['أسئلة شائعة', 'Questions fréquentes'],
    ['سعر الذهب اليوم', "Cours de l'or aujourd'hui"],
    ['أرشيف الأسعار', 'Historique des prix'],
    ['أسعار الذهب في الخليج', 'Prix de l\'or dans le Golfe'],
    ['تضمين ودجت الأسعار', 'Intégrer le widget des prix'],
    ['من نحن', 'À propos'],
    ['المنهجية والمصادر', 'Méthode et sources'],
    ['سياسة التصحيح', 'Politique de correction'],
    ['تواصل معنا', 'Contact'],
    ['سياسة الخصوصية', 'Confidentialité'],
    ['الشروط والأحكام', "Conditions d'utilisation"],
    ['مواقعنا:', 'Nos sites :'],
    ['وظائف الخليج', 'Emplois du Golfe'],
    ['أسعار الموبايلات', 'Prix des téléphones'],
    ['أدوات الخليج (مواقيت الصلاة والمحولات)', 'Outils du Golfe (heures de prière et convertisseurs)'],
    ['دليل القهوة الخليجي', 'Guide du café du Golfe'],
    ['مواقيتك', 'Mawaqitak'],
    ['مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.', "Source : Swissquote (XAU/USD) · parité du dirham 3,6725 AED · actualisation automatique toutes les 5 minutes tant que la page est ouverte et que la source répond ; vérifiez l'heure de la source et l'état."],
    ['الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية', "Les prix excluent la fabrication et la TVA ; ils sont donnés à titre informatif et ne constituent pas un conseil en investissement"],
    ['Price source and data times', 'Source et heures des données'],
    ['Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.', "Référence or : Swissquote XAU/USD. Actualisation automatique toutes les 5 minutes tant que la page est ouverte et que la source répond. La conversion exige un taux de change valable et n'est pas un prix de bijoutier. Récent : jusqu'à 5 minutes ; différé : jusqu'à 15 minutes ; ensuite périmé. À la fermeture du marché, le dernier cours peut rester périmé."],
    ['Gold price time (Swissquote XAU/USD)', "Heure du cours de l'or (Swissquote XAU/USD)"],
    ['Page built', 'Page générée'],
    ['Last saved quote', 'Dernier cours enregistré'],
    ['Last refreshed on your device', 'Dernière actualisation sur votre appareil'],
    ['FX rate time (open.er-api.com)', 'Heure du taux de change (open.er-api.com)'],
    ['LIVE · recent reference quote', 'EN DIRECT · cours de référence récent'],
    ['DELAYED · delayed reference quote', 'DIFFÉRÉ · cours de référence différé'],
    ['STALE · saved quote, not live', 'PÉRIMÉ · cours enregistré, pas en direct'],
    ['UNAVAILABLE · no quote available', 'INDISPONIBLE · aucun cours disponible'],
    ['LAST CLOSE · global gold market closed for the weekend, last reference quote', 'DERNIÈRE CLÔTURE · marché mondial de l\'or fermé le week-end, dernier cours de référence'],
  ],
  pt: [
    ['أسعار الذهب اليوم', 'Cotação do ouro hoje'],
    ['الرئيسية', 'Início'],
    ['أسئلة شائعة', 'Perguntas frequentes'],
    ['سعر الذهب اليوم', 'Cotação do ouro hoje'],
    ['أرشيف الأسعار', 'Histórico de preços'],
    ['أسعار الذهب في الخليج', 'Preço do ouro no Golfo'],
    ['تضمين ودجت الأسعار', 'Incorporar o widget de preços'],
    ['من نحن', 'Quem somos'],
    ['المنهجية والمصادر', 'Metodologia e fontes'],
    ['سياسة التصحيح', 'Política de correções'],
    ['تواصل معنا', 'Contato'],
    ['سياسة الخصوصية', 'Privacidade'],
    ['الشروط والأحكام', 'Termos de uso'],
    ['مواقعنا:', 'Nossos sites:'],
    ['وظائف الخليج', 'Vagas no Golfo'],
    ['أسعار الموبايلات', 'Preços de celulares'],
    ['أدوات الخليج (مواقيت الصلاة والمحولات)', 'Ferramentas do Golfo (horários de oração e conversores)'],
    ['دليل القهوة الخليجي', 'Guia de café do Golfo'],
    ['مواقيتك', 'Mawaqitak'],
    ['مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.', 'Fonte: Swissquote (XAU/USD) · paridade do dirham 3,6725 AED · atualização automática a cada 5 minutos enquanto a página estiver aberta e a fonte responder; confira a hora da fonte e o estado.'],
    ['الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية', 'Os preços não incluem mão de obra nem imposto; são informativos e não constituem recomendação de investimento'],
    ['Price source and data times', 'Fonte e horários dos dados'],
    ['Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.', 'Referência do ouro: Swissquote XAU/USD. Atualização automática a cada 5 minutos enquanto a página estiver aberta e a fonte responder. A conversão exige câmbio válido e não é preço de loja. Recente: até 5 minutos; atrasado: até 15 minutos; depois, desatualizado. Com o mercado fechado, a última cotação pode ficar desatualizada.'],
    ['Gold price time (Swissquote XAU/USD)', 'Hora da cotação do ouro (Swissquote XAU/USD)'],
    ['Page built', 'Página gerada'],
    ['Last saved quote', 'Última cotação salva'],
    ['Last refreshed on your device', 'Última atualização no seu aparelho'],
    ['FX rate time (open.er-api.com)', 'Hora do câmbio (open.er-api.com)'],
    ['LIVE · recent reference quote', 'AO VIVO · cotação de referência recente'],
    ['DELAYED · delayed reference quote', 'ATRASADO · cotação de referência atrasada'],
    ['STALE · saved quote, not live', 'DESATUALIZADO · cotação salva, não ao vivo'],
    ['UNAVAILABLE · no quote available', 'INDISPONÍVEL · nenhuma cotação disponível'],
    ['LAST CLOSE · global gold market closed for the weekend, last reference quote', 'ÚLTIMO FECHAMENTO · mercado mundial do ouro fechado no fim de semana, última cotação de referência'],
  ],
  // UNVERIFIED CHROME: written by us from the ar/en strings, not read by a native speaker yet.
  // No ad spend or promotion behind ja until it is.
  ja: [
    ['أسعار الذهب اليوم', '今日の金価格'],
    ['الرئيسية', 'ホーム'],
    ['أسئلة شائعة', 'よくある質問'],
    ['سعر الذهب اليوم', '今日の金価格'],
    ['أرشيف الأسعار', '価格アーカイブ'],
    ['أسعار الذهب في الخليج', '湾岸諸国の金価格'],
    ['تضمين ودجت الأسعار', '価格ウィジェットを埋め込む'],
    ['من نحن', '運営者情報'],
    ['المنهجية والمصادر', '算出方法と情報源'],
    ['سياسة التصحيح', '訂正方針'],
    ['تواصل معنا', 'お問い合わせ'],
    ['سياسة الخصوصية', 'プライバシーポリシー'],
    ['الشروط والأحكام', '利用規約'],
    ['مواقعنا:', '運営サイト：'],
    ['وظائف الخليج', '湾岸の求人'],
    ['أسعار الموبايلات', 'スマートフォン価格'],
    ['أدوات الخليج (مواقيت الصلاة والمحولات)', '湾岸ツール（礼拝時刻と換算）'],
    ['دليل القهوة الخليجي', '湾岸コーヒーガイド'],
    ['مواقيتك', 'Mawaqitak'],
    ['مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.', '情報源：Swissquote（XAU/USD）· ディルハムの固定レート 3.6725 AED · ページを開いている間、情報源が応答する限り5分ごとに自動更新します。情報源の時刻と状態をご確認ください。'],
    ['الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية', '価格には工賃や税金は含まれません。情報提供のみを目的としており、投資助言ではありません'],
    ['Price source and data times', '情報源とデータ時刻'],
    ['Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.', '金の参照価格：Swissquote XAU/USD。ページを開いている間、情報源が応答する限り5分ごとに自動更新します。円換算には有効な為替レートが必要で、店頭価格ではありません。最新：5分以内、遅延：15分以内、それ以降は古い情報です。市場休場中は最後の価格が古いままになることがあります。'],
    ['Gold price time (Swissquote XAU/USD)', '金価格の時刻（Swissquote XAU/USD）'],
    ['Page built', 'ページ生成'],
    ['Last saved quote', '最後に保存された価格'],
    ['Last refreshed on your device', 'お使いの端末での最終更新'],
    ['FX rate time (open.er-api.com)', '為替レートの時刻（open.er-api.com）'],
    ['LIVE · recent reference quote', 'リアルタイム · 最新の参照価格'],
    ['DELAYED · delayed reference quote', '遅延 · 遅れた参照価格'],
    ['STALE · saved quote, not live', '古い情報 · 保存された価格（リアルタイムではありません）'],
    ['UNAVAILABLE · no quote available', '取得不可 · 利用できる価格がありません'],
    ['LAST CLOSE · global gold market closed for the weekend, last reference quote', '前回終値 · 世界の金市場は週末休場のため、最後の参照価格を表示しています'],
  ],
  // UNVERIFIED CHROME: written by us from the ar/en strings, not read by a native speaker yet.
  // No ad spend or promotion behind ko until it is.
  ko: [
    ['أسعار الذهب اليوم', '오늘의 금시세'],
    ['الرئيسية', '홈'],
    ['أسئلة شائعة', '자주 묻는 질문'],
    ['سعر الذهب اليوم', '오늘의 금시세'],
    ['أرشيف الأسعار', '시세 아카이브'],
    ['أسعار الذهب في الخليج', '걸프 지역 금값'],
    ['تضمين ودجت الأسعار', '시세 위젯 삽입'],
    ['من نحن', '사이트 소개'],
    ['المنهجية والمصادر', '산출 방식과 출처'],
    ['سياسة التصحيح', '정정 정책'],
    ['تواصل معنا', '문의하기'],
    ['سياسة الخصوصية', '개인정보 처리방침'],
    ['الشروط والأحكام', '이용약관'],
    ['مواقعنا:', '운영 사이트:'],
    ['وظائف الخليج', '걸프 채용'],
    ['أسعار الموبايلات', '휴대폰 가격'],
    ['أدوات الخليج (مواقيت الصلاة والمحولات)', '걸프 도구 (예배 시간·환산)'],
    ['دليل القهوة الخليجي', '걸프 커피 가이드'],
    ['مواقيتك', 'Mawaqitak'],
    ['مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.', '출처: Swissquote (XAU/USD) · 디르함 고정 환율 3.6725 AED · 페이지를 열어 두고 출처가 응답하는 동안 5분마다 자동 갱신합니다. 출처 시각과 상태를 확인하세요.'],
    ['الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية', '가격에는 공임과 세금이 포함되지 않습니다. 정보 제공 목적이며 투자 조언이 아닙니다'],
    ['Price source and data times', '출처와 데이터 시각'],
    ['Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.', '금 기준가: Swissquote XAU/USD. 페이지를 열어 두고 출처가 응답하는 동안 5분마다 자동 갱신합니다. 원화 환산에는 유효한 환율이 필요하며 매장 가격이 아닙니다. 최신: 5분 이내, 지연: 15분 이내, 그 이후는 오래된 정보입니다. 휴장 중에는 마지막 시세가 오래된 상태로 남을 수 있습니다.'],
    ['Gold price time (Swissquote XAU/USD)', '금값 시각 (Swissquote XAU/USD)'],
    ['Page built', '페이지 생성'],
    ['Last saved quote', '마지막 저장 시세'],
    ['Last refreshed on your device', '기기에서 마지막 갱신'],
    ['FX rate time (open.er-api.com)', '환율 시각 (open.er-api.com)'],
    ['LIVE · recent reference quote', '실시간 · 최신 참고 시세'],
    ['DELAYED · delayed reference quote', '지연 · 지연된 참고 시세'],
    ['STALE · saved quote, not live', '오래된 정보 · 저장된 시세(실시간 아님)'],
    ['UNAVAILABLE · no quote available', '사용 불가 · 이용 가능한 시세 없음'],
    ['LAST CLOSE · global gold market closed for the weekend, last reference quote', '직전 종가 · 세계 금 시장이 주말 휴장이라 마지막 참고 시세를 표시합니다'],
  ],
};
const deEsText = (html, L) => {
  const map = DE_ES_TXT[L];
  if (!map) return html;
  let out = html;
  for (const [ar, tr] of map) out = out.split(ar).join(tr);
  return out;
};

function layout(p, ctx) {
  const L = p.lang, en = L === 'en', tr = L === 'tr';
  const self = SITE + (p.file ? '/' + p.file : url(L, p.slug));
  // الصفحات الخاصة بدولة: الرئيسية وصفحات العيارات الأربعة (عربي وإنجليزي)
  let ctry = '', sub = '';
  const cm = p.slug.match(/^(saudi|kuwait|qatar|oman|bahrain|egypt|india|pakistan|bangladesh|turkey|usa|uk|canada|australia|philippines|malaysia|nepal|southafrica|iraq|jordan|morocco|algeria|indonesia|thailand|vietnam|singapore|srilanka|germany|japan|switzerland|nigeria|ghana|kenya|mexico|brazil|china|france|italy|spain|lebanon|tunisia|libya|yemen)(?:\/(gold-(?:24|22|21|18)k))?$/);
  if (cm) { ctry = cm[1]; sub = cm[2] || ''; }
  else if (tr) {
    const tm = p.slug.match(/^turkiye(?:\/(24|22|21|18)-ayar-altin)?$/);
    if (tm) { ctry = 'turkey'; sub = tm[1] ? `gold-${tm[1]}k` : ''; }
  } else if (L === 'hi') {
    const hm = p.slug.match(/^sone-ka-bhav(?:\/(24|22|21|18)-karat)?$/);
    if (hm) { ctry = 'india'; sub = hm[1] ? `gold-${hm[1]}k` : ''; }
  } else if (L === 'ur') {
    const um = p.slug.match(/^sone-ka-rate(?:\/(24|22|21|18)-karat)?$/);
    if (um) { ctry = 'pakistan'; sub = um[1] ? `gold-${um[1]}k` : ''; }
  } else if (L === 'id') {
    const im = p.slug.match(/^harga-emas(?:\/(24|22|21|18)-karat)?$/);
    if (im) { ctry = 'indonesia'; sub = im[1] ? `gold-${im[1]}k` : ''; }
  } else if (L === 'bn') {
    const bm = p.slug.match(/^sonar-dam(?:\/(24|22|21|18)-karat)?$/);
    if (bm) { ctry = 'bangladesh'; sub = bm[1] ? `gold-${bm[1]}k` : ''; }
  } else if (L === 'tl') {
    const pm = p.slug.match(/^presyo-ng-ginto(?:\/(24|22|21|18)-karat)?$/);
    if (pm) { ctry = 'philippines'; sub = pm[1] ? `gold-${pm[1]}k` : ''; }
  } else if (L === 'ms') {
    const mm = p.slug.match(/^harga-emas(?:\/(24|22|21|18)-karat)?$/);
    if (mm) { ctry = 'malaysia'; sub = mm[1] ? `gold-${mm[1]}k` : ''; }
  }
  else if (/^dollar-.+$/.test(p.slug)) ctry = p.slug.slice(7);
  else if (p.slug === '' && !p.file) ctry = 'uae';
  else if (/^gold-(?:24|22|21|18)k$/.test(p.slug)) { ctry = 'uae'; sub = p.slug; }
  let body = !ctry && !p.fixed ? markCur(p.body) : p.body;
  body=body.replace(/<div class="update-badge"><span class="update-dot"><\/span>[^<]*<\/div>/g,`<div class="update-badge" data-price-state="${ctx.priceState.state}" role="status">${priceLabel(ctx.priceState.state,L,ctx.priceState.state==='CLOSED'?(ctx.price.quoteAt||ctx.priceState.sourceAt):ctx.priceState.sourceAt,MARKET_CONFIG[ctry]?.timezone||'Africa/Cairo')}</div><details class="quote-provenance"><summary>${L==='ar'?'مصدر السعر وأوقات البيانات':'Price source and data times'}</summary><p>${L==='ar'?'مرجع الذهب: Swissquote XAU/USD. تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر. التحويل إلى عملة الدولة يحتاج سعر صرف صالحاً، وهذه ليست أسعار محلات. حديث: حتى 5 دقائق؛ متأخر: حتى 15 دقيقة؛ ثم قديم. عطلات السوق قد تجعل آخر سعر قديماً.':'Gold reference: Swissquote XAU/USD. Automatic refresh every 5 minutes while the page is open and the source responds. Local conversion also needs usable FX and is not a shop quote. Recent: up to 5 minutes; delayed: up to 15 minutes; then stale. Market closures may leave the latest quote stale.'}</p><dl><dt>${L==='ar'?'وقت سعر الذهب (Swissquote XAU/USD)':'Gold price time (Swissquote XAU/USD)'}</dt><dd data-provenance="sourceAt">${esc(ctx.price.sourceAt||'—')}</dd><dt>${L==='ar'?'وقت الاقتباس في المصدر':'Source quote time'}</dt><dd data-quote-at="${esc(ctx.price.quoteAt||'')}">${esc(ctx.price.quoteAt||'—')}</dd><dt>${L==='ar'?'وقت بناء الصفحة':'Page built'}</dt><dd data-provenance="fetchedAt">${esc(ctx.price.fetchedAt||'—')}</dd><dt>${L==='ar'?'وقت آخر سعر محفوظ':'Last saved quote'}</dt><dd data-provenance="storedAt">${esc(ctx.price.storedAt||'—')}</dd><dt>${L==='ar'?'آخر تحديث على جهازك':'Last refreshed on your device'}</dt><dd data-provenance="displayedAt">—</dd><dt>${L==='ar'?'وقت سعر الصرف (open.er-api.com)':'FX rate time (open.er-api.com)'}</dt><dd data-provenance="fxAt">${esc(ctx.fxSourceAt||'—')}</dd></dl></details>`);
  body=body.replace(/(<a class="link-card"[^>]*>[^<]*[^<\s])<span>/g,"$1 <span>");
  if(body.includes('@@CALCEX@@')){const s21=ctx.retail&&!ctx.retail.stale?Number(ctx.retail.karats[21]):0,shop=s21>0,g21=shop?s21:ctx.g24*21/24,gv=+(g21*10).toFixed(2),mk=100,sub0=+(gv+mk).toFixed(2),tx=+(sub0*0.05).toFixed(2),tot=+(sub0+tx).toFixed(2),f=x=>x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),day=String(ctx.price.sourceAt||'').slice(0,10);body=body.replace('@@CALCEX@@',en?`Worked example (UAE, 21K, ${day}): ${shop?'the Dubai shop price published by DGJG is':'our raw gold reference is'} ${f(g21)} AED per gram, so 10 g = ${f(gv)} AED. Making and tax are assumed for the example only, ask your shop for its real figures: making 10 AED per gram = 100.00; tax 5% on gold and making = ${f(tx)}. Total = ${f(tot)} AED, or ${f(tot/10)} per gram. This is our own arithmetic, not a shop quote.`:`مثال محسوب (الإمارات، عيار 21، ${day}): ${shop?'سعر محلات دبي المعلن من DGJG':'السعر المرجعي للذهب الخام'} ${f(g21)} درهم للغرام، فـ10 غرام = ${f(gv)} درهم. المصنعية والضريبة افتراضيتان للمثال فقط، اسأل محلك عن أرقامه الفعلية: مصنعية 10 دراهم للغرام = 100.00؛ ضريبة 5% على الذهب والمصنعية = ${f(tx)}. الإجمالي = ${f(tot)} درهم، أي ${f(tot/10)} للغرام. هذا حسابنا وليس عرض محل.`);}
  if(p.usesAg){const silverState=priceState({g24:ctx.ag,sourceAt:ctx.agSourceAt});body=body.replace(/data-price-state="[^"]*"[^>]*>[^<]*/g,`data-asset-state="silver" role="status">${priceLabel(silverState.state,L)}`).replace('Gold reference: Swissquote XAU/USD.','Silver reference: Swissquote XAG/USD.').replace('مرجع الذهب: Swissquote XAU/USD.','مرجع الفضة: Swissquote XAG/USD.').replaceAll('Gold source time','Silver source time').replaceAll('وقت مصدر الذهب','وقت مصدر الفضة').replace('data-provenance="sourceAt"','data-provenance="agAt"');}
  if(p.dollar){body=body.replace(/<span data-upd>[^<]*<\/span>/g,`<span data-upd>${ctx.fxSourceAt?marketTime(ctx.fxSourceAt,ctry||'uae',L):'—'}</span>`);const fxState=ctx.fxSourceAt&&Date.now()-Date.parse(ctx.fxSourceAt)<=4*86400000?'DELAYED':'STALE';body=body.replace(/data-price-state="[^"]*"[^>]*>[^<]*/g,`data-asset-state="fx" role="status">${L==='ar'?'سعر صرف مرجعي يومي، راجع وقت المصدر':'Daily reference FX, check source time'} · ${fxState}`).replace('Gold reference: Swissquote XAU/USD.','FX reference: open.er-api.com. This is a dated reference rate, not a bank or cash-market quote.').replace('مرجع الذهب: Swissquote XAU/USD.','مرجع الصرف: open.er-api.com. سعر مؤرخ وليس عرض بنك أو سوق نقدي.');}
  if(p.dollar)body=body.replace(/Automatic refresh every 5 minutes while the page is open and the source responds; see source time and status\./g,'Dated daily FX reference; see source time and status.').replace(/تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة\./g,'مرجع صرف يومي مؤرخ؛ راجع وقت المصدر والحالة.');
  if(p.fxRef){const fxState=ctx.fxSourceAt&&Date.now()-Date.parse(ctx.fxSourceAt)<=4*86400000?'DELAYED':'STALE';body=body.replace(/data-price-state="[^"]*"[^>]*>[^<]*/g,`data-asset-state="fx" role="status">${L==='ar'?'سعر صرف مرجعي يومي، راجع وقت المصدر':'Daily reference FX, check source time'} · ${fxState}`);}
  if(p.usesAg||p.dollar||p.fxRef){const silver=p.usesAg,at=silver?ctx.agSourceAt:ctx.fxSourceAt;body=body.replace(/<details class="quote-provenance">[\s\S]*?<\/details>/,`<details class="quote-provenance"><summary>${L==='ar'?'المصدر ووقت البيانات':'Source and data time'}</summary><p>${silver?(L==='ar'?'مصدر الفضة Swissquote XAG/USD. حديث حتى 5 دقائق؛ متأخر حتى 15 دقيقة ثم قديم.':'Silver source: Swissquote XAG/USD. Recent up to 5 minutes, delayed up to 15 minutes, then stale.'):(L==='ar'?'مصدر الصرف open.er-api.com. مرجع يومي وليس سعر بنك أو صرافة أو سوق نقدي. يعتبر غير صالح للتحويل بعد أربعة أيام، ولا يوصف بأنه مباشر.':'FX source: open.er-api.com. A daily reference, not a bank, exchange-shop or cash-market quote. Conversion pauses after four days; this is not a live rate.')}</p><dl><dt>${L==='ar'?'وقت المصدر':'Source time'}</dt><dd data-provenance="${silver?'agAt':'fxAt'}">${esc(at||'—')}</dd>${p.silverMarket?`<dt>${L==='ar'?'مرجع الصرف ووقته':'FX reference and time'}</dt><dd data-silver-fx-time>${p.silverMarket==='saudi'?'3.75 SAR/USD':esc(ctx.fxSourceAt||'—')}</dd>`:''}<dt>${L==='ar'?'آخر تحديث على جهازك':'Last refreshed on your device'}</dt><dd data-provenance="displayedAt">—</dd></dl></details>`);}
  if(!p.dollar&&!p.silverMarket&&!p.fxRef&&(L==='ar'||L==='en')&&body.includes('quote-provenance'))body=body.replace('</details>','</details><p class="refresh-policy">'+(L==='ar'?'تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر.':'Automatic refresh every 5 minutes while the page is open and the source responds.')+'</p>');
  if(ctry&&MARKET_CONFIG[ctry]&&!p.slug.startsWith('dollar-')){const isHome=p.slug==='';const config=MARKET_CONFIG[ctry];const updTime=isHome?(ctx.price.sourceAt?new Date(ctx.price.sourceAt).toLocaleString(L==='en'?'en-GB':'ar-EG-u-nu-latn',{timeZone:config.timezone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):(L==='en'?'Source time unavailable':'وقت المصدر غير متاح')):marketTime(ctx.price.sourceAt,ctry,L);body=body.replace(/<span data-upd>[^<]*<\/span>/g,`<span data-upd>${updTime}</span>`);if(isHome){const zl=zoneLabel(config.timezone,L);body=body.replace('(بتوقيت دبي)',`(بتوقيت ${zl})`).replace('(Dubai)',`(${zl} time)`);}const zoneNote=isHome?(en?'The shop price is the suggested rate published by DGJG and the raw price is a metal reference; neither is a shop quote. Tax is entered from the invoice, never inferred from karat alone.':'سعر محلات دبي مقترح من DGJG، والخام سعر مرجعي للمعدن، وكلاهما ليس عرض محل. أدخل الضريبة كما هي في فاتورتك؛ فنحن لا نستنتجها من العيار.'):(en?'Named display timezone; countries with more than one timezone may differ locally. Raw metal reference, not a retail quote. Tax is entered from the invoice, never inferred from karat alone.':'الوقت المعروض وفق توقيت الدولة، وقد يختلف التوقيت محليًا في الدول التي تشمل أكثر من منطقة زمنية. السعر المعروض مرجعي للذهب الخام وليس سعر بيع في المتجر. أدخل الضريبة كما هي في فاتورتك؛ فنحن لا نستنتجها من العيار.');const settings=`<aside class="market-settings"><strong>${en?'Market settings':'إعدادات السوق'}</strong><span>${ctx.markets.find(m=>m.slug===ctry)?.currency||'AED'} · ${config.timezone}</span><p data-fx-state="${ctx.markets.find(m=>m.slug===ctry)?.currency||'AED'}"></p><p>${zoneNote}</p></aside>`;if(isHome)body=body.replace('<!--@@NOTES@@-->',()=>settings+'<!--@@NOTES@@-->');else body=body.replace(/(<div class="meta-row">[\s\S]*?<\/div>)/,'$1'+settings);}
  if(en&&ctry&&!sub&&!p.slug.startsWith('dollar-')&&{usa:1,uk:1,germany:1}[ctry]){const G3={usa:[['us-gold-tax-reporting-guide','US gold tax and reporting guide'],['gold-melt-value-calculator','Gold melt value calculator (USD)']],uk:[['uk-gold-vat-cgt-hallmark-guide','UK gold VAT, CGT and hallmark guide'],['gold-melt-value-calculator-uk','Gold melt value calculator (GBP)']],germany:[['germany-gold-vat-tax-cash-rules','Germany gold VAT, tax and cash rules'],['gold-melt-value-calculator-eur','Gold melt value calculator (EUR)']]}[ctry];body+=`<section class="card-section"><h2>Buying and selling guides</h2><div class="prose"><ul>${G3.map(([sl,t])=>`<li><a href="${url('en',sl)}">${t}</a></li>`).join('')}<li><a href="${url('en','gold-buying-rules-us-uk-germany')}">US, UK and Germany rules compared</a></li></ul></div></section>`;}
  if (ctry && !p.slug.endsWith('gold-calculator')) body = body.replace(/href="(\/(?:en\/)?gold-calculator\/)"/g, (_, href) => `href="${href}?country=${ctry}"`);
  if(((ctry && !sub) || (sub && /^gold-(?:24|22|21|18)k$/.test(sub))) && !p.slug.startsWith('dollar-') && (L==='ar'||en)){const market=ctx.markets.find(m=>m.slug===ctry);if(market){const alertLink=sub?'':`<p class="country-alert-link"><a href="${url(L,'price-alerts')}?country=${ctry}">${en?'Save a gold price target for this country':'احفظ سعراً مستهدفاً للذهب في هذه الدولة'}</a> <small>${en?'Free device alert while the site is open':'تنبيه مجاني على الجهاز أثناء فتح الموقع'}</small></p>`;const _k=sub?+sub.match(/\d+/)[0]:24,_live=(()=>{const r=ctx.rateOf(market.currency);return ctx.g24&&r?{v:ctx.g24/ctx.AED*r,at:ctx.price.sourceAt}:null;})();const top=body.includes('<!--@@TOP-HISTORY@@-->');const chart=(top?'':alertLink+commentaryFor(ctx.countryHistory,market,L,TODAY,_k,_live))+historySection(ctx.countryHistory,market,L,TODAY,_k).replace('data-as-of=',`data-version="${ASSET_V.historydata}" data-as-of=`).replace(/<p class="note">(?:Data source|مصدر البيانات)/,m=>historyTable30(ctx.countryHistory,market,L,TODAY,_k,top?null:_live,!top)+m)+(top?alertLink:'');if(body.includes('<!--@@TOP-HISTORY@@-->'))body=body.replace('<!--@@TOP-HISTORY@@-->',()=>chart);else body=body.replace('</section>','</section>'+chart);}}
  if(body.includes('id="gold-history"')&&(L==='ar'||en)){body=body.replace(/(<div class="update-badge"[^>]*>[^<]*<\/div>)/,'$1<p class="badge-diff note">'+(en?'The raw price is the latest Swissquote quote converted at the current FX rate. The 30-day table uses one daily snapshot per date, so its latest row can differ slightly. <a href="#gold-history">See the history</a>.':'السعر الخام آخر سعر من Swissquote محوّلاً بسعر الصرف الحالي. أما جدول الـ30 يوماً فيعتمد لقطة يومية واحدة لكل تاريخ، لذلك قد يختلف آخر صف قليلاً. <a href="#gold-history">راجع التاريخ</a>.')+'</p>');}
  if((ctry||p.slug==='used-gold-price')&&!p.dollar){body=body.replace(/<table class="data-table">([\s\S]*?)<\/table>/g,(whole,inside)=>{const heads=[...inside.matchAll(/<th(?:\s[^>]*)?>([\s\S]*?)<\/th>/g)].map(m=>m[1].replace(/<[^>]*>/g,'').trim());if(!heads.length)return whole;return '<table class="data-table responsive-prices google-anno-skip">'+inside.replace(/<tr>([\s\S]*?)<\/tr>/g,(row,cells)=>{if(!cells.includes('<td'))return row;let i=0;return '<tr>'+cells.replace(/<td([^>]*)>/g,(_,attrs)=>`<td${attrs} data-label="${esc(heads[i++]||'')}">`)+'</tr>';})+'</table>';});}
  // UAE pages: the price comes first on the screen, and the source notes follow it.
  if((ctry==='uae'&&!p.dollar)||['gold-bars','used-gold-price','gold-coin-price','uae-gold-markets','gold-price-yesterday'].includes(p.slug)){const notes=[];for(const re of [/<p class="badge-diff note">[\s\S]*?<\/p>/,/<details class="quote-provenance">[\s\S]*?<\/details>/,/<p class="refresh-policy">[\s\S]*?<\/p>/])body=body.replace(re,m=>{notes.push(m);return '';});if(notes.length&&body.includes('<!--@@NOTES@@-->'))body=body.replace('<!--@@NOTES@@-->',()=>notes.join(''));else if(notes.length){const block=notes.join('');const first=body.indexOf('<section');if(ctry==='uae')body=body.slice(0,first)+block+body.slice(first);else{const end=body.indexOf('</section>',first)+10;body=body.slice(0,end)+block+body.slice(end);}}}
  // The header country list stays short on purpose: Egypt and the Gulf inline, every other market
  // behind «كل الدول» which opens the full country index (owner decision, 7 Dec 2026). The page's
  // own market is kept in the list even when it sits outside it, so the selector is never blank or
  // pointing at the wrong country on, say, the India or Nigeria page.
  const HEAD_CUR = ['AED', 'SAR', 'KWD', 'QAR', 'BHD', 'OMR', 'EGP'];
  const HEAD_ORDER = c => HEAD_CUR.indexOf(c);
  const pageCtry = p.ctry || ctry;
  const pageCur = pageCtry ? (ctx.markets.find(m => m.slug === pageCtry) || {}).currency : '';
  const headList = COUNTRIES.filter(([c]) => HEAD_CUR.includes(c)).sort((a, b) => HEAD_ORDER(a[0]) - HEAD_ORDER(b[0]));
  if (pageCur && !HEAD_CUR.includes(pageCur)) { const own = COUNTRIES.find(([c]) => c === pageCur); if (own) headList.push(own); }
  const allLabel = en ? 'All countries' : tr ? 'Tüm ülkeler' : L === 'hi' ? 'सभी देश' : L === 'ur' ? 'تمام ممالک' : L === 'id' || L === 'ms' ? 'Semua negara' : L === 'tl' ? 'Lahat ng bansa' : L === 'bn' ? 'সব দেশ' : L === 'de' ? 'Alle Länder' : L === 'es' ? 'Todos los países' : 'كل الدول';
  // Every market in the header list: the page's own market first, then the Gulf six, then the rest
  // by name in the page's language. One option per market, so France/Italy/Spain each appear even
  // though they share EUR; the option value stays the currency the page switch needs.
  const seenSlug = new Set();
  const ctryOpts = [];
  const addOpt = (cur, ar, en, slug) => { if (seenSlug.has(slug)) return; seenSlug.add(slug); ctryOpts.push([cur, ar, en]); };
  const ownMarket = pageCtry ? ctx.markets.find(m => m.slug === pageCtry) : null;
  if (ownMarket) addOpt(ownMarket.currency, ownMarket.ar, ownMarket.en, ownMarket.slug);
  for (const [c, a, e] of headList) { const m = ctx.markets.find(x => x.currency === c); addOpt(c, a, e, m ? m.slug : c); }
  const restMarkets = [...ctx.markets].sort((x, y) => String(L === 'ar' ? x.ar : x.en).localeCompare(String(L === 'ar' ? y.ar : y.en), L === 'ar' ? 'ar' : 'en'));
  for (const m of restMarkets) addOpt(m.currency, m.ar, m.en, m.slug);
  const cselect = `<select id="country" class="ctry" data-all="${url(L, 'countries')}" aria-label="${en ? 'Country' : tr ? 'Ülke' : L === 'hi' ? 'देश' : L === 'ur' ? 'ملک' : L === 'id' ? 'Negara' : L === 'ms' ? 'Negara' : L === 'tl' ? 'Bansa' : L === 'bn' ? 'দেশ' : L === 'de' ? 'Land' : L === 'es' ? 'País' : 'الدولة'}">${ctryOpts.map(([c, a, e], i) => `<option value="${c}"${i === 0 && pageCur ? ' selected' : ''}>${L === 'ar' ? a : e}</option>`).join('')}<option value="__all">${allLabel}</option></select>`;
  const altLinks = p.noindex ? '' : p.alts
    ? p.alts.map(([h, u]) => `<link rel="alternate" hreflang="${h}" href="${SITE + u}" />`).join('\n  ')
    : p.alt
    ? `<link rel="alternate" hreflang="ar" href="${SITE + url('ar', p.slug)}" />
  <link rel="alternate" hreflang="en" href="${SITE + url('en', p.slug)}" />${ctry === 'uae' || UAE_ONLY.has(p.slug) ? `
  <link rel="alternate" hreflang="ar-AE" href="${SITE + url('ar', p.slug)}" />
  <link rel="alternate" hreflang="en-AE" href="${SITE + url('en', p.slug)}" />` : ''}
  <link rel="alternate" hreflang="x-default" href="${SITE + url('ar', p.slug)}" />`
    : `<link rel="alternate" hreflang="${L}" href="${self}" />
  <link rel="alternate" hreflang="x-default" href="${self}" />`;
  const langHome = LANG_HOME[L] || '';
  const crumbs = [[en ? 'Home' : tr ? 'Ana sayfa' : L === 'hi' ? 'होम' : L === 'ur' ? 'ہوم' : L === 'id' ? 'Beranda' : L === 'bn' ? 'হোম' : L === 'tl' ? 'Home' : L === 'ms' ? 'Laman Utama' : 'الرئيسية', url(L, langHome)], ...(p.crumbs || [])];
  const schema = [
    ...(p.slug === '' ? [{ '@context': 'https://schema.org', '@type': 'WebSite', name: en ? 'Maelumatii Gold' : 'معلوماتي للذهب', alternateName: ['معلوماتي', 'Maelumatii', 'maelumatii.com'], url: SITE + '/', inLanguage: L },
      { '@context': 'https://schema.org', '@type': 'Organization', '@id': SITE + '/#organization', name: en ? 'Maelumatii Gold' : 'معلوماتي للذهب', alternateName: ['معلوماتي', 'Maelumatii'], url: SITE + '/',
        logo: { '@type': 'ImageObject', url: SITE + '/icons/icon-512x512.png', width: 512, height: 512 },
        sameAs: ['https://t.me/emaratijob', 'https://play.google.com/store/apps/details?id=com.goldprices.today'],
        publishingPrinciples: SITE + url(L, 'methodology'), correctionsPolicy: SITE + url(L, 'corrections'),
        contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', url: SITE + url(L, 'contact'), availableLanguage: ['ar', 'en'] } }] : []),
    { '@context': 'https://schema.org', '@type': 'WebPage', name: p.title, description: p.desc, url: self, inLanguage: L, dateModified: p.lastmod || TODAY,
      isPartOf: { '@type': 'WebSite', name: en ? 'Maelumatii Gold' : 'معلوماتي للذهب', url: SITE + '/' },
      publisher: { '@type': 'Organization', '@id': SITE + '/#organization', name: en ? 'Maelumatii Gold' : 'معلوماتي للذهب', url: SITE + '/', logo: SITE + '/icons/icon-512x512.png' } },
    ...(crumbs.length > 1 ? [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + u })) }] : []),
    ...(p.faq ? [{ '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) }] : []),
    ...(p.schema || [])
  ];
  const navLink = ([s,n]) => `<a href="${url(L,s)}"${s===p.slug?' aria-current="page"':''}>${n}</a>`;
  const navGroups = (L==='ar'||L==='en') ? [
    [en?'Gold':'الذهب', ['gold-21k','gold-24k','gold-22k','gold-18k','gold-bars','used-gold-price','gold-coin-price','uae-gold-markets']],
    [en?'Tools':'الأدوات', ['gold-calculator','gold-bar-calculator','gold-shop-comparison','gold-portfolio','gold-resale-calculator','gold-weight-converter','gold-melt-value-calculator','price-alerts','zakat-calculator']],
    [en?'Markets':'الأسواق', ['gold-rate-today','gold-price-usd','silver','silver-egypt','silver-saudi','egp-exchange-rates','tahweel-folous','gcc','gold-rate-inr','gold-rate-pkr']],
    [en?'Guides':'المحتوى', ['articles','gold-forecast','gold-price-yesterday','history','assistant']]
  ] : null;
  const nav = navGroups ? `<li class="nav-home">${navLink(['',en?'Home':'الرئيسية'])}</li>` + navGroups.map(([name,slugs])=>{
    const items=slugs.map(slug=>NAV[L].find(([s])=>s===slug)).filter(Boolean);
    return `<li class="nav-group"><details${items.some(([s])=>p.slug===s||p.slug.startsWith(s+'/'))?' class="nav-active"':''}><summary>${name}<span class="nav-chevron" aria-hidden="true"></span></summary><ul class="nav-dropdown">${items.map(item=>`<li>${navLink(item)}</li>`).join('')}</ul></details></li>`;
  }).join('') : NAV[L].map(item=>`<li>${navLink(item)}</li>`).join('');
  // روابط التحويل لكل لغة: تحافظ على الدولة/العيار/الدولار لو فيه مقابل، وإلا لرئيسية اللغة
  const langUrlFor = lg => {
    const home = LANG_HOME[lg] || '';
    if (p.dollar) {
      const ds = ctry ? (ctry === 'uae' ? 'dollar-uae' : `dollar-${ctry}`) : 'dollar';
      if (lg === 'ar') return url('ar', (!ctry || ctry === 'uae' || AR_CTRIES.has(ctry)) ? ds : home);
      return url('en', ds);
    }
    if (ctry) {
      const ks = sub ? sub.replace('gold-', '').replace('k', '') : '';
      const goldSlug = () => (ctry === 'uae' ? (ks ? `gold-${ks}k` : '') : ctry + (ks ? `/gold-${ks}k` : ''));
      if (lg === 'ar') return url('ar', ctry === 'uae' || AR_CTRIES.has(ctry) ? goldSlug() : home);
      if (lg === 'en') return url('en', goldSlug());
      const pc = PILOT_CTRY[lg];
      if (pc && pc[0] === ctry) {
        // German and Spanish have one page per country, not a karat page each.
        if (lg === 'de' || lg === 'es' || lg === 'fr' || lg === 'pt' || lg === 'ja' || lg === 'ko') return url(lg, pc[1]);
        if (lg === 'tr') return url('tr', ks ? `turkiye/${ks}-ayar-altin` : 'turkiye');
        return url(lg, pc[1] + (ks ? `/${ks}-karat` : ''));
      }
      return url(lg, home);
    }
    if ((lg === 'ar' || lg === 'en') && p.alt) return url(lg, p.slug);
    return url(lg, home);
  };
  const langUrls = Object.fromEntries(LANGS.map(([lg]) => [lg, langUrlFor(lg)]));
  const langSel = `<select id="langsel" class="ctry" aria-label="${L === 'ar' ? 'اللغة' : L === 'de' ? 'Sprache' : L === 'es' ? 'Idioma' : L === 'fr' ? 'Langue' : L === 'pt' ? 'Idioma' : L === 'ja' ? '言語' : L === 'ko' ? '언어' : 'Language'}">${LANGS.map(([lg, nm]) => `<option value="${lg}"${lg === L ? ' selected' : ''}>${nm}</option>`).join('')}</select>`;
  // زر التبديل بين صفحة الذهب وصفحة الدولار لنفس الدولة (في الاتجاهين)
  let toggle = '', toggleM = '';
  if (p.dollar) {
    const backUrl = ctry && CNAMES[ctry]
      ? ((L === 'ar' && (ctry === 'uae' || AR_CTRIES.has(ctry))) ? url('ar', ctry === 'uae' ? '' : ctry) : url('en', ctry === 'uae' ? '' : ctry))
      : url(L === 'ar' ? 'ar' : 'en', '');
    const backLabel = ctry && CNAMES[ctry]
      ? (L === 'ar' ? `سعر الذهب في ${CNAMES[ctry][0]}` : `Gold price in ${CNAMES[ctry][1]}`)
      : (L === 'ar' ? 'أسعار الذهب' : 'Gold prices');
    toggle = `<div class="page-toggle"><a href="${backUrl}">🪙 ${backLabel}</a></div>`;
    toggleM = `<a class="page-toggle-m" href="${backUrl}" aria-label="${backLabel}">🪙</a>`;
  } else if (ctry && CNAMES[ctry] && ctry !== 'usa') {
    const ds = ctry === 'uae' ? 'dollar-uae' : `dollar-${ctry}`;
    const du = (L === 'ar' && (ctry === 'uae' || AR_CTRIES.has(ctry))) ? url('ar', ds) : url('en', ds);
    const dLabel = L === 'ar' ? `سعر الدولار في ${CNAMES[ctry][0]}` : `Dollar price in ${CNAMES[ctry][1]}`;
    toggle = `<div class="page-toggle"><a href="${du}"><span aria-hidden="true">$</span> ${dLabel}</a></div>`;
    toggleM = `<a class="page-toggle-m" href="${du}" aria-label="${dLabel}"><span aria-hidden="true">$</span></a>`;
  }
  const modeNames = {ar:['أسعار الذهب','أسعار الدولار'],en:['Gold prices','Dollar prices'],de:['Goldpreise','Dollarpreise'],es:['Precios del oro','Precios del dólar'],fr:["Cours de l'or",'Cours du dollar'],pt:['Cotação do ouro','Cotação do dólar'],ja:['金価格','ドル相場'],ko:['금값','달러 시세'],tr:['Altın fiyatları','Dolar fiyatları'],hi:['सोने की कीमत','डॉलर की कीमत'],ur:['سونے کی قیمت','ڈالر کی قیمت'],id:['Harga emas','Harga dolar'],ms:['Harga emas','Harga dolar'],bn:['সোনার দাম','ডলারের দাম'],tl:['Presyo ng ginto','Presyo ng dolyar']}[L] || ['Gold prices','Dollar prices'];
  const modeCountry = ctry && CNAMES[ctry] ? ctry : 'uae';
  const modeLang = L === 'ar' && (modeCountry === 'uae' || AR_CTRIES.has(modeCountry)) ? 'ar' : 'en';
  const modeGold = url(modeLang, modeCountry === 'uae' ? '' : modeCountry);
  const modeDollar = url(modeLang, modeCountry === 'usa' ? 'dollar' : 'dollar-' + modeCountry);
  toggleM = `<select class="ctry price-mode" id="price-mode" aria-label="${L === 'ar' ? 'نوع الأسعار' : 'Price type'}"><option value="gold"${!p.dollar ? ' selected' : ''} data-url="${modeGold}">${modeNames[0]}</option><option value="dollar"${p.dollar ? ' selected' : ''} data-url="${modeDollar}">${modeNames[1]}</option></select>`;
  const crumbHtml = crumbs.length > 1
    ? `<nav class="crumbs" aria-label="breadcrumb">${crumbs.map(([n, u], i) => i < crumbs.length - 1 ? `<a href="${u}">${n}</a> › ` : `<span>${n}</span>`).join('')}</nav>` : '';
  const footer = L === 'tl'
    ? `<div class="footer-links"><a href="/tl/presyo-ng-ginto/">Presyo ng ginto</a><a href="/en/philippines/">English version</a><a href="/privacy/">Privacy</a></div>
<p>Pinagmulan ng presyo: Swissquote (XAU/USD) · Palitan: open.er-api.com · Ina-update kada 5 minuto.</p>
<p>Hindi kasama ang making charge at buwis. Para sa impormasyon lamang; hindi payo sa pamumuhunan. © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : L === 'ms'
    ? `<div class="footer-links"><a href="/ms/harga-emas/">Harga emas</a><a href="/en/malaysia/">English version</a><a href="/privacy/">Privasi</a></div>
<p>Sumber harga: Swissquote (XAU/USD) · Kadar tukaran: open.er-api.com · Dikemas kini setiap 5 minit.</p>
<p>Harga tidak termasuk upah dan cukai. Untuk maklumat sahaja; bukan nasihat pelaburan. © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : L === 'bn'
    ? `<div class="footer-links"><a href="/bn/sonar-dam/">সোনার দাম</a><a href="/en/bangladesh/">English version</a><a href="/privacy/">গোপনীয়তা</a></div>
<p>মূল্যের উৎস: Swissquote (XAU/USD) · বিনিময় হার: open.er-api.com · প্রতি ৫ মিনিটে হালনাগাদ।</p>
<p>দামে মজুরি ও ভ্যাট অন্তর্ভুক্ত নয়। শুধুমাত্র তথ্যের জন্য; বিনিয়োগ পরামর্শ নয়। © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : L === 'id'
    ? `<div class="footer-links"><a href="/id/harga-emas/">Harga emas</a><a href="/en/indonesia/">English version</a><a href="/privacy/">Privasi</a></div>
<p>Data harga: Swissquote (XAU/USD) · Kurs: open.er-api.com · Diperbarui setiap 5 menit.</p>
<p>Harga belum termasuk ongkos pembuatan dan pajak. Hanya untuk informasi; bukan saran investasi. © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : L === 'ur'
    ? `<div class="footer-links"><a href="/ur/sone-ka-rate/">سونے کا ریٹ</a><a href="/en/pakistan/">English version</a><a href="/privacy/">پرائیویسی</a></div>
<p>قیمتوں کا ذریعہ: Swissquote (XAU/USD) · شرح تبادلہ: open.er-api.com · ہر 5 منٹ میں تازہ کاری۔</p>
<p>قیمتوں میں مزدوری اور ٹیکس شامل نہیں۔ صرف معلومات کے لیے؛ سرمایہ کاری کا مشورہ نہیں۔ © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : L === 'hi'
    ? `<div class="footer-links"><a href="/hi/sone-ka-bhav/">सोने का भाव</a><a href="/en/india/">English version</a><a href="/privacy/">गोपनीयता</a></div>
<p>मूल्य डेटा: Swissquote (XAU/USD) · विनिमय दरें: open.er-api.com · हर 5 मिनट में अपडेट।</p>
<p>कीमतों में मेकिंग चार्ज और GST शामिल नहीं हैं। केवल जानकारी के लिए; निवेश सलाह नहीं। © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : tr
    ? `<div class="footer-links"><a href="/tr/turkiye/">Gram altın</a><a href="/en/turkey/">English version</a><a href="/privacy/">Gizlilik</a></div>
<p>Fiyat verileri: Swissquote (XAU/USD) · Döviz kurları: open.er-api.com · Kaynak zamanı ve fiyat durumunu kontrol edin.</p>
<p>Fiyatlara işçilik ve KDV dahil değildir. Bilgi amaçlıdır; yatırım tavsiyesi değildir. © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : en
    ? `<div class="footer-links"><a href="/en/">Gold price UAE</a><a href="/en/gold-calculator/">Gold calculator</a><a href="/en/gold-bars/">Gold bars</a><a href="/en/embed/">Embed widget</a><a href="/en/articles/">Guides</a><a href="/en/about/">About us</a><a href="/en/methodology/">Methodology</a><a href="/en/corrections/">Corrections</a><a href="/en/contact/">Contact</a><a href="/en/privacy/">Privacy policy</a><a href="/en/terms/">Terms of use</a></div>
<div class="footer-links footer-sites"><strong>Our sites:</strong><a href="https://jobs.maelumatii.com/">Gulf jobs</a><a href="https://mobiles.maelumatii.com/">Phone prices (Arabic)</a><a href="https://tools.maelumatii.com/">Gulf tools (prayer times, converters)</a><a href="https://qahwa.maelumatii.com/">Coffee machine guide (Arabic)</a><a href="https://mawaqitak.tech/">Prayer times (Arabic)</a></div>
<p>${p.dollar?'FX reference: open.er-api.com · Daily source snapshot; see source time and status.':'Spot price data: Swissquote (XAU/USD) · USD/AED fixed peg 3.6725 · Automatic refresh every 5 minutes while the page is open and the source responds; see source time and status.'}</p>
<p>Prices exclude making charges and VAT. For information only — not investment advice. © ${TODAY.slice(0, 4)} maelumatii.com</p>`
    : `<div class="footer-links"><a href="/">سعر الذهب اليوم</a><a href="/history/">أرشيف الأسعار</a><a href="/gcc/">أسعار الذهب في الخليج</a><a href="/embed/">تضمين ودجت الأسعار</a><a href="/about/">من نحن</a><a href="/methodology/">المنهجية والمصادر</a><a href="/corrections/">سياسة التصحيح</a><a href="/contact/">تواصل معنا</a><a href="/privacy/">سياسة الخصوصية</a><a href="/terms/">الشروط والأحكام</a><a href="/en/">English</a></div>
<div class="footer-links footer-sites"><strong>مواقعنا:</strong><a href="https://jobs.maelumatii.com/">وظائف الخليج</a><a href="https://mobiles.maelumatii.com/">أسعار الموبايلات</a><a href="https://tools.maelumatii.com/">أدوات الخليج (مواقيت الصلاة والمحولات)</a><a href="https://qahwa.maelumatii.com/">دليل القهوة الخليجي</a><a href="https://mawaqitak.tech/">مواقيتك</a></div>
<p>${p.dollar?'مرجع الصرف: open.er-api.com · سعر يومي مؤرخ؛ راجع وقت المصدر والحالة.':'مصدر السعر العالمي: Swissquote (XAU/USD) · ربط الدولار بالدرهم&nbsp;3.6725 · تحديث تلقائي كل&nbsp;5&nbsp;دقائق أثناء فتح الصفحة واستجابة المصدر؛ راجع وقت المصدر والحالة.'}</p>
<p>الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة، وهي للاطلاع فقط ولا تمثّل نصيحة استثمارية. © ${TODAY.slice(0, 4)} maelumatii.com</p>`;

  return deEsText(`<!DOCTYPE html>
<html lang="${L}" dir="${L === 'ar' || L === 'ur' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8" />
  ${L==='ar'&&p.slug===''&&!p.file?`<meta name='mitgo-verification' content='ab65209b-62b2-4ab3-9ed1-893664678212' />`:''}
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(p.title)}</title>
  <meta name="description" content="${esc(trimDesc(p.desc))}"${p.descTpl ? ` data-live="${esc(p.descTpl)}"` : ''} />
  <meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow, max-snippet:-1, max-image-preview:large'}" />
  ${p.slug==='404'&&p.file?'':`<link rel="canonical" href="${self}" />
  ${altLinks}`}
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${self}" />
  <meta property="og:title" content="${esc(p.title)}" />
  <meta property="og:description" content="${esc(trimDesc(p.desc))}" />
  <meta property="og:image" content="${SITE}/icons/og-image-v2.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="${tr ? 'tr_TR' : L === 'hi' ? 'hi_IN' : L === 'ur' ? 'ur_PK' : L === 'id' ? 'id_ID' : L === 'bn' ? 'bn_BD' : L === 'tl' ? 'tl_PH' : L === 'ms' ? 'ms_MY' : L === 'fr' ? 'fr_FR' : L === 'pt' ? 'pt_BR' : L === 'ja' ? 'ja_JP' : L === 'ko' ? 'ko_KR' : en ? 'en_AE' : 'ar_AE'}" />
  <meta property="og:site_name" content="${tr ? 'Maelumatii — Altın Fiyatları' : en ? 'Maelumatii Gold' : L === 'fr' ? "Maelumatii — Cours de l'or" : L === 'pt' ? 'Maelumatii — Cotação do ouro' : L === 'ja' ? 'Maelumatii — 今日の金価格' : L === 'ko' ? 'Maelumatii — 오늘의 금시세' : 'معلوماتي للذهب'}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${SITE}/icons/og-image-v2.png" />
  <link rel="manifest" href="/manifest.json" />
  <meta name="theme-color" content="#e8b800" />
  ${(L==='ar'&&p.slug===''&&!p.file)?`<meta name='impact-site-verification' value='ee223c5b-b180-4a88-be01-07f2f845a6a9'>`:''}
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="${tr ? 'Altın' : L === 'hi' ? 'सोना' : L === 'ur' ? 'سونا' : L === 'id' ? 'Emas' : L === 'bn' ? 'সোনা' : L === 'tl' ? 'Ginto' : L === 'ms' ? 'Emas' : en ? 'Gold Prices' : 'ذهب الإمارات'}" />
  <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" href="/icons/icon-96x96.png" type="image/png" />
  ${L === 'ar' || L === 'ur' ? `<link rel="preload" href="${FONTS[0]}" as="font" type="font/woff2" crossorigin />
  ` : ''}<link rel="preload" href="${FONTS[1]}" as="font" type="font/woff2" crossorigin />
  ${body.includes('id="spark"') ? `<link rel="preconnect" href="${SB_URL}" />` : ''}
  <script>try{document.documentElement.setAttribute('data-theme',localStorage.getItem('mael-theme')==='light'?'light':'dark')}catch(e){document.documentElement.setAttribute('data-theme','dark')}</script>
  <link rel="stylesheet" href="/assets/style.css?v=${ASSET_V.css}" />
  ${p.noAds ? '' : '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1982414703735990" crossorigin="anonymous"></script>'}
  ${schema.map(s => `<script type="application/ld+json">${JSON.stringify(s)}</script>`).join('\n  ')}
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.maelumatiiCampaign=function(){try{var q=new URLSearchParams(location.search);var f=function(k){var v=q.get(k);if(!v)return '';v=v.toLowerCase();if(v.length<1||v.length>64)return '';if(!/^[a-z0-9._~-]+$/.test(v))return '';return v};var s=f('utm_source'),m=f('utm_medium'),c=f('utm_campaign');if(!s||!m||!c)return {};return {campaign_source:s,campaign_medium:m,campaign_name:c}}catch(e){return {}}};window.maelumatiiPageLocation=function(){var b=location.origin+location.pathname,c=window.maelumatiiCampaign();return c.campaign_source?b+'?utm_source='+c.campaign_source+'&utm_medium='+c.campaign_medium+'&utm_campaign='+c.campaign_name:b};gtag('set',{page_location:window.maelumatiiPageLocation()});gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});window.maelumatiiAnalyticsGrant=function(){gtag('consent','update',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});gtag('js',new Date());gtag('config','G-Q7K73K3F6R',Object.assign({page_location:window.maelumatiiPageLocation()},window.maelumatiiCampaign()));var g=document.createElement('script');g.async=true;g.src='https://www.googletagmanager.com/gtag/js?id=G-Q7K73K3F6R';document.head.appendChild(g);};
(function(){
var K='maelumatii-consent',V='2',ID='G-Q7K73K3F6R';
var L=((document.documentElement.lang||'ar')+'').slice(0,2).toLowerCase();
var T={
ar:{t:'نستخدم Google Analytics على مواقع maelumatii.com. اختيارك هنا يسري على كل مواقع maelumatii.com لمدة سنة، ورابط «إعدادات التحليلات» في التذييل يغيّره أو يسحبه للجميع. لا يُرسل أي شيء قبل موافقتك.',y:'موافق',n:'لا أوافق',link:'إعدادات التحليلات',cur:'اختيارك الحالي: ',none:'لم تختر بعد',g:'موافق',d:'لا أوافق'},
en:{t:'We use Google Analytics across the maelumatii.com sites. Your choice here applies to all of them for a year, and the "Analytics settings" link in the footer changes or withdraws it for all of them. Nothing is sent before you agree.',y:'Agree',n:'No thanks',link:'Analytics settings',cur:'Current choice: ',none:'No choice yet',g:'granted',d:'declined'},
de:{t:'Wir nutzen Google Analytics auf den maelumatii.com-Websites. Ihre Auswahl hier gilt ein Jahr lang für alle diese Websites; über den Link „Analytics-Einstellungen“ in der Fußzeile ändern oder widerrufen Sie sie für alle. Vor Ihrer Zustimmung wird nichts gesendet.',y:'Zustimmen',n:'Ablehnen',link:'Analytics-Einstellungen',cur:'Aktuelle Auswahl: ',none:'Noch keine Auswahl',g:'zugestimmt',d:'abgelehnt'},
es:{t:'Usamos Google Analytics en los sitios de maelumatii.com. Tu elección aquí vale para todos ellos durante un año; el enlace «Ajustes de analíticas» del pie la cambia o la retira para todos. No se envía nada hasta que aceptes.',y:'Aceptar',n:'Rechazar',link:'Ajustes de analíticas',cur:'Elección actual: ',none:'Aún no hay elección',g:'aceptado',d:'rechazado'}
};
var s=T[L]||T.en;
var G='granted'+V;
function cookieVal(){var p=document.cookie.split('; ');for(var i=0;i<p.length;i++){var q=p[i].split('=');if(q[0]===K)return q[1]}return null}
function cookiesWritable(){try{document.cookie='maelumatii-consent-probe=1;path=/;max-age=60;SameSite=Lax';var ok=document.cookie.indexOf('maelumatii-consent-probe=1')!==-1;document.cookie='maelumatii-consent-probe=;path=/;max-age=0;SameSite=Lax';return ok}catch(e){return false}}
var canCookie=cookiesWritable();
/* The choice is versioned. A grant recorded under the earlier one-site notice stored the bare
   value 'granted'; that value is not consent for the wider set of sites, so it is ignored and the
   banner asks again. A refusal stored 'denied' is kept exactly as it was: no banner, tag off.
   Resolution order: when cookies are writable the cookie is the only source of truth, so a missing
   or expired cookie means "no choice" and the banner asks again rather than resurrecting an older
   localStorage answer. localStorage is read only when cookies are blocked. The cookie holds nothing
   but the answer and exists only to remember it, which is the strictly-necessary case ePrivacy
   allows without consent. It covers the analytics tags only; the AdSense tags are not covered. */
function readChoice(){var v;if(canCookie){v=cookieVal()}else{try{v=localStorage.getItem(K)}catch(e){v=null}}return (v===G||v==='denied')?v:null}
function saveChoice(v){try{localStorage.setItem(K,v)}catch(e){}if(canCookie){try{document.cookie=K+'='+v+';domain=.maelumatii.com;path=/;max-age=31536000;SameSite=Lax;Secure'}catch(e){}}}
function clearAnalyticsCookies(){var names=['_ga','_ga_Q7K73K3F6R'],doms=['','domain=.maelumatii.com;','domain='+location.hostname+';'];for(var i=0;i<names.length;i++){for(var j=0;j<doms.length;j++){try{document.cookie=names[i]+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;'+doms[j]}catch(e){}}}}
function apply(v){
if(v===G){
window['ga-disable-'+ID]=false;
if(window.google_tag_manager){gtag('consent','update',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'})}
else if(typeof window.maelumatiiAnalyticsGrant==='function'){window.maelumatiiAnalyticsGrant()}
}else{
window['ga-disable-'+ID]=true;
clearAnalyticsCookies();
}
}
var openPanel=null;
function panel(mode){
var cur=readChoice();
var d=document.createElement('div');
d.setAttribute('role','dialog');d.setAttribute('aria-label',s.t);
d.setAttribute('dir',(L==='ar'||L==='ur')?'rtl':'ltr');
d.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#161616;color:#fff;font:12.5px/1.5 system-ui,-apple-system,Segoe UI,Tahoma,Arial,sans-serif;padding:9px 14px;display:flex;gap:8px 10px;align-items:center;justify-content:center;flex-wrap:wrap;box-shadow:0 -2px 12px rgba(0,0,0,.28)';
var p=document.createElement('span');p.style.cssText='max-width:640px';
p.textContent=s.t+(mode==='settings'?' '+s.cur+(cur===G?s.g:cur==='denied'?s.d:s.none):'');
var bs='min-width:96px;padding:6px 14px;border-radius:8px;border:1px solid #fff;background:transparent;color:#fff;font:inherit;cursor:pointer';
var b1=document.createElement('button');b1.type='button';b1.style.cssText=bs;b1.textContent=s.y;
var b2=document.createElement('button');b2.type='button';b2.style.cssText=bs;b2.textContent=s.n;
b1.onclick=function(){saveChoice(G);d.remove();apply(G);};
b2.onclick=function(){saveChoice('denied');d.remove();apply('denied');};
d.appendChild(p);d.appendChild(b1);d.appendChild(b2);
document.body.appendChild(d);
return d;
}
function addFooterLink(){
var a=document.createElement('a');
a.href='#';a.textContent=s.link;
a.style.cssText='display:inline-block;margin:8px 0;font-size:12px;opacity:.75;text-decoration:underline;cursor:pointer';
a.onclick=function(e){e.preventDefault();if(!document.querySelector('[role=dialog][data-ga-panel]')){var el=panel('settings');if(el)el.setAttribute('data-ga-panel','1');}};
var f=document.querySelector('footer')||document.body;
if(f!==document.body&&f.lastElementChild){f.insertBefore(a,f.lastElementChild)}else{f.appendChild(a)}
}
function start(){
var cur=readChoice();
if(cur)apply(cur);else{var el=panel('banner');if(el)el.setAttribute('data-ga-panel','1')}
addFooterLink();
}
if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();</script>
</head>
<body${/data-(?:k-chg|day-move)=/.test(body) ? ` data-dgjg-days="${dgjgPack(ctx.dgjgDays)}"` : ''} data-silver-country="${p.silverMarket||''}" data-ctry="${p.ctry || ctry}" data-market-zone="${MARKET_CONFIG[p.ctry || p.silverMarket || ctry]?.timezone||'Asia/Dubai'}" data-display-zone="" data-sub="${sub}"${p.fixed ? ' data-fixed="1"' : ''}${p.dollar ? ' data-dollar="1"' : ''} data-av-weight="${ASSET_V.weight}" data-av-resale="${ASSET_V.resale}" data-av-alerts="${ASSET_V.alerts}" data-av-assist="${ASSET_V.assist}" data-av-kb="${ASSET_V.kb}">
<header class="site-header"><div class="container"><div class="header-inner">
  <a href="${url(L, langHome)}" class="logo" aria-label="${L === 'ar' ? 'معلوماتي للذهب، الرئيسية' : 'Maelumatii Gold, home'}"><img src="/icons/icon-72x72.png" alt="" width="28" height="28" /><span>${tr ? 'Altın Fiyatları' : L === 'hi' ? 'सोने का भाव' : L === 'ur' ? 'سونے کا ریٹ' : L === 'id' ? 'Harga Emas' : L === 'bn' ? 'সোনার দাম' : L === 'tl' ? 'Presyo ng Ginto' : L === 'ms' ? 'Harga Emas' : en ? 'Maelumatii Gold' : L === 'ar' ? 'معلوماتي للذهب' : 'أسعار الذهب اليوم'}</span></a>
  ${toggle}
  <div class="header-side"><span class="header-time" id="live-time"></span>${toggleM}<button type="button" class="hdr-more" id="hdr-more" aria-expanded="false" aria-label="${L === 'ar' ? 'اللغة والدولة ونوع السعر' : L === 'de' ? 'Sprache, Land und Preisart' : L === 'es' ? 'Idioma, país y tipo de precio' : 'Language, country and price type'}">⚙</button><button type="button" class="theme-toggle" id="theme-toggle" aria-label="${L === 'ar' ? 'التبديل بين المظهر الداكن والفاتح' : L === 'de' ? 'Zwischen dunklem und hellem Design wechseln' : L === 'es' ? 'Cambiar entre tema oscuro y claro' : 'Switch between dark and light theme'}">🌙</button>${langSel}${cselect}</div>
</div></div></header>
<nav class="site-nav${navGroups?' grouped-nav':''}" aria-label="${L === 'ar' ? 'القائمة الرئيسية' : 'Main menu'}"><div class="container"><ul class="nav-list">${nav}</ul></div></nav>
<main><div class="container">
${crumbHtml}
${body}
${p.faq ? `<section class="card-section" id="faq"><h2>${en ? 'Frequently asked questions' : 'أسئلة شائعة'}</h2>${p.faq.map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>` : ''}
</div></main>
<footer class="site-footer"><div class="container">${p.langSwitch ? `<div class="footer-links"><a href="${p.langSwitch[1]}" hreflang="${p.langSwitch[0]}" lang="${p.langSwitch[0]}">${p.langSwitch[2]}</a></div>` : ''}${footer}</div></footer>
<script>window.__AG_AT=${JSON.stringify(ctx.agSourceAt)};window.__FX_AT=${JSON.stringify(ctx.fxSourceAt)};window.__QUOTE=${JSON.stringify(ctx.price)};window.__G=${ctx.g24 ? ctx.g24.toFixed(4) : 'null'};window.__LANGURLS=${JSON.stringify(langUrls)};${p.usesAg ? `window.__AG=${ctx.ag ? ctx.ag.toFixed(4) : 'null'};` : ''}${p.usesFx ? `window.__FX=${JSON.stringify({ INR: ctx.fx.INR, PKR: ctx.fx.PKR, KWD: ctx.fx.KWD, EGP: ctx.fx.EGP, BDT: ctx.fx.BDT, TRY: ctx.fx.TRY, GBP: ctx.fx.GBP, CAD: ctx.fx.CAD, AUD: ctx.fx.AUD, PHP: ctx.fx.PHP, MYR: ctx.fx.MYR, NPR: ctx.fx.NPR, ZAR: ctx.fx.ZAR, IQD: ctx.fx.IQD, MAD: ctx.fx.MAD, DZD: ctx.fx.DZD, IDR: ctx.fx.IDR, THB: ctx.fx.THB, VND: ctx.fx.VND, SGD: ctx.fx.SGD, LKR: ctx.fx.LKR, EUR: ctx.fx.EUR, JPY: ctx.fx.JPY, CHF: ctx.fx.CHF, NGN: ctx.fx.NGN, GHS: ctx.fx.GHS, KES: ctx.fx.KES, MXN: ctx.fx.MXN, BRL: ctx.fx.BRL, CNY: ctx.fx.CNY, LBP: ctx.fx.LBP, TND: ctx.fx.TND, LYD: ctx.fx.LYD, YER: ctx.fx.YER })};` : ''}</script>
<a class="tg-float" href="https://t.me/emaratijob" target="_blank" rel="noopener" aria-label="${L === 'ar' ? 'أسعار الذهب يومياً على تيليجرام' : 'Daily prices on Telegram'}"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M9.04 15.9l-.38 5.36c.55 0 .79-.24 1.08-.52l2.6-2.48 5.38 3.94c.99.55 1.69.26 1.96-.9l3.55-16.64c.32-1.45-.52-2.02-1.47-1.66L1.7 10.8c-1.42.55-1.4 1.34-.24 1.7l5.3 1.65L18.98 5.7c.58-.38 1.1-.17.67.21L9.04 15.9z"/></svg><span>${L === 'ar' ? 'أسعار الذهب يومياً' : 'Daily prices on Telegram'}</span></a>
<div id="chat-widget">
<button type="button" id="chat-fab" aria-expanded="false" aria-label="${L === 'ar' ? 'اسأل مساعد الذهب' : 'Ask the gold assistant'}"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6A8.4 8.4 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg></button>
<div id="chat-panel" class="chat-panel" hidden role="dialog" aria-label="${L === 'ar' ? 'مساعد الذهب' : 'Gold assistant'}">
  <div class="chat-panel-head"><span>🪙 ${L === 'ar' ? 'مساعد الذهب' : 'Gold assistant'}</span><a class="chat-full" href="${url(L === 'ar' ? 'ar' : 'en', 'assistant')}" aria-label="${L === 'ar' ? 'فتح صفحة المساعد' : 'Open assistant page'}">⛶</a><button type="button" class="chat-close" aria-label="${L === 'ar' ? 'إغلاق' : 'Close'}">✕</button></div>
  <div class="chat-log" aria-live="polite"></div>
  <div class="chat-chips"></div>
  <form class="chat-form"><input class="chat-in" type="text" autocomplete="off" placeholder="${L === 'ar' ? 'اسأل عن أسعار الذهب…' : 'Ask about gold prices…'}" aria-label="${L === 'ar' ? 'سؤالك' : 'Your question'}" /><button type="submit">${L === 'ar' ? 'اسأل' : 'Ask'}</button></form>
</div>
</div>
<script src="/assets/app.js?v=${ASSET_V.js}" defer></script>
${body.includes('id="transfer-tool"') ? `<script src="/assets/transfer.js?v=${ASSET_V.transfer}" defer></script>` : ''}
${body.includes('id="quote-comparison-tool"')||body.includes('id="bar-calculator-tool"') ? `<script src="/assets/quote-tools.js?v=${ASSET_V.quoteTools}" defer></script>` : ''}
${body.includes('id="portfolio-tool"') ? `<script src="/assets/portfolio.js?v=${ASSET_V.portfolio}" defer></script>` : ''}
${body.includes('id="gold-history"') ? `<script src="/assets/history.js?v=${ASSET_V.history}" defer></script>` : ''}
${p.assistant ? `<script src="/assets/assistant-kb.js?v=${ASSET_V.kb}" defer></script>\n<script src="/assets/assistant.js?v=${ASSET_V.assist}" defer></script>` : ''}
</body>
</html>`, L);
}

// ── Build ─────────────────────────────────────────────────────
async function write(file, content) {
  const f = path.join(OUT, file);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, content);
}

async function copyDir(src, dst) {
  await fs.mkdir(dst, { recursive: true });
  for (const e of await fs.readdir(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    e.isDirectory() ? await copyDir(s, d) : await fs.copyFile(s, d);
  }
}

let agSourceAt=null,fxSourceAt=null;
async function loadSilver() {
  try { const q = await fetchXAG(); agSourceAt=q.sourceAt||null;return q.usd > 1 ? q.usd * AED / TROY : null; }
  catch (e) { console.warn('silver failed:', e.message); return null; }
}
async function loadFX() {
  try { const d = await getJSON('https://open.er-api.com/v6/latest/USD'); fxSourceAt=d.time_last_update_unix?new Date(d.time_last_update_unix*1000).toISOString():null;return d.rates || {}; }
  catch (e) { console.warn('fx failed:', e.message); return {}; }
}

const price = await loadPrice();
if (price.g24 == null && process.env.ALLOW_EMPTY_PRICE !== '1') { console.error('No live or stored gold price available. Aborting build so empty pages are not deployed.'); process.exit(1); }
const daily = process.env.FAKE_HISTORY ? JSON.parse(await fs.readFile(process.env.FAKE_HISTORY, 'utf8')) : await loadDaily();
let ag = await loadSilver(), fx = await loadFX();
if (process.env.FAKE_PRICE) { price.g24 = +process.env.FAKE_PRICE; price.at = new Date().toISOString(); price.sourceAt=price.at; ag = 49.25 * AED / TROY; fx = { INR: 95.0, PKR: 281.5, AED: 3.6725, KWD: 0.3065 }; }
const ctx = makeCtx(price, daily, { ag, fx });
ctx.agSourceAt=agSourceAt;ctx.fxSourceAt=fxSourceAt;
// DGJG suggested retail price: fetched once per build, cached in data/dgjg-last.json as the last good read.
let retail=null, retailStale=false;
try {
  const d = await fetchDgjg();
  retail = { karats: d.karats, readAt: d.readAt, source: d.source, sourceNote: d.sourceNote };
  await fs.writeFile('data/dgjg-last.json', JSON.stringify(retail, null, 1) + '\n');
} catch (e) {
  console.warn('retail failed:', e.message);
  try {
    const last = JSON.parse(await fs.readFile('data/dgjg-last.json', 'utf8'));
    if (last && last.karats && last.karats[24] > 0) { retail = last; retailStale = true; }
  } catch (e2) { console.warn('retail: no last good read'); }
}
ctx.retail = retail ? { ...retail, stale: retailStale } : null;
// Our own archive of the DGJG price. The source has no past days to ask for, so each fresh read is kept.
ctx.dgjgHistory = await recordDgjg(retailStale ? null : retail);
ctx.dgjgDays = dgjgDays(ctx.dgjgHistory);
// Vietnam SJC market price: same pattern, last good read kept in data/vn-sjc-last.json.
let vnSjc=null, vnStale=false;
try {
  const v = await fetchSjc();
  vnSjc = v;
  await fs.writeFile('data/vn-sjc-last.json', JSON.stringify(v, null, 1) + '\n');
} catch (e) {
  console.warn('vn sjc failed:', e.message);
  try {
    const last = JSON.parse(await fs.readFile('data/vn-sjc-last.json', 'utf8'));
    if (last && last.sellPerGram > 0) { vnSjc = last; vnStale = true; }
  } catch (e2) { console.warn('vn sjc: no last good read'); }
}
ctx.vnSjc = vnSjc ? { ...vnSjc, stale: vnStale } : null;
if (vnSjc) console.log('vn SJC sell/g:', vnSjc.sellPerGram, vnStale ? '(last good read)' : '(fresh)');
if (retail) console.log('retail DGJG 24K:', retail.karats[24], retailStale ? '(last good read)' : '(fresh)');
ctx.countryHistory = await loadCountryHistory(TODAY);
fillArticleTokens(ARTICLES, ctx.countryHistory, TODAY);
console.log('price 24k:', price.g24 ? price.g24.toFixed(2) : 'n/a', '| days in archive:', daily.length);

await fs.rm(OUT, { recursive: true, force: true });
// الملفات ممكن تكون جوه فولدرات (static/ و assets/) أو كلها جنب بعض (لو اترفعت من المتصفح)
const exists = async p => !!(await fs.stat(p).catch(() => null));
async function place(name, dirs, dest) {
  for (const d of dirs) {
    const src = path.join(d, name);
    if (await exists(src)) { await fs.mkdir(path.dirname(dest), { recursive: true }); await fs.copyFile(src, dest); return; }
  }
  throw new Error('missing file: ' + name);
}
for (const f of ['style.css', 'app.js', 'assistant.js', 'alerts.js', 'resale.js', 'weight.js']) await place(f, ['assets', '.'], path.join(OUT, 'assets', f));

const priceStateJs=(await fs.readFile('price-state.mjs','utf8')).replace(/^export /gm,'')+'\n'+(await fs.readFile('silver-core.mjs','utf8')).replace(/^export /gm,'')+'\n'+(await fs.readFile('currency-core.mjs','utf8')).replace(/^export /gm,'')+'\n'+(await fs.readFile('melt-core.mjs','utf8')).replace(/^import .*$/gm,'').replace(/^export /gm,'');
const browserApp=await fs.readFile(path.join(OUT,'assets','app.js'),'utf8');
const dgjgJs=(await fs.readFile('dgjg-move.mjs','utf8')).replace(/^export /gm,'');
await fs.writeFile(path.join(OUT,'assets','app.js'),'(function(){'+priceStateJs+'\n'+dgjgJs+'\n'+browserApp+'})();');

/* قاعدة معرفة المساعد: تُبنى من مقالات الموقع وأسئلتها الشائعة (استرجاع نصي داخل المتصفح) */
{
  const stripH = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const cut = (s, n = 240) => (s.length <= n ? s : s.slice(0, n).replace(/\s\S*$/, '') + '…');
  const kbFrom = (arr, lang) => arr.flatMap(a => {
    const u = url(lang, 'articles/' + a.slug);
    const out = [{ t: stripH(a.h1 || a.title), d: cut(stripH(a.intro || a.desc), 600), u }];
    for (const match of String(a.body || '').matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) { const text = stripH(match[1]); if (text.length > 80) out.push({t: stripH(a.h1 || a.title), d: cut(text, 700), u}); }
    for (const [q, ans] of (a.faq || [])) out.push({ t: stripH(q), d: cut(stripH(ans)), u });
    return out;
  });
  const GUIDE_SLUGS = new Set(['us-gold-tax-reporting-guide','uk-gold-vat-cgt-hallmark-guide','germany-gold-vat-tax-cash-rules','gold-buying-rules-us-uk-germany','gold-glossary','gold-price-history-timeline','gold-premium-breakeven-calculator','gold-melt-value-calculator','gold-melt-value-calculator-uk','gold-melt-value-calculator-eur'].concat(Object.values(TRAVEL_SLUGS)).concat(SEO_SLUGS));
  const guideKb = lang => pages(ctx).filter(p => p.lang === lang && GUIDE_SLUGS.has(p.slug)).flatMap(p => {
    const u = url(p.lang, p.slug), t = stripH((p.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || p.title);
    const out = [{ t, d: cut(stripH(p.desc), 600), u }];
    let hd = ''; for (const m of String(p.body).matchAll(/<(h[23]|p|dd)[^>]*>([\s\S]*?)<\/\1>/gi)) { const text = stripH(m[2]); if (m[1][0] === 'h') { hd = text; continue; } if (text.length > 80 && !/^Checked |^Not legal/i.test(text)) out.push({ t: hd ? t + ': ' + hd : t, d: cut(text, 700), u }); }
    return out.slice(0, 40);
  });
  const kbJs = 'window.__KB_AR=' + JSON.stringify(kbFrom(ARTICLES, 'ar')) + ';window.__KB_EN=' + JSON.stringify(kbFrom(ARTICLES_EN, 'en').concat(guideKb('en'))) + ';';
  await fs.writeFile(path.join(OUT, 'assets', 'assistant-kb.js'), kbJs);
}
for (const f of ['sw.js', 'manifest.json', 'ads.txt', 'app-ads.txt', '_headers', '_redirects']) await place(f, ['static', '.'], path.join(OUT, f));
for (const s of [72, 96, 128, 144, 152, 192, 384, 512]) {
  const f = `icon-${s}x${s}.png`;
  await place(f, ['static/icons', 'icons', '.'], path.join(OUT, 'icons', f));
}
await place('og-image-v2.png', ['static/icons', 'icons', '.'], path.join(OUT, 'icons', 'og-image-v2.png'));
await place('favicon.ico', ['.'], path.join(OUT, 'favicon.ico'));
for (const f of FONTS) await place(path.basename(f).replace('.v531', ''), ['.'], path.join(OUT, f));
await place('cairo-LICENSE.txt', ['.'], path.join(OUT, 'fonts', 'cairo-LICENSE.txt'));

// رقم نسخة من محتوى الملف نفسه: أي تعديل في السكريبت أو التصميم يغيّر الرابط، فالمتصفح يجيب النسخة الجديدة فوراً
const hashOf = async f => crypto.createHash('md5').update(await fs.readFile(path.join(OUT, 'assets', f))).digest('hex').slice(0, 10);
ASSET_V.weight = await hashOf('weight.js'); ASSET_V.resale = await hashOf('resale.js'); ASSET_V.alerts = await hashOf('alerts.js'); ASSET_V.js = await hashOf('app.js'); ASSET_V.css = await hashOf('style.css'); ASSET_V.assist = await hashOf('assistant.js'); ASSET_V.kb = await hashOf('assistant-kb.js');
const dsRows=ctx.countryHistory.rows||[];
const dsMeta={license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',citation:'Maelumatii, Gold price history dataset: daily XAU/USD gram price and same-date exchange rates. '+SITE+'/en/gold-history-data/ (CC BY 4.0)',homepage:SITE+'/en/gold-history-data/',updated:dsRows.length?dsRows[dsRows.length-1].day:null,rowCount:dsRows.length};
await fs.writeFile(path.join(OUT,'assets','gold-history.json'),JSON.stringify({source:ctx.countryHistory.source,method:ctx.countryHistory.method,...dsMeta,rows:dsRows}));
await fs.mkdir(path.join(OUT,'assets','history'),{recursive:true});for(const cur of new Set(ctx.markets.map(m=>m.currency))){const csv=historyCsv(ctx.countryHistory,cur,TODAY);if(csv.split('\n').length>3)await fs.writeFile(path.join(OUT,'assets','history',cur.toLowerCase()+'-30d.csv'),csv);}
const historyJs='(function(){'+(await fs.readFile('history-core.mjs','utf8')).replace(/^export /gm,'')+'\n'+await fs.readFile('history-client.js','utf8')+'})();';
await fs.writeFile(path.join(OUT,'assets','history.js'),historyJs);
ASSET_V.history=await hashOf('history.js'); ASSET_V.historydata=await hashOf('gold-history.json');
const portfolioJs='(function(){'+priceStateJs+'\n'+(await fs.readFile('portfolio-core.mjs','utf8')).replace(/^export /gm,'')+'\n'+await fs.readFile('portfolio-client.js','utf8')+'})();';
await fs.writeFile(path.join(OUT,'assets','portfolio.js'),portfolioJs);
ASSET_V.portfolio=await hashOf('portfolio.js');
const quoteToolsJs='(function(){'+(await fs.readFile('quote-tools-core.mjs','utf8')).replace(/^export /gm,'')+'\n'+await fs.readFile('quote-tools-client.js','utf8')+'})();';
await fs.writeFile(path.join(OUT,'assets','quote-tools.js'),quoteToolsJs);
ASSET_V.quoteTools=await hashOf('quote-tools.js');
await fs.writeFile(path.join(OUT,'assets','transfer.js'),await fs.readFile('transfer-client.js','utf8'));
ASSET_V.transfer=await hashOf('transfer.js');

// ---------- ad units (AdSense, 9 Dec 2026) ----------
// Auto ads already loads from the head on every page. These are the hand-placed responsive units:
// no data-page-url, no fixed size, no reserved height. A unit is added only where the placement rules
// allow it, never under a heading, never inside a table and never above the fold on the home page.
// Manual in-page ad unit removed at the owner's request (2026-12-12).
// Auto ads stay on: the adsbygoogle.js loader in the head is untouched.
const AD_UNIT = '';
const mainText = html => { const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/); if (!m) return ''; return m[1].replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' '); };
const wordCount = html => mainText(html).split(/\s+/).filter(Boolean).length;
// Insert after the nth closing paragraph of the article body, skipping the date/note lines and the table of contents.
function afterNthParagraph(body, n) {
  let start = body.indexOf('<article');
  if (start < 0) return -1;
  const nav = body.indexOf('</nav>', start);
  let i = nav > 0 ? nav : start, seen = 0;
  while (true) {
    const j = body.indexOf('</p>', i);
    if (j < 0) return -1;
    seen++;
    if (seen === n) return j + 4;
    i = j + 4;
  }
}
function placeAds(html, isHome) {
  if (wordCount(html) < 400) return html;                    // short pages carry no unit at all
  const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  if (!m) return html;
  const main = m[1];
  if (isHome) {
    // one unit after the first content block, nothing above the fold
    const s = main.indexOf('</section>');
    if (s < 0) return html;
    const at = m.index + m[0].indexOf(main) + s + '</section>'.length;
    return html.slice(0, at) + AD_UNIT + html.slice(at);
  }
  if (/<article class="card-section"/.test(main)) {
    // article: one unit after the second paragraph; a second one after the middle section on long pieces
    const p2 = afterNthParagraph(main, 2);
    if (p2 < 0) return html;
    let out = main.slice(0, p2) + AD_UNIT + main.slice(p2);
    const art = main.slice(main.indexOf('<article'), main.indexOf('</article>') + 10);
    const artWords = art.replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    if (artWords > 800) {
      const hs = [...out.matchAll(/<h2[\s>]/g)].map(x => x.index);
      if (hs.length >= 2) {
        const mid = Math.floor(out.length / 2);
        const next = hs.find(i => i > mid);
        if (next && next > 0) out = out.slice(0, next) + AD_UNIT + out.slice(next);
      }
    }
    { const st = m.index + m[0].indexOf(main); return html.slice(0, st) + out + html.slice(st + main.length); }
  }
  if (/<table class="data-table responsive-prices google-anno-skip"/.test(main)) {
    // price page: one unit directly under the price table, one before the related links at the end
    const t = main.indexOf('</table>', main.indexOf('<table class="data-table responsive-prices google-anno-skip"'));
    if (t < 0) return html;
    let out = main.slice(0, t + 8) + AD_UNIT + main.slice(t + 8);
    const rel = out.lastIndexOf('<section class="card-section"');
    const linkCard = out.lastIndexOf('link-card');
    if (linkCard > 0) {
      const secStart = out.lastIndexOf('<section', linkCard);
      if (secStart > 0 && secStart > t) out = out.slice(0, secStart) + AD_UNIT + out.slice(secStart);
    }
    { const st = m.index + m[0].indexOf(main); return html.slice(0, st) + out + html.slice(st + main.length); }
  }
  return html;   // category, list, archive and search pages carry none
}

const list = pages(ctx);
const sitemap = [];
for (const p of list) {
  let html = p.raw ? p.body : layout(p, ctx);
  if (!p.noAds) html = placeAds(html, !p.slug || p.slug === '' ? true : false);
  await write(p.file || path.join(url(p.lang, p.slug), 'index.html'), html);
  if (!p.noindex && !p.file) sitemap.push(p);
}

const smUrlEntry = p => {
  const alts = p.alts
    ? p.alts.map(([h, u]) => `\n    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE + u}"/>`).join('')
    : p.alt ? ['ar', 'en'].map(l => `\n    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE + url(l, p.slug)}"/>`).join('') +
    `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE + url('ar', p.slug)}"/>`
    : `\n    <xhtml:link rel="alternate" hreflang="${p.lang}" href="${SITE + url(p.lang, p.slug)}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE + url(p.lang, p.slug)}"/>`;
  return `  <url>\n    <loc>${SITE + url(p.lang, p.slug)}</loc>\n    <lastmod>${p.lastmod || TODAY}</lastmod>${alts}\n  </url>`;
};
// Sitemap index: sitemap.xml lists child files sitemap-1.xml, sitemap-2.xml, ...
// Children are real, distinct files, so a child number that does not exist is a 404 instead of
// a duplicate of the whole list (the defect the old sitemap.xml?page=N submissions hit).
for (const f of await fs.readdir(OUT)) if (/^sitemap(-\d+)?\.xml$/.test(f)) await fs.unlink(path.join(OUT, f));
const SM_CHUNK = 500;
const smChildren = [];
for (let i = 0; i < sitemap.length; i += SM_CHUNK) {
  const part = sitemap.slice(i, i + SM_CHUNK);
  const name = `sitemap-${smChildren.length + 1}.xml`;
  await write(name, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${part.map(smUrlEntry).join('\n')}\n</urlset>\n`);
  smChildren.push(name);
}
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${smChildren.map(n => `  <sitemap>\n    <loc>${SITE}/${n}</loc>\n    <lastmod>${TODAY}</lastmod>\n  </sitemap>`).join('\n')}\n</sitemapindex>\n`);
// JSON feed of latest gold & silver reference rates across key markets
{
  const feedCurs = ['AED', 'SAR', 'KWD', 'QAR', 'OMR', 'BHD', 'EGP', 'USD', 'INR', 'PKR'];
  const prices = {};
  for (const c of feedCurs) {
    const r = ctx.rateOf(c);
    if (!r || !ctx.g24) continue;
    const g24 = ctx.g24 / ctx.AED * r;
    const dec = r < 10 ? 3 : r > 20 ? 2 : 2;
    prices[c] = {
      g24: +g24.toFixed(dec),
      g22: +(g24 * 22 / 24).toFixed(dec),
      g21: +(g24 * 21 / 24).toFixed(dec),
      g18: +(g24 * 18 / 24).toFixed(dec),
      oz: +(g24 * TROY).toFixed(dec),
      silver_g: ctx.ag ? +((ctx.ag / ctx.AED) * r).toFixed(dec) : null,
    };
  }
  await write('gold-feed.json', JSON.stringify({
    source: 'maelumatii.com',
    updatedAt: ctx.price.sourceAt || new Date().toISOString(),
    builtAt: new Date().toISOString(),
    currency_unit: 'per gram (raw spot reference, excl. making & VAT)',
    prices,
  }, null, 2) + '\n');
}
// Price facts for the reconciliation guard (tests/reconcile.mjs): the exact spot price, troy constant and
// currency rates this build converted with. Written to dist so the check can verify the pages independently.
{
  const rates = {};
  for (const [c, r] of Object.entries(ctx.PEG || {})) if (r > 0) rates[c] = r;
  for (const [c, r] of Object.entries(fx || {})) if (r > 0) rates[c] = r;
  await write('assets/price-facts.json', JSON.stringify({
    builtAt: new Date().toISOString(),
    sourceAt: ctx.price.sourceAt || null,
    quoteAt: ctx.price.quoteAt || null,
    fetchedAt: ctx.price.fetchedAt || null,
    xauUsd: ctx.price.usd ?? null,
    priceIsStored: !!ctx.price.storedAt,
    troy: TROY,
    aedPeg: AED,
    g24Aed: ctx.g24,
    rates,
  }, null, 2) + '\n');
}
// RSS 2.0 feed of latest weekly report, daily closes, and recent Arabic articles
{
  const xmlEsc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rssItems = [];
  if (daily.length >= 7) {
    const last = daily[daily.length - 1];
    rssItems.push({
      title: `التقرير الأسبوعي لأسعار الذهب (${last.day}) — عيار 24 عند ${fmt(last.close)} درهم`,
      link: `${SITE}/weekly-gold-report/`,
      desc: `أغلق غرام الذهب عيار 24 في الإمارات عند ${fmt(last.close)} درهم وعيار 21 عند ${fmt(last.close * 21 / 24)} درهم.`,
      pubDate: new Date(last.day + 'T18:00:00Z').toUTCString(),
    });
  }
  for (const d of daily.filter(x => x.n >= 3).slice(-7).reverse()) {
    rssItems.push({
      title: `سعر الذهب يوم ${d.day}: عيار 24 = ${fmt(d.close)} درهم · عيار 21 = ${fmt(d.close * 21 / 24)} درهم`,
      link: `${SITE}/history/${d.day}/`,
      desc: `الافتتاح ${fmt(d.open)}، الأعلى ${fmt(d.high)}، الأدنى ${fmt(d.low)}، الإغلاق ${fmt(d.close)} درهم للغرام عيار 24.`,
      pubDate: new Date(d.day + 'T17:00:00Z').toUTCString(),
    });
  }
  for (const a of ARTICLES.slice().sort((x, y) => (y.datePublished || '').localeCompare(x.datePublished || '')).slice(0, 12)) {
    const dt = a.dateModified || a.datePublished || TODAY;
    rssItems.push({
      title: a.h1 || a.title,
      link: `${SITE}/articles/${a.slug}/`,
      desc: a.desc || a.intro || '',
      pubDate: new Date(dt + 'T12:00:00Z').toUTCString(),
    });
  }
  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n<title>أسعار الذهب في الإمارات — متابعة يومية وأدلة السبائك والعيارات</title>\n<link>${SITE}/</link>\n<atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>\n<description>متابعة يومية لأسعار الذهب والفضة والسبائك في الإمارات ودبي والتقرير الأسبوعي ومقالات الادخار بالذهب.</description>\n<language>ar</language>\n<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${rssItems.map(it => `<item><title>${xmlEsc(it.title)}</title><link>${it.link}</link><guid isPermaLink="true">${it.link}</guid><pubDate>${it.pubDate}</pubDate><description>${xmlEsc(it.desc)}</description></item>`).join('\n')}\n</channel>\n</rss>\n`;
  await write('feed.xml', rssXml);
}
await write('_routes.json', JSON.stringify({ version: 1, include: ['/api/*', ...EDGE_ROUTES], exclude: [] }) + '\n');
await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
await write('e4a9f2c8b1d047e6a3c58f12d9e7b401.txt', 'e4a9f2c8b1d047e6a3c58f12d9e7b401\n');
// llms.txt — ملف تعريفي لبرامج الذكاء الاصطناعي الزاحفة (مثل robots.txt لكن للنماذج)
const llmsArticles = sitemap.filter(p => p.slug.startsWith('articles/'));
const llmsCountries = sitemap.filter(p => p.lang === 'en' && Object.prototype.hasOwnProperty.call(CNAMES, p.slug));
await write('llms.txt', `# Gold Prices Today (maelumatii.com)\n\n> Live gold prices in 44 countries and 40+ currencies, in 9 languages: per gram, tola, ounce and kilo for karats 24K, 22K, 21K and 18K, with visible source timestamps and freshness status, plus gold and zakat calculators, a free gold/currency search assistant, and localized buying guides. The chat widget retrieves passages from ${ARTICLES.length + ARTICLES_EN.length} articles and FAQs; it is not a general-purpose language model.\n\n## Core tools\n\n- [Gold price in UAE (Arabic)](${SITE}/): الصفحة الرئيسية بالعربية\n- [Gold price in UAE (English)](${SITE}/en/): live 24K/22K/21K/18K gram prices\n- [Gold price by emirate](${SITE}/en/uae-gold-markets/): Dubai, Abu Dhabi, Sharjah, Ajman, and the gold souks\n- [Gold coin price in the UAE](${SITE}/en/gold-coin-price/): 8 g pound, pavan, British sovereign\n- [Used gold price in the UAE](${SITE}/en/used-gold-price/): metal value and typical deductions\n- [Gold rate yesterday](${SITE}/en/gold-price-yesterday/): Dubai shop price and raw close, last 10 days\n- [Gold calculator](${SITE}/en/gold-calculator/): with making charges and VAT
- [Gold monthly savings (DCA) calculator](${SITE}/en/gold-dca-calculator/): plan monthly bullion accumulation
- [Gold price JSON feed](${SITE}/gold-feed.json): latest 24K/22K/21K/18K spot references across 10 currencies
- [Gold RSS feed](${SITE}/feed.xml): daily archive, weekly report, and Arabic gold guides\n- [Gold weight converter](${SITE}/en/gold-weight-converter/): metric/troy units and fine gold\n- [Gold resale calculator](${SITE}/en/gold-resale-calculator/): net offers and break-even\n- [Price alerts](${SITE}/en/price-alerts/): device-only targets while the site is open\n- [Zakat calculator](${SITE}/en/zakat-calculator/): nisab and zakat due\n- [Gold bar prices](${SITE}/en/gold-bars/): 1 g to 1 kg\n- [Gold price in USD](${SITE}/en/gold-price-usd/): live XAU/USD ounce\n- [US dollar rate](${SITE}/en/dollar/): USD vs 40 currencies\n- [Silver price](${SITE}/en/silver/)\n- [Gulf comparison](${SITE}/en/gcc/): 6 GCC countries side by side\n- [Gold forecast](${SITE}/en/gold-forecast/): trend and drivers\n- [Price history](${SITE}/history/): daily archive\n- [Embed live gold price widget](${SITE}/en/embed/): free iframe ticker for blogs and websites\n- [Gold assistant](${SITE}/en/assistant/): ask any gold or currency question\n\n## Gold prices by country (English)\n\n${llmsCountries.map(p => `- [${p.title}](${SITE}${url(p.lang, p.slug)})`).join('\n')}\n\n## Guides and articles\n\n${llmsArticles.map(p => `- [${p.title}](${SITE}${url(p.lang, p.slug)})`).join('\n')}\n\n## Data sources\n\nDubai shop price (UAE pages): suggested retail price of the Dubai Jewellery Group (DGJG, dubaicityofgold.com), read several times a day; current values at ${SITE}/api/retail. Spot price: Swissquote (XAU/USD), with source time and freshness status; automatic refresh is not guaranteed. Exchange rates: open.er-api.com. Prices exclude making charges and local taxes; content is informational, not investment advice.\n`);
console.log(`built ${list.length} pages, ${sitemap.length} in sitemap → ${OUT}/`);
// Reconciliation guard: fails the build when a country's karat ladder does not reconcile to its own 24K
// value, or when 24K does not reconcile to spot gold (XAU) within tolerance. Also runs standalone as tests/reconcile.mjs.
try {
  const { check } = await import('./tests/reconcile.mjs');
  const r = check({ dist: OUT, quiet: true });
  console.log(`reconcile ok: ${r.pages} pages, ${r.spans} price cells, ${r.currencies} currencies, XAU $${r.xauUsd ?? 'n/a'}/oz`);
} catch (e) {
  console.error('RECONCILIATION FAILED — not deploying this build:');
  console.error(e.message);
  process.exit(1);
}
{const vm=await import('node:vm');for(const f of (await fs.readdir(path.join(OUT,'assets'))).filter(x=>x.endsWith('.js'))){try{new vm.Script(await fs.readFile(path.join(OUT,'assets',f),'utf8'),{filename:f});}catch(e){console.error('JS syntax error in assets/'+f+': '+e.message);process.exit(1);}}}
