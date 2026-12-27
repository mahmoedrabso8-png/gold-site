// Checks dist/ before it is published: every page's title, description, language links and structured data, every
// internal link and redirect, and every price against the numbers the build started from.
// Usage: node build.mjs && node tests/site.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const D = 'dist', SITE = 'https://www.maelumatii.com', bad = [];
const fail = (where, what) => bad.push(`${where}: ${what}`);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const one = (h, re) => { const m = [...h.matchAll(re)]; return m.length === 1 ? m[0][1] : null; };

const files = walk(D).filter(f => f.endsWith('.html')), byUrl = new Map();
for (const f of files) { const p = '/' + path.relative(D, f).replace(/\\/g, '/'); byUrl.set(p.endsWith('/index.html') ? p.slice(0, -10) : p, fs.readFileSync(f, 'utf8')); }
const facts = JSON.parse(fs.readFileSync(`${D}/assets/price-facts.json`, 'utf8'));
const redirects = fs.readFileSync(`${D}/_redirects`, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.trim().split(/\s+/));
const redirected = new Map(redirects.map(r => [r[0], r[1]]));
const exists = p => byUrl.has(p) || (fs.existsSync(D + p) && fs.statSync(D + p).isFile());

// ── Prices ──
assert(facts.xauUsd > 500 && Math.abs(facts.g24Aed - facts.xauUsd * 3.6725 / 31.1035) < 0.05, 'the 24K gram does not match the ounce');
const num = s => Number(String(s).replace(/,/g, ''));
let cells = 0;
const attrs = s => Object.fromEntries([...s.matchAll(/data-([a-z-]+)(?:="([^"]*)")?/g)].map(m => [m[1], m[2]]));
const close = (shown, want) => Math.abs(shown - want) <= Math.max(0.011, want * 0.000001) || Math.abs(shown - Math.round(want)) < 1;
function checkPrices(u, h) {
  for (const m of h.matchAll(/<span (data-p(?=[ >])[^>]*)>([^<]*)<\/span>/g)) {
    const a = attrs(m[1]), w = Number(a.w || 1); cells++;
    const base = a.m === 'ag' ? facts.silverAed * Number(a.f || 1) : facts.g24Aed * Number(a.k) / 24;
    const rate = !a.cur || a.cur === 'aed' ? 1 : a.cur === 'usd' ? 1 / 3.6725 : facts.rates[a.cur.toUpperCase()] / 3.6725;
    if (!close(num(m[2]), (base + Number(a.mc || 0)) * (1 + Number(a.pct || 0) / 100) * w * rate)) fail(u, `price cell ${m[0]}`);
  }
  if (facts.shop) for (const m of h.matchAll(/<bdi (data-retail-cell[^>]*)>([^<]*)<\/bdi>/g)) {
    const a = attrs(m[1]); cells++;
    if (!close(num(m[2]), (facts.shop[a['retail-cell']] + Number(a['retail-mc'] || 0)) * (1 + Number(a['retail-pct'] || 0) / 100) * Number(a['retail-w'] || 1))) fail(u, `shop cell ${m[0]}`);
  }
}

// ── Pages ──
const titles = new Map(), descs = new Map(), alts = new Map(), GONE = /\/(saudi|kuwait|qatar|oman|bahrain|egypt|india|pakistan|turkey|usa|uk|dollar|tr|hi|ur|id|bn|tl|ms|de|es|fr|pt|ja|ko)\//;
for (const [u, h] of byUrl) {
  if (/NaN|undefined|\[object|\$\{/.test(h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ''))) fail(u, 'a broken value in the page');
  for (const m of h.matchAll(/<a [^>]*href="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&'); if (/^(https?:|mailto:|#)/.test(href) && !href.startsWith(SITE)) continue;
    const p = href.replace(SITE, '').split(/[?#]/)[0] || '/';
    if (!exists(p)) fail(u, `link to ${href}, which ${redirected.has(p) ? 'redirects' : 'does not exist'}`);
    if (GONE.test(p)) fail(u, `link to a removed section: ${href}`);
  }
  checkPrices(u, h);
  if (/<meta name="robots" content="noindex/.test(h)) continue;
  const en = u.startsWith('/en/'), t = one(h, /<title>([^<]*)<\/title>/g), d = one(h, /<meta name="description" content="([^"]*)"/g);
  if (!t || !d) { fail(u, 'needs exactly one title and one description'); continue; }
  if (text(t).length < 28 || text(t).length > 68) fail(u, `title is ${text(t).length} characters: ${t}`);
  if (text(d).length < 70 || text(d).length > 175) fail(u, `description is ${text(d).length} characters: ${d}`);
  if (titles.has(t)) fail(u, 'same title as ' + titles.get(t)); titles.set(t, u);
  if (descs.has(d)) fail(u, 'same description as ' + descs.get(d)); descs.set(d, u);
  if ((h.match(/<h1[ >]/g) || []).length !== 1) fail(u, 'needs exactly one h1');
  if (!h.includes(`<html lang="${en ? 'en' : 'ar'}" dir="${en ? 'ltr' : 'rtl'}">`)) fail(u, 'language or direction');
  if (one(h, /<link rel="canonical" href="([^"]*)"/g) !== SITE + u) fail(u, 'canonical');
  alts.set(u, Object.fromEntries([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(m => [m[1], m[2].replace(SITE, '')])));
  try { const g = JSON.parse(one(h, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)); if (!g['@graph'].length) throw 0; } catch { fail(u, 'structured data does not parse'); }
}
for (const [u, a] of alts) {
  if (!Object.values(a).includes(u) || !a['x-default']) fail(u, 'language links leave out the page itself or x-default');
  for (const v of Object.values(a)) if (JSON.stringify(alts.get(v)) !== JSON.stringify(a)) fail(u, `${v} does not link back`);
}

// ── Sitemap, redirects, routes, browser code ──
const listed = [...fs.readFileSync(`${D}/sitemap.xml`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(SITE, ''));
for (const u of listed) if (!alts.has(u)) fail('sitemap', u + ' is not an indexable page');
for (const u of alts.keys()) if (!listed.includes(u)) fail('sitemap', u + ' is missing');
for (const [from, to, code] of redirects) {
  if (byUrl.has(from)) fail('_redirects', from + ' is a page');
  if (code && !/^301!?$/.test(code)) fail('_redirects', `${from} answers ${code}`);
  if (to.startsWith('/') && !exists(to)) fail('_redirects', `${from} goes to ${to}, which does not exist`);
}
if (redirects.length > 1900) fail('_redirects', 'close to the 2,000 limit of Cloudflare Pages');
const routes = JSON.parse(fs.readFileSync(`${D}/_routes.json`, 'utf8')).include;
if (routes.length > 100) fail('_routes.json', 'more than 100 rules');
for (const u of ['/', '/en/', '/gold-21k/', '/en/gold-22k/', '/used-gold-price/', '/gold-price-sharjah/']) if (!routes.includes(u)) fail('_routes.json', u + ' is not refreshed on request');
for (const f of ['ads.txt', 'app-ads.txt', 'robots.txt', 'favicon.ico', 'icons/og-uae.png', 'icons/icon-512x512.png', '404.html', 'offline.html', 'feed.xml', 'llms.txt', 'gold-feed.json', 'assets/gold-history.json']) if (!exists('/' + f)) fail('files', f + ' is missing');
new vm.Script(fs.readFileSync(`${D}/assets/app.js`, 'utf8'));
for (const f of JSON.parse(fs.readFileSync(`${D}/manifest.json`, 'utf8')).icons) if (!exists(f.src)) fail('manifest', f.src);

// ── The service worker never answers for a price ──
const on = {}, never = () => { throw new Error('unexpected cache use'); };
vm.runInNewContext(fs.readFileSync(`${D}/sw.js`, 'utf8'), { URL, location: { origin: SITE }, self: { addEventListener: (k, f) => { on[k] = f; }, location: { origin: SITE } }, caches: { open: never }, fetch: never });
for (const p of ['/api/gold', '/api/retail', '/api/silver']) on.fetch({ request: { url: SITE + p, method: 'GET', mode: 'cors' }, respondWith: () => fail('sw.js', p + ' is answered by the service worker') });

if (bad.length) { console.error(bad.slice(0, 60).join('\n')); console.error(`FAILED: ${bad.length} problems`); process.exit(1); }
console.log(`PASS: ${byUrl.size} pages, ${listed.length} in the sitemap, ${cells} price cells, ${redirects.length} redirects`);
