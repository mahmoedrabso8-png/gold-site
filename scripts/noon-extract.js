// scripts/noon-extract.js — the reading half of the noon deals producer.
//
// This runs INSIDE the page (cloud browser execute-js, --background), not in node: noon answers plain
// HTTP clients with a 59KB head and no body, and a datacenter fetch never gets past it. From a real
// noon page the same-origin fetch works, so this script fetches the search pages and the product pages
// itself and returns only what the pages state.
//
// It returns JSON: {searched, links, read, candidates:[{url,name,price,strike,currency,avail,valid,
// seller,brand}]} where price/strike/valid/seller/availability all come from the product page's own
// schema.org Product JSON-LD. It decides nothing: noon-deals-produce.mjs applies the rules.
//
// Usage: tools cloud_browser execute-js --lease-id LEASE --tab-id 1 --background --script-file
//        scripts/noon-extract.js   (then poll with --collect-handle jsjob-N)
const QUERIES = ["عروض موبايلات", "لابتوب", "تلفزيون", "سماعة بلوتوث", "ساعة ذكية"];
const base = "https://www.noon.com";
const seen = new Set();
const links = [];
for (const q of QUERIES) {
  try {
    const r = await fetch(`${base}/saudi-ar/search/?q=${encodeURIComponent(q)}`);
    const h = await r.text();
    const found = [...h.matchAll(/href="(\/saudi-ar\/[^"]*?\/p\/)/g)].map((m) => m[1]);
    for (const l of found) { if (!seen.has(l)) { seen.add(l); links.push(l); } }
  } catch (e) {}
  await new Promise((r) => setTimeout(r, 200));
}
const pick = links.slice(0, 14);
const out = [];
for (const p of pick) {
  try {
    const r = await fetch(base + p);
    const h = await r.text();
    const blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((x) => x[1]);
    const prod = blocks.map((s) => { try { return JSON.parse(s); } catch (e) { return null; } }).find((x) => x && x["@type"] === "Product");
    if (!prod || !prod.offers) continue;
    const o = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
    const spec = o.priceSpecification || {};
    const isStrike = spec.priceType && /Strikethrough/i.test(String(spec.priceType));
    out.push({
      url: base + p,
      name: prod.name,
      price: o.price,
      strike: isStrike ? spec.price : null,
      currency: o.priceCurrency,
      avail: o.availability,
      valid: o.priceValidUntil || null,
      seller: (o.seller && o.seller.name) || null,
      brand: (prod.brand && (prod.brand.name || prod.brand)) || null,
    });
  } catch (e) {}
  await new Promise((r) => setTimeout(r, 150));
}
return JSON.stringify({ searched: QUERIES.length, links: links.length, read: pick.length, candidates: out });
