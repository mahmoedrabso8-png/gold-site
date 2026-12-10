// ══════════════════════════════════════════════════════════════
//  حارس تطابق الأسعار — Reconciliation guard
//  يفشل البناء لو صفحة عيار في أي دولة ما تطابقتش مع صفحة 24 في نفس
//  الدولة، أو لو 24 ما طابقش سعر الأونصة العالمي (XAU) وسعر الصرف.
//
//  Rules, checked against the built HTML (not against the generator):
//   1. In one currency, karat k = 24K x k/24 (same making charge and weight).
//   2. 24K = XAU (USD/oz) x the rate the build used / troy grams, small tolerance.
//   3. No two pages may show different numbers for the same currency, karat,
//      making charge and weight.
//   4. Every karat cell must match the build's own gold-feed.json.
//
//  Usage: node build.mjs && node tests/reconcile.mjs
//  (build.mjs also imports check() and fails the build on any violation.)
// ══════════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KARATS = [24, 22, 21, 18];
const REL_LADDER = 0.002;   // 0.2% — karat ladder vs its own 24K value
const REL_SPOT = 0.002;     // 0.2% — 24K vs spot gold and the FX rate
const ABS_FLOOR = 0.03;     // absolute floor for tiny currencies

// Reads a displayed price in any of the site's number formats: en-US (2,029.99),
// de-DE/es-ES (2.029,99). data-d, when present, pins the decimal places.
const toNum = (s, attrs = '') => {
  const t = String(s).replace(/[^\d.,\-]/g, '');
  if (!t) return NaN;
  const dm = /data-d="(\d+)"/.exec(attrs || '');
  const d = dm ? +dm[1] : null;
  if (d != null && d > 0) {
    const tail = new RegExp('^(.*)[.,](\\d{' + d + '})$').exec(t);
    if (tail) return Number(tail[1].replace(/[.,]/g, '') + '.' + tail[2]);
  }
  const lastComma = t.lastIndexOf(','), lastDot = t.lastIndexOf('.');
  const hasC = lastComma > -1, hasD = lastDot > -1;
  if (hasC && hasD) return lastComma > lastDot ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(/,/g, ''));
  if (hasC) return /^\d{1,3}(,\d{3})+$/.test(t) ? Number(t.replace(/,/g, '')) : Number(t.replace(',', '.'));
  if (hasD) return /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : Number(t);
  return Number(t);
};
const decimals = s => { const t = String(s).replace(/[^\d.,]/g, ''); const m = t.match(/[.,](\d+)$/); return m ? m[1].length : 0; };
const rel = (a, b) => (b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b));
const fmt = n => (Number.isFinite(n) ? n.toFixed(n >= 1000 ? 0 : 3) : String(n));

function walkHtml(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkHtml(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

// <span data-p data-k="24" data-cur="sar" data-d="2">457.56</span>
const SPAN = /<span data-p data-k="(\d+)"([^>]*)>([^<]*)<\/span>/g;

export function check({ dist = process.env.DIST_DIR || 'dist', quiet = false } = {}) {
  const factsFile = path.join(dist, 'assets', 'price-facts.json');
  const feedFile = path.join(dist, 'gold-feed.json');
  if (!fs.existsSync(factsFile)) throw new Error(`missing ${factsFile} — run node build.mjs first`);
  const facts = JSON.parse(fs.readFileSync(factsFile, 'utf8'));
  const feed = fs.existsSync(feedFile) ? JSON.parse(fs.readFileSync(feedFile, 'utf8')) : { prices: {} };
  const troy = facts.troy || 31.1035;
  const rates = facts.rates || {};
  const problems = [];
  const add = (rule, msg) => problems.push(`${rule}: ${msg}`);

  // ── 0: the price itself must be current, not a saved quote from weeks ago
  const builtMs = Date.parse(facts.builtAt);
  const srcMs = Date.parse(facts.sourceAt);
  if (!Number.isFinite(srcMs)) add('freshness', 'no source time recorded for the price these pages were built from');
  else {
    const ageH = (builtMs - srcMs) / 3600000;
    if (ageH > 72) add('freshness', `the price is ${ageH.toFixed(1)}h older than the build (source ${facts.sourceAt}); a stale quote must not be published as today's price`);
    if (ageH < -0.5) add('freshness', `the price source time ${facts.sourceAt} is in the future relative to the build`);
  }
  if (facts.priceIsStored) add('freshness', 'this build published a saved quote from the database, not a live price');

  // Expected 24K per currency, from the spot price and the rate the build used.
  const expected24 = {};
  for (const [cur, rate] of Object.entries(rates)) {
    if (facts.xauUsd > 0 && rate > 0) expected24[cur] = facts.xauUsd * rate / troy;
  }

  // ── 1 & 2: the published feed (gold-feed.json) ───────────────
  for (const [cur, p] of Object.entries(feed.prices || {})) {
    if (!(p.g24 > 0)) { add('feed', `${cur} has no 24K value`); continue; }
    for (const k of KARATS.filter(x => x !== 24)) {
      const exp = p.g24 * k / 24;
      if (rel(p[`g${k}`], exp) > REL_LADDER) add('ladder', `feed ${cur}: ${k}K=${p[`g${k}`]} but 24K x ${k}/24 = ${fmt(exp)}`);
    }
    const exp = expected24[cur];
    if (exp == null) add('spot', `feed ${cur}: no XAU/FX rate recorded in price-facts.json, cannot verify 24K`);
    else if (rel(p.g24, exp) > REL_SPOT) add('spot', `feed ${cur}: 24K=${p.g24} but XAU $${facts.xauUsd}/oz x ${rates[cur]}/USD / ${troy} g = ${fmt(exp)}`);
  }

  // ── 3 & 4: the built pages ──────────────────────────────────
  const files = walkHtml(dist);
  const groups = new Map();      // cur|k|mc|w -> Map(value -> [files])
  let spans = 0;
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8');
    for (const m of html.matchAll(SPAN)) {
      const k = +m[1];
      const attrs = m[2] || '';
      const raw = m[3].trim();
      if (!raw || raw === '—') continue;                 // unavailable price, not a wrong one
      const v = toNum(raw, attrs);
      if (!Number.isFinite(v)) continue;
      const mc = +(attrs.match(/data-mc="([\d.]+)"/) || [, '0'])[1];
      const w = +(attrs.match(/data-w="([\d.]+)"/) || [, '1'])[1];
      const cur = (attrs.match(/data-cur="([A-Za-z]+)"/) || [, 'AED'])[1].toUpperCase();
      // data-pct marks a tax column: the same metal value with a percentage added (the Japanese
      // page shows tax-included and tax-excluded side by side). It is checked against its own kind
      // only, never against the plain per-gram cell.
      const pct = +(attrs.match(/data-pct="([\d.]+)"/) || [, '0'])[1];
      const key = `${cur}|${k}|${mc}|${w}|${pct}`;
      if (!groups.has(key)) groups.set(key, new Map());
      const g = groups.get(key);
      const gkey = String(Math.round(v * 1e6) / 1e6);
      if (!g.has(gkey)) g.set(gkey, { value: v, decimals: decimals(raw), files: [] });
      g.get(gkey).files.push(f.replace(dist, '').replace(/^\//, ''));
      spans++;
    }
  }

  for (const [key, values] of groups) {
    const [cur, k, mc, w, pct] = key.split('|');
    if (values.size > 1) {                              // rule 3: one number per cell, site-wide
      const seen = [...values.values()].map(x => `${x.value} (${x.files.slice(0, 3).join(', ')}${x.files.length > 3 ? ` +${x.files.length - 3}` : ''})`);
      add('cross-page', `${cur} ${k}K mc=${mc} w=${w}${pct !== '0' ? ` pct=${pct}` : ''}: pages disagree — ${seen.join(' vs ')}`);
    }
    if (mc !== '0' || w !== '1' || pct !== '0') continue;  // ladder and spot rules use the plain per-gram cell
    const cell = [...values.values()][0];
    const tol = 0.5 * 10 ** -cell.decimals + 1e-9;       // what the displayed rounding can hide
    const p = (feed.prices || {})[cur];
    if (p && p[`g${k}`] != null && Math.abs(cell.value - p[`g${k}`]) > Math.max(tol, REL_LADDER * p[`g${k}`])) {
      add('page-vs-feed', `${cur} ${k}K on the pages = ${cell.value} but gold-feed.json says ${p[`g${k}`]} (${cell.files[0]})`);
    }
    if (+k === 24) {
      const exp = expected24[cur];
      if (exp == null) add('spot', `${cur} 24K is published but no XAU/FX rate is recorded for it`);
      else if (Math.abs(cell.value - exp) > Math.max(tol, REL_SPOT * exp)) {
        add('spot', `${cur} 24K on the pages = ${cell.value} but XAU $${facts.xauUsd}/oz x ${rates[cur]}/USD / ${troy} g = ${fmt(exp)} (${cell.files[0]})`);
      }
    }
  }

  // ── 1 again, on the pages: every karat page against its own country's 24K page
  const perCurrency24 = {};
  for (const [key, values] of groups) {
    const [cur, k, mc, w, pct] = key.split('|');
    if (mc === '0' && w === '1' && pct === '0' && +k === 24) perCurrency24[cur] = [...values.values()][0];
  }
  for (const [key, values] of groups) {
    const [cur, k, mc, w, pct] = key.split('|');
    if (mc !== '0' || w !== '1' || pct !== '0' || +k === 24) continue;
    const base = perCurrency24[cur];
    if (!base) { add('ladder', `${cur} ${k}K is published with no 24K page for ${cur}`); continue; }
    const cell = [...values.values()][0];
    const exp = base.value * +k / 24;
    const tol = 0.5 * 10 ** -cell.decimals + 0.5 * 10 ** -base.decimals * (+k / 24) + 1e-9;
    if (Math.abs(cell.value - exp) > Math.max(tol, REL_LADDER * exp)) {
      add('ladder', `${cur}: ${k}K = ${cell.value} but its own 24K ${base.value} x ${k}/24 = ${fmt(exp)} (${cell.files[0]} vs ${base.files[0]})`);
    }
  }

  const result = { pages: files.length, spans, currencies: Object.keys(perCurrency24).length, xauUsd: facts.xauUsd, problems };
  if (problems.length) {
    const shown = problems.slice(0, 25).join('\n  ');
    const more = problems.length > 25 ? `\n  …and ${problems.length - 25} more` : '';
    throw new Error(`${problems.length} reconciliation problem(s):\n  ${shown}${more}`);
  }
  if (!quiet) {
    console.log(`reconcile ok: ${result.pages} pages, ${spans} price cells, ${result.currencies} currencies, XAU $${facts.xauUsd ?? 'n/a'}/oz, 24K AED ${facts.g24Aed != null ? fmt(facts.g24Aed) : 'n/a'}`);
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    check();
  } catch (e) {
    console.error('RECONCILIATION FAILED');
    console.error(e.message);
    process.exit(1);
  }
}
