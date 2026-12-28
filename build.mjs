// UAE gold price site (maelumatii.com). `node build.mjs` reads the prices, writes every page to dist/ and stops with an
// error rather than publish a page without a price. Pages live in site/; the edge function (functions/_middleware.js)
// rewrites the prices when a page is requested, and site/app.js keeps them current in the browser.
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { loadDaily, loadFx, loadPrice, loadSilver } from './site/load.mjs';
import { loadCountryHistory } from './history-data.mjs';
import { fetchDgjg, retailBand } from './retail-source.mjs';
import { dgjgDays, recordDgjg } from './dgjg-history.mjs';
import { dgjgPrev } from './dgjg-move.mjs';
import { priceState } from './price-state.mjs';
import { AED, KS, SITE, TROY, date, makeUi, strip, url } from './site/core.mjs';
import { makeBlocks } from './site/blocks.mjs';
import { NAME, alternates, render } from './site/shell.mjs';
import { pricePages } from './site/prices.mjs';
import { marketPages } from './site/markets.mjs';
import { toolPages } from './site/tools.mjs';
import { guidePages } from './site/guides.mjs';
import { aboutPages } from './site/about.mjs';
import { redirectRules } from './site/redirects.mjs';

const OUT = 'dist';
const write = async (file, body) => { const f = path.join(OUT, file); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, body); };
const copy = async (src, dest) => { const f = path.join(OUT, dest); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.copyFile(src, f); };
const read = f => fs.readFile(f, 'utf8');

// ── Prices ──
const price = await loadPrice();
if (!(price.g24 > 0)) { console.error('No live or stored gold price. Nothing is published.'); process.exit(1); }
const now = Date.now(), today = new Date(now + 4 * 3600000).toISOString().slice(0, 10);
const daily = process.env.FAKE_HISTORY ? JSON.parse(await read(process.env.FAKE_HISTORY)) : await loadDaily();
const [ag, fx, world] = await Promise.all([loadSilver(), loadFx(), loadCountryHistory(today)]);

let retail = null, fresh = true;
try {
  const d = await fetchDgjg();
  retail = { karats: d.karats, readAt: d.readAt, source: d.source, sourceNote: d.sourceNote };
  await fs.writeFile('data/dgjg-last.json', JSON.stringify(retail, null, 1) + '\n');
} catch (e) {
  console.warn('Dubai shop price failed:', e.message); fresh = false;
  try { const last = JSON.parse(await read('data/dgjg-last.json')); if (last.karats && last.karats[24] > 0) retail = last; } catch { console.warn('no saved shop price either'); }
}
const hist = await recordDgjg(fresh ? retail : null), days = dgjgDays(hist);
const shop = retail ? Object.fromEntries([...KS, 14].map(k => [k, Number(retail.karats[k])]).filter(x => x[1] > 0)) : null;
const before = dgjgPrev(days, now);

// The two text fonts travel inside the page: the first paint already has them, so nothing moves when a font arrives.
const face = async (name, range) => `@font-face{font-family:"Readex Pro";src:url(data:font/woff2;base64,${await fs.readFile(`site/fonts/ui-${name}.v1.woff2`, 'base64')}) format("woff2");font-weight:400 650;unicode-range:${range}}`;
const ctx = {
  now, today, price, g24: price.g24, ag, fx, shop, shopAt: retail && retail.readAt,
  shopState: !fresh ? 'stale' : retailBand(shop[24], price.g24).inBand ? 'live' : 'delayed',
  state: priceState(price, now).state, hist, days, prev: before,
  yesterday: before ? { day: before.day, k: before.karats } : null,
  year: world.rows.map(r => ({ day: r.day, v: r.usdGram * AED })),
  dayPages: daily.filter(d => d.n >= 3 && d.day < today),
  fonts: { arabic: await face('arabic', 'U+060C-0671,U+200C-200F'), latin: await face('latin', 'U+0020-00FF,U+2013-2026,U+2212') },
  css: (await read('site/style.css')).split('\n').map(l => l.trim()).join(''),
  analytics: (await read('analytics-tag.html')).trim()
};

// ── Browser code: the shared modules in front of site/app.js ──
const plain = async f => (await read(f)).replace(/^import .*$/gm, '').replace(/^export /gm, '');
const appJs = '(function(){' + (await Promise.all(['edge-core.mjs', 'dgjg-move.mjs', 'price-state.mjs', 'site/wording.mjs', 'site/piece.mjs', 'site/chart.mjs'].map(plain))).join('\n') + '\n' + (await read('site/app.js')) + '})();\n';
new vm.Script(appJs, { filename: 'app.js' });
ctx.v = crypto.createHash('sha256').update(appJs).digest('hex').slice(0, 10);

// ── Pages ──
const ui = makeUi(ctx), bl = makeBlocks(ctx, ui);
const pages = [...pricePages(ctx, ui, bl), ...marketPages(ctx, ui, bl), ...toolPages(ctx, ui, bl), ...guidePages(ctx, ui, bl), ...aboutPages(ctx, ui, bl)];
await fs.rm(OUT, { recursive: true, force: true });
for (const p of pages) await write(p.file || path.join(url(p.lang, p.slug), 'index.html'), p.raw || render(p, ctx));

// ── Files ──
await write('assets/app.js', appJs);
for (const f of ['ads.txt', 'app-ads.txt', '_headers', 'sw.js', 'manifest.json', 'favicon.ico']) await copy(f, f);
for (const f of await fs.readdir('site/icons')) await copy('site/icons/' + f, 'icons/' + f);
await write('_redirects', (await read('_redirects')).trimEnd() + '\n\n# Pages removed on 27 December 2026 that have a close equivalent (site/redirects.mjs)\n' + redirectRules().map(([a, b]) => `${a} ${b} 301`).join('\n') + '\n');
await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
await write('e4a9f2c8b1d047e6a3c58f12d9e7b401.txt', 'e4a9f2c8b1d047e6a3c58f12d9e7b401\n');

const listed = pages.filter(p => !p.noindex && !p.raw && !p.file);
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${listed.map(p => `<url><loc>${SITE + url(p.lang, p.slug)}</loc><lastmod>${p.lastmod || today}</lastmod>${alternates(p).length > 2 ? alternates(p).map(([h, u]) => `<xhtml:link rel="alternate" hreflang="${h}" href="${SITE + u}"/>`).join('') : ''}</url>`).join('\n')}\n</urlset>\n`);

// Pages whose prices the edge function rewrites on request.
const live = listed.filter(p => !p.slug.startsWith('history') && /data-(p|retail-cell)\b/.test(p.hero + p.body)).map(p => url(p.lang, p.slug));
if (live.length > 99) { console.error('Cloudflare allows 100 routes; this build needs ' + (live.length + 1)); process.exit(1); }
// The legacy Blogger pattern needs the edge too: functions/_middleware.js answers 410 for
// /YYYY/MM/<name>.html, but a Pages Function only runs for routes listed here. Without these the
// 410 never fires and the paths keep answering 404 (found on 28 Dec, after the first deploy of it).
const LEGACY_YEARS = ['2016','2017','2018','2019','2020','2021','2022','2023','2024','2025','2026'].map((y) => `/${y}/` + '*');
await write('_routes.json', JSON.stringify({ version: 1, include: ['/api/' + '*', ...live, ...LEGACY_YEARS], exclude: [] }) + '\n');

// ── Data for others and for the next build ──
await write('assets/gold-history.json', JSON.stringify({ source: world.source, method: world.method, updated: world.rows.at(-1)?.day || null, rows: world.rows }));
await write('assets/uae-gold-daily.csv', 'date,24k_aed_per_gram,22k,21k,18k\n' + ctx.year.map(r => [r.day, ...KS.map(k => (r.v * k / 24).toFixed(2))].join(',')).join('\n') + '\n');
const per = r => ({ ...Object.fromEntries(KS.map(k => ['g' + k, +(price.g24 / AED * r * k / 24).toFixed(2)])), oz: +(price.g24 / AED * r * TROY).toFixed(2), silver_g: ag ? +(ag / AED * r).toFixed(2) : null });
await write('gold-feed.json', JSON.stringify({ source: 'maelumatii.com', updatedAt: price.sourceAt, builtAt: new Date(now).toISOString(), currency_unit: 'per gram (raw spot reference, excl. making & VAT)', prices: { AED: per(AED), USD: per(1) }, dubai_shops: shop && { readAt: ctx.shopAt, source: 'DGJG', AED: shop } }, null, 2) + '\n');
await write('assets/price-facts.json', JSON.stringify({ builtAt: new Date(now).toISOString(), sourceAt: price.sourceAt, xauUsd: price.usd, troy: TROY, aedPeg: AED, g24Aed: price.g24, shop, rates: { INR: fx.INR || null, PKR: fx.PKR || null }, silverAed: ag }, null, 2) + '\n');

// The Saudi Telegram channel's daily card (ksa-price-card.mjs) reads its four riyal prices here. Not a page: nothing links to it.
const closed = ctx.state === 'CLOSED' ? 'آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع، وهذا آخر سعر مرجعي' : '';
await write('assets/ksa-card.txt', KS.map(k => `<i data-p data-k="${k}" data-cur="sar">${(price.g24 / AED * 3.75 * k / 24).toFixed(2)}</i>`).join('\n') + `\n<div data-price-state="${ctx.state}">${closed}</div>\n<i data-provenance="sourceAt">${price.sourceAt || ''}</i>\n<i data-provenance="fetchedAt">${price.fetchedAt || ''}</i>\n<i data-quote-at="${price.quoteAt || ''}"></i>\n`);

const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const guides = listed.filter(p => p.article && p.lang === 'ar');
const items = [...ctx.dayPages.slice(-7).reverse().map(d => [`سعر الذهب في الإمارات يوم ${date('ar', d.day)}`, `/history/${d.day}/`, `أغلق عيار 21 عند ${(d.close * 0.875).toFixed(2)} درهم وعيار 24 عند ${d.close.toFixed(2)} درهم.`, d.day]), ...guides.map(p => [strip(p.h1), url('ar', p.slug), p.desc, p.article.updated])];
await write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${NAME.ar}</title><link>${SITE}/</link><description>سعر الذهب اليومي وأدلة الشراء والبيع في الإمارات</description><language>ar</language>\n${items.map(([t, u, d, day]) => `<item><title>${x(t)}</title><link>${SITE + u}</link><guid>${SITE + u}</guid><description>${x(d)}</description><pubDate>${new Date(day + 'T17:00:00Z').toUTCString()}</pubDate></item>`).join('\n')}\n</channel></rss>\n`);
await write('llms.txt', `# UAE Gold Prices (maelumatii.com)\n\n> Gold prices in the United Arab Emirates in dirhams, in Arabic and English: the suggested shop price of the Dubai Jewellery Group (DGJG) and the raw price from the world ounce, for 24K, 22K, 21K and 18K. Prices exclude making charges and VAT. Current values: ${SITE}/api/retail (shop) and ${SITE}/api/gold (ounce, USD).\n\n${['en', 'ar'].map(L => `## ${L === 'en' ? 'English' : 'العربية'}\n\n${listed.filter(p => p.lang === L && !p.slug.startsWith('history/')).map(p => `- [${p.title}](${SITE + url(L, p.slug)}): ${p.desc}`).join('\n')}`).join('\n\n')}\n`);

console.log(`24K raw ${price.g24.toFixed(2)}, Dubai shops ${shop ? shop[24] : 'none'} (${ctx.shopState}); ${ctx.year.length} days of history, ${ctx.dayPages.length} archive pages`);
console.log(`built ${pages.length} pages, ${listed.length} in the sitemap, ${live.length} refreshed at the edge`);
