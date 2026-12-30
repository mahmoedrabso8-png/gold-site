// Writes the current price into the UAE pages as they are requested, so a crawler or a visitor without
// JavaScript reads the same number the live page shows. Routes are listed in dist/_routes.json (build.mjs).
// Rule: this layer may only improve the page. Any failure returns the built page untouched.
import { AED, TROY, cellText, fillDesc } from '../edge-core.mjs';
import { goldQuote, shopPrice } from '../edge-quotes.mjs';
import { priceState } from '../price-state.mjs';
import { rawNote, shopNote } from '../site/wording.mjs';
import { dgjgCell, dgjgChange, dgjgDay, dgjgPrev, dgjgSentence, dgjgSlotOf, dgjgUnpack } from '../dgjg-move.mjs';
import { LEGACY_KEEP } from '../site/legacy-keep.mjs';

const safe = fn => ({ element(el) { try { fn(el); } catch { /* keep the built value */ } } });

// Legacy Blogger article URLs, /YYYY/MM/<something>.html, with or without Blogger's ?m=1 mobile parameter.
// Main's decision, 28 Dec: 410 Gone, not 404 and not a redirect. The old blog ran 2016-2025 and produced
// ~6,000 such URLs that Google is still re-crawling every few days; a 404 invites a re-check, a 410 tells
// it to drop them. The 108 slugs with a real company, category or article equivalent keep their 301 in
// _redirects, which Cloudflare applies before this function, so this only catches what has no destination.
const LEGACY_BLOG = /^\/\d{4}\/\d{2}\/.+\.html$/;
// The edge runs this middleware before it applies _redirects, so a slug that keeps a real 301 must be
// excluded here or it would answer 410 instead. Verified live on 28 Dec: without this the naffco slug
// answered 410 in place of its 301 to /category/engineering.

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  if (LEGACY_BLOG.test(url.pathname) && !LEGACY_KEEP.has(url.pathname)) {
    return new Response('Gone. This address was an article on the old blog and has no equivalent page.\n', {
      status: 410,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
  }
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) return context.next();

  // The built file's validators describe the built price, so conditional requests must not be answered 304.
  const headers = new Headers(request.headers);
  headers.delete('if-none-match');
  headers.delete('if-modified-since');
  const page = await context.next(new Request(request, { headers }));
  if (page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;

  let quote, shop;
  try { [quote, shop] = await Promise.all([goldQuote(context, 300), shopPrice(context, 300)]); } catch { return page; }
  const g24 = quote.price * AED / TROY, at = Date.parse(quote.updatedAt);
  const state = priceState({ g24, sourceAt: quote.updatedAt });
  if (!state.usable) return page;

  const lang = url.pathname.startsWith('/en/') ? 'en' : 'ar';
  const karats = shop && shop.karats, readMs = shop ? Date.parse(shop.readAt) : NaN, now = Date.now();
  const live = JSON.stringify({ g24: +g24.toFixed(4), usd: quote.price, at: quote.updatedAt, sourceAt: quote.updatedAt, fetchedAt: new Date().toISOString(), storedAt: null });
  let desc = null, prev = null, slotDay = null;

  const rewriter = new HTMLRewriter()
    .on('meta[name="description"][data-live]', safe(el => {
      desc = fillDesc(el.getAttribute('data-live'), { lang, at, g24, shop: karats });
      if (desc) el.setAttribute('content', desc);
    }))
    .on('meta[property="og:description"]', safe(el => { if (desc) el.setAttribute('content', desc); }))
    .on('span[data-p]', safe(el => { const t = cellText(n => el.getAttribute(n), g24); if (t) el.setInnerContent(t); }))
    .on('[data-price-state]', safe(el => { el.setAttribute('data-price-state', state.state); el.setInnerContent(rawNote(lang, state.state, at, now)); }))
    .on('body', { element(el) {
      // The archived closes travel on <body>, ahead of everything that is compared with them.
      try { prev = dgjgPrev(dgjgUnpack(el.getAttribute('data-dgjg-days')), now); } catch { /* no comparison */ }
      el.append(`<script>window.__QUOTE=${live};window.__G=${g24.toFixed(4)};${karats ? `window.__SHOP=${JSON.stringify(karats)};` : ''}</script>`, { html: true });
    } });
  if (karats) {
    const ratio = karats[24] / g24, shopState = ratio >= 1.015 && ratio <= 1.035 ? 'live' : 'delayed';
    rewriter
      .on('[data-retail-cell]', safe(el => { const t = dgjgCell(n => el.getAttribute(n), karats); if (t) el.setInnerContent(t); }))
      .on('#uae-quick-calc', safe(el => el.setAttribute('data-dgjg', JSON.stringify(karats))))
      .on('[data-k-chg]', safe(el => { const c = dgjgChange(karats, prev, el.getAttribute('data-k-chg')); if (c) { el.setAttribute('class', 'k-chg ' + c.dir); el.setInnerContent(c.text); } }))
      .on('[data-day-move]', safe(el => { const t = dgjgSentence(lang, karats, prev, now, el.getAttribute('data-day-move')); if (t) el.setInnerContent(t); }))
      .on('table[data-slot-day]', safe(el => { slotDay = el.getAttribute('data-slot-day'); }))
      .on('[data-slot]', safe(el => {
        const v = Number(karats[el.getAttribute('data-slot-k')]);
        if (v > 0 && slotDay === dgjgDay(readMs) && el.getAttribute('data-slot') === dgjgSlotOf(readMs)) el.setInnerContent(v.toFixed(2));
      }))
      .on('[data-retail]', safe(el => { el.setAttribute('data-state', shopState); el.setAttribute('data-read-at', shop.readAt); }))
      .on('[data-retail-state]', safe(el => el.setInnerContent(shopNote(lang, shopState, readMs, now))));
  } else {
    // No answer from the source: the built price stays, and a reading older than an hour is not called current.
    let builtRead = NaN;
    rewriter
      .on('[data-retail]', safe(el => { builtRead = Date.parse(el.getAttribute('data-read-at')); if (now - builtRead > 3600000) el.setAttribute('data-state', 'stale'); }))
      .on('[data-retail-state]', safe(el => { if (now - builtRead > 3600000) el.setInnerContent(shopNote(lang, 'stale', builtRead, now)); }));
  }

  const out = new Response(page.body, page);
  out.headers.delete('etag');
  out.headers.delete('last-modified');
  out.headers.set('x-price-at', quote.updatedAt);
  return rewriter.transform(out);
}
