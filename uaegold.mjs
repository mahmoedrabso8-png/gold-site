// UAE gold price site (uaegold.maelumatii.com) — bilingual, built from live sources.
// Spot: Swissquote XAU/USD (same source as the main site). Retail: DGJG via dubaicityofgold.com.
// Writes a static site into dist-uaegold/. No client-side price fetching: every build is a real
// snapshot, and each page carries the source time and the build time it was rendered from.

import fs from 'node:fs';
import path from 'node:path';
import { fetchXAU } from './price-source.mjs';
import { fetchDgjg } from './retail-source.mjs';

const AED = 3.6725;
const TROY = 31.1034768;
const OUT = 'dist-uaegold';
const DAILY = 'data/uaegold-daily.json';
const KARATS = [24, 22, 21, 18, 14];

const DUBAI = 'Asia/Dubai';
// The public host is one setting. Until the name is confirmed the site deploys to its Pages
// project and stays out of search: PUBLIC=false writes noindex and a blocking robots.txt.
const HOST = (process.env.UAEGOLD_HOST || 'uaegold.pages.dev').replace(/^https?:\/\//, '').replace(/\/$/, '');
const PUBLIC = process.env.UAEGOLD_PUBLIC === 'true';
const ORIGIN = 'https://' + HOST;

function dubaiParts(d = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: DUBAI, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
}

function dubaiTime(iso, lang) {
  if (!iso) return lang === 'ar' ? 'غير متاح' : 'unavailable';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: DUBAI, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
}

const n2 = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ── daily reference file ────────────────────────────────────────────────────────────────────────
// One row per Dubai day holding the latest 24K raw reference seen that day. Seeded with the rows
// the main site already published for 7-15 Dec 2026 so the table starts complete and continues.
function readDaily() {
  try {
    const d = JSON.parse(fs.readFileSync(DAILY, 'utf8'));
    if (Array.isArray(d.days)) return d;
  } catch {}
  return { days: [] };
}

function upsertToday(daily, day, g24) {
  const row = daily.days.find((r) => r.day === day);
  if (row) row.g24 = +g24.toFixed(2);
  else daily.days.push({ day, g24: +g24.toFixed(2) });
  daily.days.sort((a, b) => (a.day < b.day ? -1 : 1));
  daily.days = daily.days.slice(-120);
  daily.updated = new Date().toISOString();
  return daily;
}

// ── sources ─────────────────────────────────────────────────────────────────────────────────────
const [xau, dg] = await Promise.all([fetchXAU(), fetchDgjg()]);
if (!(xau.usd > 0)) throw new Error('no spot price');
const karats = dg.karats;
for (const k of KARATS) {
  if (k !== 14 && !(karats[k] > 0)) throw new Error('DGJG missing ' + k + 'K');
}

const g24usd = xau.usd / TROY;
const raw = Object.fromEntries(KARATS.map((k) => [k, (g24usd * k) / 24 * AED]));
const ounceAed = xau.usd * AED;
const { day: today, hm } = dubaiParts();

const daily = upsertToday(readDaily(), today, raw[24]);
const prev = [...daily.days].reverse().find((r) => r.day < today);
const prev24 = prev ? prev.g24 : null;
const chg = prev24 ? ((raw[24] - prev24) / prev24) * 100 : null;
const prev21 = prev24 ? (prev24 * 21) / 24 : null;

// Sanity: retail 24K must sit above raw 24K and inside the band the main site enforces.
const gap24 = ((karats[24] - raw[24]) / raw[24]) * 100;
if (!(gap24 > 0.5 && gap24 < 6)) throw new Error('retail 24K gap out of band: ' + gap24.toFixed(2) + '%');

const quoteIso = xau.quoteAt || xau.sourceAt;
const quoteAgeMin = quoteIso ? (Date.now() - Date.parse(quoteIso)) / 60000 : Infinity;
if (!(quoteAgeMin >= 0 && quoteAgeMin < 240)) {
  throw new Error('price source is stale: quote ' + quoteIso + ' is ' + Math.round(quoteAgeMin) + ' min old');
}
const builtAt = new Date().toISOString();
const buildStamp = new Date().toISOString().slice(0, 16) + 'Z';
const history = daily.days.slice(-9).reverse();

const ADSENSE = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1982414703735990" crossorigin="anonymous"></script>
<meta name="google-adsense-account" content="ca-pub-1982414703735990">`;

const CSS = `
:root{--ink:#102820;--muted:#334b44;--line:#cbd5d1;--forest:#064539;--mint:#def3ec;--wash:#f2f9f6;--down:#8a2b12;--warn:#7a3b00;--warnbg:#fdf1e0}
*{box-sizing:border-box}html,body{margin:0;background:#fff;color:var(--ink)}
body{font:15px/1.45 Arial,system-ui,sans-serif}
[dir=rtl] body{font-family:Tahoma,Arial,system-ui,sans-serif;letter-spacing:normal}
a{color:var(--forest)}
.wrap{max-width:860px;margin:0 auto;padding:0 12px 40px}
.top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:46px;border-bottom:1px solid var(--line);padding:6px 0}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;text-decoration:none;color:var(--ink)}
.mark{display:grid;place-items:center;width:31px;height:31px;border-radius:8px;background:var(--forest);color:#fff;font-size:13px;font-weight:700}
.brand small{display:block;font-weight:400;font-size:11px;color:var(--muted)}
.lang{display:flex;gap:4px;align-items:center}
.lang a{display:grid;place-items:center;min-height:40px;min-width:44px;padding:0 8px;border-radius:7px;text-decoration:none;font-weight:700;font-size:13px;color:var(--muted)}
.lang a[aria-current=page]{background:var(--forest);color:#fff}
h1{font-size:clamp(21px,5.7vw,30px);line-height:1.2;margin:14px 0 6px;letter-spacing:-.02em}
[dir=rtl] h1{letter-spacing:normal;line-height:1.35}
.lede{color:var(--muted);font-size:13px;margin:0 0 12px}
.lede b{color:var(--ink);font-weight:700}
.stale{display:none;background:var(--warnbg);color:var(--warn);border:1px solid #e7c9a0;border-radius:8px;padding:9px 11px;font-size:13px;font-weight:700;margin:0 0 12px}
.hero{border:1px solid var(--line);border-radius:10px;padding:14px 12px;background:var(--wash)}
.hero .lab{font-size:12px;color:var(--muted);margin:0 0 2px}
.hero .big{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
.hero .num{font-size:clamp(30px,9vw,44px);font-weight:700;color:var(--forest);line-height:1.1;font-variant-numeric:tabular-nums}
.hero .unit{font-size:14px;color:var(--muted)}
.stamp{display:inline-block;background:var(--mint);color:var(--forest);border-radius:6px;padding:4px 8px;font-size:12px;font-weight:700;margin:8px 0 0}
.chg{margin:0 0 4px;font-size:14px;color:var(--down);font-weight:700}
.chgline{margin:0;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.chgline b{color:var(--ink)}
.oz{font-size:12px;color:var(--muted);margin:8px 0 0}
h2{font-size:17px;margin:22px 0 8px}
h2 span{background:var(--mint);color:var(--forest);border-radius:4px;padding:2px 6px;font-size:12px;margin-inline-start:6px;font-weight:700}
table{width:100%;border-collapse:collapse;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:13px}
th,td{padding:9px 8px;text-align:start;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
thead th{background:var(--wash);font-size:12px;color:var(--muted);font-weight:700;border-top:0}
td.k{font-weight:700}
td.gap{color:var(--muted)}
tbody tr.today td{background:#fbfefc}
.note{color:var(--muted);font-size:12px;margin:8px 0 0}
.how{border-top:1px solid var(--line);margin-top:22px;padding-top:12px;color:var(--muted);font-size:13px}
.how strong{color:var(--ink);font-size:14px}
.how ul{margin:6px 0 0;padding-inline-start:18px}
.how li{margin:0 0 6px}
.ts{white-space:nowrap}
.steps{margin:0;padding:0;list-style:none;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.steps li{padding:11px 12px;border-top:1px solid var(--line);font-size:14px}
.steps li:first-child{border-top:0}
.steps b{display:block;font-size:14px;color:var(--forest)}
.foot{border-top:1px solid var(--line);margin-top:22px;padding-top:10px;color:var(--muted);font-size:12px}
.foot p{margin:0 0 6px}
@media(min-width:760px){
  .hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px 28px;align-items:end;padding:16px 18px}
  .hero .num{font-size:52px}
  .hero .row2{text-align:end;padding-bottom:4px}
  .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;align-items:start}
}
@media(min-width:1000px){
  .wrap{max-width:1120px;padding:0 20px 48px}
  h1{font-size:36px}
  .hero{padding:20px 22px}
  .hero .num{font-size:64px}
  .hero .unit{font-size:16px}
  th,td{padding:11px 12px;font-size:14px}
  .cols{grid-template-columns:minmax(0,1.05fr) minmax(0,0.95fr);gap:32px}
  .how ul{column-count:2;column-gap:28px}
}
`;

function staleScript(builtAtIso, ar) {
  const msg = ar
    ? 'هذه الصفحة لم تُحدَّث منذ أكثر من 3 ساعات. الأرقام المعروضة قديمة، وراجع وقت البناء أدناه.'
    : 'This page has not updated for more than 3 hours. The figures below are old; check the build time.';
  // Two jobs: show the stale band when the build is old, and quietly reload when a newer build
  // has been published. The reload never rewrites a number: the page it loads carries its own
  // source time and build time, so what a reader sees is always a real snapshot.
  return `<script>(function(){var b=Date.parse(${JSON.stringify(builtAtIso)});if(!isFinite(b))return;
var h=(Date.now()-b)/3600000;if(h>3){var el=document.getElementById('stale');
if(el){el.textContent=${JSON.stringify(msg)}+' ('+Math.floor(h)+'h)';el.style.display='block';}}
var m=document.querySelector('meta[name="uaegold-build"]');var stamp=m?m.content:null;
if(!stamp)return;
function check(){fetch(location.pathname+location.search,{cache:'no-store'}).then(function(r){return r.text();}).then(function(t){
var n=/uaegold-build" content="([^"]+)"/.exec(t);if(n&&n[1]&&n[1]!==stamp){location.reload();}}).catch(function(){});}
setInterval(check,60000);})();</script>`;
}

function page(lang) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const rows = KARATS.map((k) => {
    const gap = ((karats[k] - raw[k]) / raw[k]) * 100;
    return `<tr${k === 21 ? ' class="today"' : ''}><td class="k">${k}${ar ? '' : 'K'}</td><td>${n2(raw[k])}</td><td>${n2(karats[k])}</td><td class="gap"><span dir="ltr">${gap.toFixed(1)}%</span></td></tr>`;
  }).join('');

  const changeBlock = chg === null
    ? `<p class="chgline">${t('لا يوجد مرجع ليوم سابق بعد، لذا لا نعرض نسبة تغير.', 'No earlier day is recorded yet, so no change is shown.')}</p>`
    : `<p class="chg">${chg < 0 ? '▼' : '▲'} ${Math.abs(chg).toFixed(2)}% ${t('لعيار 24 عن ' + (prev ? prev.day : ''), 'for 24K since ' + (prev ? prev.day : ''))}</p>
       <p class="chgline"><b>${t('عيار 24:', '24K:')}</b> ${t('من', 'from')} ${n2(prev24)} ${t('إلى', 'to')} ${n2(raw[24])}</p>
       <p class="chgline"><b>${t('عيار 21:', '21K:')}</b> ${t('من', 'from')} ${n2(prev21)} ${t('إلى', 'to')} ${n2(raw[21])}</p>`;

  const histRows = history.map((r) => `<tr><td>${r.day}</td><td>${n2(r.g24)}</td></tr>`).join('');

  const steps = ar
    ? [['الرقم هنا ثمن الذهب الخام', 'بلا مصنعية. مرجع للسوق، لا فاتورة.'],
       ['المحل يضيف مصنعية على القطعة', 'تختلف بالتصميم والوزن، ولا تُحسب من العيار.'],
       ['الفاتورة هي المرجع', 'اسأل عن سعر الغرام والمصنعية على حدة. أي ضريبة أو رسوم كما هي في فاتورتك، ولا نستنتجها من العيار.']]
    : [['The number here is raw gold', 'No making charge. A market reference, not an invoice.'],
       ['The shop adds a making charge', 'It varies by design and weight, and is not derived from the karat.'],
       ['The invoice is what counts', 'Ask for the gram price and the making charge separately. Any tax or fee is the one on your invoice; we never infer it from the karat.']];

  const how = ar
    ? [`سعر الأونصة العالمي من Swissquote (XAU/USD): ${n2(xau.usd)} دولار. وقت الاقتباس <span class="ts" dir="ltr">${xau.quoteAt || xau.sourceAt}</span>`,
       `ربط الدرهم بالدولار: ${AED}، فالأونصة ${n2(ounceAed)} درهم.`,
       `الغرام = الأونصة ÷ ${TROY}. سعر غرام أي عيار = سعر غرام عيار 24 × العيار ÷ 24.`,
       `التجزئة المقترحة: مجموعة دبي للذهب والمجوهرات، مقروءة من dubaicityofgold.com عند ${dubaiTime(dg.readAt, 'ar')}.`]
    : [`World ounce price from Swissquote (XAU/USD): $${n2(xau.usd)}. Quote time <span class="ts" dir="ltr">${xau.quoteAt || xau.sourceAt}</span>`,
       `Dirham peg to the dollar: ${AED}, so the ounce is AED ${n2(ounceAed)}.`,
       `Gram = ounce / ${TROY}. A karat's gram price = the 24K gram price x karat / 24.`,
       `Suggested retail: Dubai Gold & Jewellery Group, read from dubaicityofgold.com at ${dubaiTime(dg.readAt, 'en')}.`];

  return `<!doctype html>
<html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t('سعر الذهب اليوم في الإمارات بالدرهم | ذهب الإمارات', 'UAE gold price per gram today in AED | UAE Gold')}</title>
<meta name="description" content="${t('سعر جرام الذهب اليوم في الإمارات بالدرهم لكل العيارات، سعر مرجعي للذهب الخام مع وقت المصدر ووقت بناء الصفحة.', 'UAE gold price per gram today in dirhams for every karat, a raw-gold reference with the source time and the page build time.')}">
<link rel="canonical" href="${ORIGIN}${ar ? '/' : '/en/'}">
<link rel="alternate" hreflang="ar-AE" href="${ORIGIN}/">
<link rel="alternate" hreflang="en-AE" href="${ORIGIN}/en/">
<link rel="alternate" hreflang="x-default" href="${ORIGIN}/">
${PUBLIC ? '' : '<meta name="robots" content="noindex,nofollow">'}
<meta name="uaegold-build" content="${buildStamp}">
<meta property="og:type" content="website">
<meta property="og:title" content="${t('سعر الذهب اليوم في الإمارات بالدرهم', 'UAE gold price per gram today')}">
<meta property="og:url" content="${ORIGIN}${ar ? '/' : '/en/'}">
${ADSENSE}
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="brand" href="${ar ? '/' : '/en/'}"><span class="mark">Au</span><span>${t('ذهب الإمارات', 'UAE Gold')}<small>${t('أسعار الذهب بالدرهم', 'Gold prices in dirhams')}</small></span></a>
    <nav class="lang"><a href="${ar ? '/' : '/en/'}" aria-current="page">${ar ? 'العربية' : 'English'}</a><a href="${ar ? '/en/' : '/'}">${ar ? 'English' : 'العربية'}</a></nav>
  </header>

  <h1>${t('سعر الذهب اليوم في الإمارات بالدرهم', 'UAE gold price per gram today, in dirhams')}</h1>
  <p class="lede">${t('سعر مرجعي للذهب الخام، وليس سعر محل.', 'Reference price for raw gold, not a shop price.')} ${t('وقت السعر لدى المصدر:', 'Source time:')} <b>${dubaiTime(xau.quoteAt || xau.sourceAt, lang)}</b>.</p>
  <div class="stale" id="stale" role="status"></div>

  <section class="hero">
    <div>
      <p class="lab">${t('عيار 21 — سعر الغرام اليوم', "21K — today's gram price")}</p>
      <div class="big"><span class="num">${n2(raw[21])}</span><span class="unit">${t('درهم للغرام', 'AED per gram')}</span></div>
      <p class="stamp">${t('آخر بناء للصفحة:', 'Page built:')} ${dubaiTime(builtAt, lang)}</p>
    </div>
    <div class="row2">
      ${changeBlock}
      <p class="oz">${t('الأونصة اليوم:', 'The ounce today:')} ${n2(ounceAed)} ${t('درهم', 'AED')}</p>
    </div>
  </section>

  <h2>${t('كل العيارات اليوم', 'Every karat today')}<span>${t('درهم / غرام', 'AED / gram')}</span></h2>
  <table>
    <thead><tr><th>${t('العيار', 'Karat')}</th><th>${t('خام مرجعي', 'Raw reference')}</th><th>${t('تجزئة مقترحة', 'Suggested retail')}</th><th>${t('الفارق', 'Gap')}</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="note">${t('الخام: من سعر السبوت العالمي. التجزئة المقترحة: مجموعة دبي للذهب والمجوهرات، مقروءة من dubaicityofgold.com عند', 'Raw: from the world spot price. Suggested retail: Dubai Gold & Jewellery Group, read from dubaicityofgold.com at')} ${dubaiTime(dg.readAt, lang)}. ${t('الفارق = التجزئة فوق الخام. كل الأرقام بالدرهم للغرام.', 'Gap = retail over raw. All figures in AED per gram.')}</p>

  <div class="cols">
    <section>
      <h2>${t('لماذا يختلف سعر المحل عن الرقم هنا؟', 'Why the shop price differs from this number')}</h2>
      <ul class="steps">${steps.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ul>
    </section>
    <section>
      <h2>${t('آخر الأيام — عيار 24 مرجعي', 'Recent days — 24K reference')}<span>${t('درهم / غرام', 'AED / gram')}</span></h2>
      <table><thead><tr><th>${t('التاريخ', 'Date')}</th><th>${t('عيار 24', '24K')}</th></tr></thead><tbody>${histRows}</tbody></table>
      <p class="note">${t('السعر المرجعي للغرام عيار 24 بالدرهم، آخر قيمة مسجلة في كل يوم.', 'The 24K reference price per gram in AED, the last value recorded each day.')}</p>
    </section>
  </div>

  <div class="how">
    <strong>${t('كيف نحسب', 'How we calculate')}</strong>
    <ul>${how.map((x) => `<li>${x}</li>`).join('')}</ul>
  </div>

  <footer class="foot">
    <p>${t('الأسعار مرجعية وليست نصيحة استثمارية، وسعر المحل هو المعتمد.', "Prices are a reference, not investment advice. The shop's price is the one that counts.")}</p>
    <p>${t('تُبنى هذه الصفحة آلياً كل خمس دقائق من المصدرين أعلاه، وتُحدَّث من نفسها في المتصفح عند صدور بناء أحدث. وقت البناء مكتوب في أعلى الصفحة؛ إن توقف التحديث يظهر تنبيه.', 'This page is rebuilt automatically every five minutes from the sources above, and reloads itself in the browser when a newer build is published. The build time is shown at the top; if updates stop, a warning appears.')}</p>
    <p>${t('المصدر: Swissquote (XAU/USD) و dubaicityofgold.com.', 'Sources: Swissquote (XAU/USD) and dubaicityofgold.com.')}</p>
  </footer>
</div>
${staleScript(builtAt, ar)}
</body>
</html>
`;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'en'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), page('ar'));
fs.writeFileSync(path.join(OUT, 'en', 'index.html'), page('en'));
fs.writeFileSync(path.join(OUT, 'ads.txt'), 'google.com, pub-1982414703735990, DIRECT, f08c47fec0942fa0\n');
fs.writeFileSync(path.join(OUT, 'robots.txt'), PUBLIC
  ? `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`
  : 'User-agent: *\nDisallow: /\n');
fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${ORIGIN}/</loc><lastmod>${today}</lastmod></url>\n<url><loc>${ORIGIN}/en/</loc><lastmod>${today}</lastmod></url>\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=15552000
/*.html
  Cache-Control: public, max-age=300, must-revalidate
`);
fs.writeFileSync(path.join(OUT, '.build-stamp'), buildStamp + '\n');
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(DAILY, JSON.stringify(daily, null, 2) + '\n');

console.log(JSON.stringify({
  host: HOST, public: PUBLIC, build: buildStamp, spot: xau.usd, sourceAt: xau.quoteAt || xau.sourceAt,
  g24: +raw[24].toFixed(2), g21: +raw[21].toFixed(2), gap24: +gap24.toFixed(2),
  change: chg === null ? null : +chg.toFixed(3), prevDay: prev ? prev.day : null,
  dgjgReadAt: dg.readAt, rows: daily.days.length,
}, null, 2));
