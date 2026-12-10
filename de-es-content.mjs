// German and Spanish gold price pages (10 Dec 2026).
//
// The site's other pilot languages (tr, hi, ur, id, bn, tl, ms) each live in content.mjs. These two
// live here because their row sets are different: Germany quotes Feingehalt in per mille and has no
// 21K row, Spain leads with 18 quilates. Both are plain country pages with a fixed euro currency, so
// they inherit the EUR conversion from the FX feed and stay live in the browser; nothing here is a
// hard-coded price.
//
// Row prices are rendered through ctx.P(karat, weight, {cur}) where karat is the per-mille value
// scaled to 24: 999 ‰ = 23.976, 916 ‰ = 21.984, 900 ‰ = 21.6, 833 ‰ = 19.992, 750 ‰ = 18,
// 585 ‰ = 14.04, 333 ‰ = 7.992. app.js divides data-k by 24, so a fractional value updates live.
//
// Wording is the owner's, verbatim. Do not paraphrase the H1s, the sub lines, the under-table
// sentences or the disclaimers.

const oz = 31.1035;

function stamp(at, lang) {
  if (!at) return '—';
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return '—';
  const loc = lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB';
  const opt = lang === 'de'
    ? { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : lang === 'es'
    ? { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  return d.toLocaleString(loc, opt) + ' UTC';
}

export function deEsPages(ctx) {
  const { P, price, TODAY } = ctx;
  const at = price && price.sourceAt ? price.sourceAt : '';
  const eur = k => P(k, 1, { cur: 'eur' });
  const usd = k => P(k, 1, { cur: 'usd' });

  const DE_ROWS = [
    [23.976, '999 ‰ (24 Karat)'],
    [21.984, '916 ‰ (22 Karat)'],
    [21.6, '900 ‰'],
    [19.992, '833 ‰ (20 Karat)'],
    [18, '750 ‰ (18 Karat)'],
    [14.04, '585 ‰ (14 Karat)'],
    [7.992, '333 ‰ (8 Karat)'],
  ];

  const de = {
    lang: 'de',
    slug: 'goldpreis',
    ctry: 'germany',
    noAds: true,
    alt: false,
    usesFx: true,
    lastmod: TODAY,
    alts: [['de', '/de/goldpreis/'], ['en', '/en/germany/'], ['x-default', '/en/germany/']],
    crumbs: [['Goldpreis in Deutschland', '/de/goldpreis/']],
    title: 'Goldpreis heute in Deutschland: Preis pro Gramm nach Feingehalt (EUR)',
    desc: 'Feingoldpreis in Euro pro Gramm für 999, 916, 900, 833, 750, 585 und 333 ‰, umgerechnet aus XAU/USD und dem Euro-Kurs, mit Quellzeit.',
    body: `<div class="hero"><h1>Goldpreis heute in Euro pro Gramm</h1><p class="hero-sub">Feingoldpreis nach Feingehalt in Promille (‰), umgerechnet aus dem Weltmarktpreis (XAU/USD) und dem aktuellen Euro-Kurs.</p><div class="update-badge"><span class="update-dot"></span>Live — mit Quellzeit und Aktualitätsstatus</div></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>Feingoldpreis nach Feingehalt</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>Feingehalt</th><th>Preis (EUR pro Gramm)</th><th>Preis (USD pro Gramm)</th></tr></thead>
<tbody>
${DE_ROWS.map(([k, label]) => `<tr><td>${label}</td><td class="n">${eur(k)}</td><td class="n">$${usd(k)}</td></tr>`).join('\n')}
</tbody></table></div>
<p class="note">Unze (31,1 g): ${P(23.976, oz, { cur: 'eur' })} EUR · Kilogramm: ${P(23.976, 1000, { cur: 'eur' })} EUR</p>
<p class="note">In Deutschland sind 585er (14 Karat) und 333er (8 Karat) Gold im Schmuck üblich. 21 Karat (875 ‰) ist hier kein Handelsstandard und wird deshalb nicht gezeigt.</p>
<p class="note">Referenzpreis für Feingold, kein Händlerpreis. Barren und Münzen werden mit Aufgeld gehandelt, bei kleinen Barren zweistellig in Prozent. Anlagegold in Barren- und Münzform ist in der EU mehrwertsteuerfrei.</p>
</section>
<p class="note">Stand: <span data-upd>${stamp(at, 'de')}</span></p>
<section class="card-section"><h2>Mehr zum Goldpreis in Deutschland</h2><div class="links-grid">
<a class="link-card" href="/en/germany/">Gold price in Germany (English)<span>24K, 22K, 21K, 18K</span></a>
<a class="link-card" href="/en/germany-gold-vat-tax-cash-rules/">Mehrwertsteuer, Steuer und Bargeldregeln<span>Gesetzestexte, Stand 23.11.2026</span></a>
<a class="link-card" href="/en/gold-melt-value-calculator-eur/">Schmelzwert-Rechner (EUR)<span>333, 585, 750</span></a>
</div></section>`,
    faq: [
      ['Was ist der Unterschied zwischen Feingehalt und Karat?', 'Karat gibt den Goldanteil in 24eln an, Feingehalt in Promille. 750 ‰ entspricht 18 Karat, 585 ‰ entspricht 14 Karat, 333 ‰ entspricht 8 Karat.'],
      ['Warum fehlt 21 Karat auf dieser Seite?', '21 Karat (875 ‰) ist in Deutschland kein Handelsstandard. Üblich sind 585 ‰ und 333 ‰ im Schmuck sowie 999 ‰ in Barren und Münzen.'],
      ['Ist das der Preis, den ich beim Händler zahle?', 'Nein. Das ist der Referenzpreis für Feingold. Barren und Münzen werden mit Aufgeld gehandelt, Schmuck zusätzlich mit Verarbeitung; die Rechnung des Händlers ist maßgeblich.'],
    ],
  };

  const ES_ROWS = [
    [18, '18 quilates (750 milésimas)'],
    [23.976, '24 quilates (999 milésimas)'],
    [21.984, '22 quilates (916 milésimas)'],
    [14.04, '14 quilates (585 milésimas)'],
  ];

  const es = {
    lang: 'es',
    slug: 'precio-del-oro',
    ctry: 'spain',
    noAds: true,
    alt: false,
    usesFx: true,
    lastmod: TODAY,
    alts: [['es', '/es/precio-del-oro/'], ['en', '/en/spain/'], ['x-default', '/en/spain/']],
    crumbs: [['Precio del oro en España', '/es/precio-del-oro/']],
    title: 'Precio del oro hoy en España: euros por gramo según quilates',
    desc: 'Valor orientativo del oro en euros por gramo para 18, 24, 22 y 14 quilates, calculado desde XAU/USD y el tipo de cambio del euro, con hora de la fuente.',
    body: `<div class="hero"><h1>Precio del oro hoy en España (€ por gramo)</h1><p class="hero-sub">Valor orientativo del oro según quilates, calculado desde el precio internacional (XAU/USD) y el tipo de cambio del euro.</p><div class="update-badge"><span class="update-dot"></span>En vivo — con hora de la fuente y estado de actualización</div></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>Valor del oro por quilates</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>Quilates</th><th>Precio (EUR por gramo)</th><th>Precio (USD por gramo)</th></tr></thead>
<tbody>
${ES_ROWS.map(([k, label]) => `<tr><td>${label}</td><td class="n">${eur(k)}</td><td class="n">$${usd(k)}</td></tr>`).join('\n')}
</tbody></table></div>
<p class="note">Onza (31,1 g): ${P(23.976, oz, { cur: 'eur' })} EUR · Kilogramo: ${P(23.976, 1000, { cur: 'eur' })} EUR</p>
<p class="note">En España la joyería se cotiza habitualmente en 18 quilates; el oro puro se muestra como referencia.</p>
<p class="note">Valor orientativo del metal, no el precio que paga una joyería ni una tienda de compraventa. El oro de inversión en lingotes y monedas está exento de IVA; la reventa tributa.</p>
</section>
<p class="note">Actualizado: <span data-upd>${stamp(at, 'es')}</span></p>
<section class="card-section"><h2>Más sobre el precio del oro en España</h2><div class="links-grid">
<a class="link-card" href="/en/spain/">Gold price in Spain (English)<span>24K, 22K, 21K, 18K</span></a>
<a class="link-card" href="/en/gold-melt-value-calculator-eur/">Calculadora de valor de fundición (EUR)<span>750, 585, 333</span></a>
</div></section>`,
    faq: [
      ['¿Por qué la página empieza por 18 quilates?', 'Porque es el quilate con el que se cotiza habitualmente la joyería en España. El oro puro (24 quilates) se muestra como referencia.'],
      ['¿Es este el precio que paga una joyería?', 'No. Es un valor orientativo del metal. La joyería añade fabricación y margen, y la tienda de compraventa aplica su propio descuento.'],
      ['¿El oro de inversión paga IVA en España?', 'Los lingotes y monedas de oro de inversión están exentos de IVA. La reventa posterior tributa según la normativa aplicable; esta página no es asesoramiento fiscal.'],
    ],
  };

  return [de, es];
}

// Symmetric hreflang: the existing English country pages that now have a de/es sibling gain the
// extra alternate. Nothing else about those pages changes.
export function linkDeEsAlternates(out) {
  const find = (lang, slug) => out.find(p => p.lang === lang && p.slug === slug);
  const de = find('de', 'goldpreis'), es = find('es', 'precio-del-oro');
  const g = find('en', 'germany'), s = find('en', 'spain');
  if (de && g) g.alts = [['en', '/en/germany/'], ['de', '/de/goldpreis/'], ['x-default', '/en/germany/']];
  if (es && s) s.alts = [['en', '/en/spain/'], ['es', '/es/precio-del-oro/'], ['x-default', '/en/spain/']];
  return out;
}
