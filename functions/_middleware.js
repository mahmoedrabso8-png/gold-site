// Writes the current price into the UAE pages as they are requested, so a crawler or a visitor without
// JavaScript reads the same number the live page shows. Routes are listed in dist/_routes.json (build.mjs).
// Rule: this layer may only improve the page. Any failure returns the built page untouched.
import { AED, TROY, cellText, fillDesc, num } from '../edge-core.mjs';
import { goldQuote, shopPrice } from '../edge-quotes.mjs';
import { priceLabel, priceState } from '../price-state.mjs';

const safe = fn => ({ element(el) { try { fn(el); } catch { /* keep the built value */ } } });

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) return context.next();

  // The built file's validators describe the built price, so conditional requests must not be answered 304.
  const headers = new Headers(request.headers);
  headers.delete('if-none-match');
  headers.delete('if-modified-since');
  const page = await context.next(new Request(request, { headers }));
  if (page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;

  let quote, shop;
  try { [quote, shop] = await Promise.all([goldQuote(context, 1500), shopPrice(context)]); } catch { return page; }
  const g24 = quote.price * AED / TROY, at = Date.parse(quote.updatedAt);
  const state = priceState({ g24, sourceAt: quote.updatedAt });
  if (!state.usable) return page;

  const lang = url.pathname.startsWith('/en/') ? 'en' : 'ar';
  const karats = shop && shop.karats;
  const time = new Date(at).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' });
  const live = JSON.stringify({ g24: +g24.toFixed(4), usd: quote.price, at: quote.updatedAt, sourceAt: quote.updatedAt, fetchedAt: new Date().toISOString(), storedAt: null });
  let desc = null;

  const rewriter = new HTMLRewriter()
    .on('meta[name="description"][data-live]', safe(el => {
      desc = fillDesc(el.getAttribute('data-live'), { lang, at, g24, shop: karats });
      if (desc) el.setAttribute('content', desc);
    }))
    .on('meta[property="og:description"]', safe(el => { if (desc) el.setAttribute('content', desc); }))
    .on('span[data-p]', safe(el => { const t = cellText(n => el.getAttribute(n), g24); if (t) el.setInnerContent(t); }))
    .on('span[data-upd]', safe(el => el.setInnerContent(time)))
    .on('[data-price-state]', safe(el => { el.setAttribute('data-price-state', state.state); el.setInnerContent(priceLabel(state.state, lang, quote.updatedAt, 'Asia/Dubai')); }))
    .on('span[data-chg][data-base]', safe(el => {
      const base = Number(el.getAttribute('data-base'));
      if (!(base > 0)) return;
      const pct = (g24 / base - 1) * 100, dir = pct > 0.005 ? 'up' : pct < -0.005 ? 'dn' : 'fl';
      el.setAttribute('class', 'chg ' + dir);
      el.setInnerContent(`${dir === 'up' ? '▲' : dir === 'dn' ? '▼' : '●'} ${Math.abs(pct).toFixed(2)}% · ${el.getAttribute('data-base-day') || '—'}`);
    }))
    .on('body', { element(el) { el.append(`<script>window.__QUOTE=${live};window.__G=${g24.toFixed(4)};</script>`, { html: true }); } });
  if (karats) rewriter
    .on('[data-retail-cell]', safe(el => { const v = Number(karats[el.getAttribute('data-retail-cell')]) * Number(el.getAttribute('data-retail-w') || 1); if (v > 0) el.setInnerContent(num(v)); }))
    .on('[data-retail-k]', safe(el => { const v = Number(karats[el.getAttribute('data-retail-k')]); if (v > 0) el.setInnerContent(num(v)); }))
    .on('#uae-quick-calc', safe(el => el.setAttribute('data-dgjg', JSON.stringify(karats))));

  const out = new Response(page.body, page);
  out.headers.delete('etag');
  out.headers.delete('last-modified');
  out.headers.set('x-price-at', quote.updatedAt);
  return rewriter.transform(out);
}
