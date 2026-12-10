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
  const eur = k => P(k, 1, { cur: 'eur', loc: LOC });
  const usd = k => P(k, 1, { cur: 'usd', loc: LOC });
  let LOC = 'de-DE';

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
<section class="card-section"><h2>Goldpreis nach Feingehalt</h2><div class="links-grid">
<a class="link-card" href="/de/goldpreis/gold-999/">999 (24 Karat)<span>Feingold, Barren und M&#252;nzen</span></a>
<a class="link-card" href="/de/goldpreis/gold-750/">750 (18 Karat)<span>H&#246;herwertiger Schmuck</span></a>
<a class="link-card" href="/de/goldpreis/gold-585/">585 (14 Karat)<span>Der deutsche Schmuckstandard</span></a>
<a class="link-card" href="/de/goldpreis/gold-333/">333 (8 Karat)<span>Leichter Schmuck, g&#252;nstige Legierung</span></a>
</div></section>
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

  LOC = 'es-ES';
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
<section class="card-section"><h2>Precio del oro por quilates</h2><div class="links-grid">
<a class="link-card" href="/es/precio-del-oro/quilates-18/">18 quilates<span>El est&#225;ndar de la joyer&#237;a espa&#241;ola</span></a>
<a class="link-card" href="/es/precio-del-oro/quilates-24/">24 quilates<span>Oro puro, referencia</span></a>
<a class="link-card" href="/es/precio-del-oro/quilates-22/">22 quilates<span>Joyer&#237;a de importaci&#243;n</span></a>
<a class="link-card" href="/es/precio-del-oro/quilates-14/">14 quilates<span>Joyer&#237;a de uso diario</span></a>
</div></section>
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

// ── de/es karat pages ────────────────────────────────────────────────────────
const DE_KARAT = [
  { slug: 'gold-999', k: 23.976, short: '999 (24 Karat)',
    h1: 'Goldpreis 999 (24 Karat) heute in Euro',
    sub: '999 ‰ Feingoldanteil · Feingold für Barren und Anlagemünzen',
    title: 'Goldpreis 999 (24 Karat) heute: Preis pro Gramm in Euro',
    desc: 'Preis für 999er Gold (24 Karat, 999 ‰) pro Gramm, Unze und Kilogramm in Euro und US-Dollar, umgerechnet aus dem Weltgoldpreis (XAU/USD) und dem Euro-Kurs.',
    h2: 'Was ist 999er Gold?',
    about: '<p><strong>999er Gold</strong> ist Feingold: 999 von 1000 Teilen sind Gold, also 99,9 %. Es ist das Metall für Barren und Anlagemünzen. Für Schmuck ist es zu weich, weil es sich leicht verbiegt und verkratzt.</p><p>Händler und Banken verkaufen Barren mit einem Aufgeld über dem Materialwert, das bei kleineren Gewichten anteilig größer ist. Beim Verkauf ziehen Händler einen Abschlag ab.</p>',
    faq: [['Was kostet ein Gramm 999er Gold heute?', 'Der Preis steht oben in Euro pro Gramm und wird aus dem Weltgoldpreis und dem aktuellen Euro-Kurs berechnet.'],
          ['Ist 999er Gold für Schmuck geeignet?', 'Kaum. Feingold ist zu weich für Ringe und Ketten; dafür werden 750er, 585er und 333er Legierungen verwendet.']] },
  { slug: 'gold-750', k: 18, short: '750 (18 Karat)',
    h1: 'Goldpreis 750 (18 Karat) heute in Euro',
    sub: '750 ‰ Feingoldanteil · 18 von 24 Teilen Gold',
    title: 'Goldpreis 750 (18 Karat) heute: Preis pro Gramm in Euro',
    desc: 'Preis für 750er Gold (18 Karat, 750 ‰) pro Gramm, Unze und Kilogramm in Euro und US-Dollar, umgerechnet aus dem Weltgoldpreis (XAU/USD) und dem Euro-Kurs.',
    h2: 'Was ist 750er Gold?',
    about: '<p><strong>750er Gold</strong> enthält 750 von 1000 Teilen Feingold, also 75 %, entsprechend 18 Karat. Es ist härter als Feingold und wird für höherwertigen Schmuck verwendet: Ringe, Ketten und Fassungen mit Steinen.</p><p>Gepunktet wird es mit <strong>750</strong> oder <strong>18K</strong>. Der Rest der Legierung sind Silber, Kupfer und andere Metalle, die Farbe und Härte bestimmen.</p>',
    faq: [['Was kostet ein Gramm 750er Gold heute?', 'Der Preis steht oben in Euro pro Gramm und wird aus dem Weltgoldpreis und dem aktuellen Euro-Kurs berechnet.'],
          ['Wie erkenne ich 750er Gold?', 'An der Punze 750 oder 18K an Ring, Verschluss oder Plakette. Ohne Punze hilft nur eine Prüfung beim Fachhändler.']] },
  { slug: 'gold-585', k: 14.04, short: '585 (14 Karat)',
    h1: 'Goldpreis 585 (14 Karat) heute in Euro',
    sub: '585 ‰ Feingoldanteil · 14 von 24 Teilen Gold',
    title: 'Goldpreis 585 (14 Karat) heute: Preis pro Gramm in Euro',
    desc: 'Preis für 585er Gold (14 Karat, 585 ‰) pro Gramm, Unze und Kilogramm in Euro und US-Dollar, umgerechnet aus dem Weltgoldpreis (XAU/USD) und dem Euro-Kurs.',
    h2: 'Was ist 585er Gold?',
    about: '<p><strong>585er Gold</strong> enthält 585 von 1000 Teilen Feingold, also 58,5 %, entsprechend 14 Karat. Es ist in Deutschland eine der gebräuchlichsten Legierungen für Schmuck, weil es härter und abriebfester ist als 750er und 999er Gold.</p><p>Gepunktet wird es mit <strong>585</strong> oder <strong>14K</strong>. Ringe, Ketten und Armbänder aus 585er Gold halten den täglichen Gebrauch besser aus als höhere Feingehalte.</p>',
    faq: [['Was kostet ein Gramm 585er Gold heute?', 'Der Preis steht oben in Euro pro Gramm und wird aus dem Weltgoldpreis und dem aktuellen Euro-Kurs berechnet.'],
          ['Ist 585er Gold gut für einen Ehering?', 'Ja. 585er Gold wird in Deutschland häufig für Eheringe verwendet, weil es härter ist als 750er Gold und den täglichen Gebrauch besser aushält.']] },
  { slug: 'gold-333', k: 7.992, short: '333 (8 Karat)',
    h1: 'Goldpreis 333 (8 Karat) heute in Euro',
    sub: '333 ‰ Feingoldanteil · 8 von 24 Teilen Gold',
    title: 'Goldpreis 333 (8 Karat) heute: Preis pro Gramm in Euro',
    desc: 'Preis für 333er Gold (8 Karat, 333 ‰) pro Gramm, Unze und Kilogramm in Euro und US-Dollar, umgerechnet aus dem Weltgoldpreis (XAU/USD) und dem Euro-Kurs.',
    h2: 'Was ist 333er Gold?',
    about: '<p><strong>333er Gold</strong> enthält 333 von 1000 Teilen Feingold, also 33,3 %, entsprechend 8 Karat. Es ist die Legierung mit dem niedrigsten Goldanteil, die im deutschen Handel üblich ist, und wird vor allem für leichte Ketten, Armbänder und Anhänger verwendet.</p><p>Gepunktet wird es mit <strong>333</strong> oder <strong>8K</strong>. Wegen des hohen Anteils anderer Metalle kann es bei empfindlicher Haut Reaktionen auslösen.</p>',
    faq: [['Was kostet ein Gramm 333er Gold heute?', 'Der Preis steht oben in Euro pro Gramm und wird aus dem Weltgoldpreis und dem aktuellen Euro-Kurs berechnet.'],
          ['Warum ist 333er Gold billiger als 585er?', 'Weil nur 33,3 % des Gewichts Gold ist statt 58,5 %. Der Preis richtet sich nach dem Feingoldanteil, nicht nach dem Gewicht allein.']] },
];
const ES_KARAT = [
  { slug: 'quilates-18', k: 18, short: '18 quilates',
    h1: 'Precio del oro de 18 quilates hoy en España',
    sub: '750 milésimas · 18 de 24 partes de oro',
    title: 'Precio del oro de 18 quilates hoy en España (€ por gramo)',
    desc: 'Precio del oro de 18 quilates (750 milésimas) por gramo, onza y kilo en euros y dólares, calculado desde el precio internacional (XAU/USD) y el tipo de cambio del euro.',
    h2: '¿Qué es el oro de 18 quilates?',
    about: '<p>El <strong>oro de 18 quilates</strong> contiene 750 de 1000 partes de oro puro, es decir, un 75 %. Es una de las leyes más habituales en la joyería española: aguanta mejor el uso diario que el oro puro y conserva un color amarillo intenso.</p><p>Se marca con <strong>750</strong> o <strong>18K</strong>. El resto de la aleación son plata y cobre, que fijan el tono y la dureza.</p>',
    faq: [['¿Cuánto cuesta un gramo de oro de 18 quilates hoy?', 'El precio aparece arriba en euros por gramo, calculado desde el precio internacional del oro y el tipo de cambio del euro.'],
          ['¿Es buena ley para joyería de uso diario?', 'Sí. En España la joyería se cotiza habitualmente en 18 quilates por su dureza y su color.']] },
  { slug: 'quilates-24', k: 23.976, short: '24 quilates',
    h1: 'Precio del oro de 24 quilates hoy en España',
    sub: '999 milésimas · oro puro, referencia del mercado',
    title: 'Precio del oro de 24 quilates hoy en España (€ por gramo)',
    desc: 'Precio del oro de 24 quilates (999 milésimas) por gramo, onza y kilo en euros y dólares, calculado desde el precio internacional (XAU/USD) y el tipo de cambio del euro.',
    h2: '¿Qué es el oro de 24 quilates?',
    about: '<p>El <strong>oro de 24 quilates</strong> es oro puro: 999 de 1000 partes. Se usa en lingotes y monedas de inversión. Para joyería es demasiado blando y se deforma con el uso.</p><p>Los lingotes se venden con una prima sobre el valor del metal que sube en las piezas pequeñas. Al revender, el comprador aplica un descuento.</p>',
    faq: [['¿Cuánto cuesta un gramo de oro de 24 quilates hoy?', 'El precio aparece arriba en euros por gramo, calculado desde el precio internacional del oro y el tipo de cambio del euro.'],
          ['¿Sirve el oro de 24 quilates para joyería?', 'No es lo habitual: es demasiado blando. Para joyería se usa 18 quilates, y en piezas de importación 22 y 14.']] },
  { slug: 'quilates-22', k: 21.984, short: '22 quilates',
    h1: 'Precio del oro de 22 quilates hoy en España',
    sub: '916 milésimas · 22 de 24 partes de oro',
    title: 'Precio del oro de 22 quilates hoy en España (€ por gramo)',
    desc: 'Precio del oro de 22 quilates (916 milésimas) por gramo, onza y kilo en euros y dólares, calculado desde el precio internacional (XAU/USD) y el tipo de cambio del euro.',
    h2: '¿Qué es el oro de 22 quilates?',
    about: '<p>El <strong>oro de 22 quilates</strong> contiene 916 de 1000 partes de oro, un 91,6 %. Es habitual en joyería de importación, sobre todo india y del Golfo, y en piezas de boda.</p><p>Se marca con <strong>916</strong> o <strong>22K</strong>. Es más blando que el de 18 quilates y se raya con facilidad.</p>',
    faq: [['¿Cuánto cuesta un gramo de oro de 22 quilates hoy?', 'El precio aparece arriba en euros por gramo, calculado desde el precio internacional del oro y el tipo de cambio del euro.'],
          ['¿Se vende mucho en España?', 'Menos que el de 18 quilates. Aparece sobre todo en joyería importada y en piezas tradicionales.']] },
  { slug: 'quilates-14', k: 14.04, short: '14 quilates',
    h1: 'Precio del oro de 14 quilates hoy en España',
    sub: '585 milésimas · 14 de 24 partes de oro',
    title: 'Precio del oro de 14 quilates hoy en España (€ por gramo)',
    desc: 'Precio del oro de 14 quilates (585 milésimas) por gramo, onza y kilo en euros y dólares, calculado desde el precio internacional (XAU/USD) y el tipo de cambio del euro.',
    h2: '¿Qué es el oro de 14 quilates?',
    about: '<p>El <strong>oro de 14 quilates</strong> contiene 585 de 1000 partes de oro, un 58,5 %. Es una ley frecuente en joyería de uso diario por su dureza, y habitual en piezas de importación y en relojes.</p><p>Se marca con <strong>585</strong> o <strong>14K</strong>. Al llevar más metal de aleación, su color es algo más pálido que el de 18 quilates.</p>',
    faq: [['¿Cuánto cuesta un gramo de oro de 14 quilates hoy?', 'El precio aparece arriba en euros por gramo, calculado desde el precio internacional del oro y el tipo de cambio del euro.'],
          ['¿Es oro de menor calidad?', 'Tiene menos oro por gramo que el de 18 quilates, pero es más duro. El precio por gramo es menor porque el contenido de oro es del 58,5 %.']] },
];

export function deEsKaratPages(ctx) {
  const { P, price, TODAY } = ctx;
  const at = price && price.sourceAt ? price.sourceAt : '';
  const out = [];
  const DE_ROWS = [['1 g', 1], ['5 g', 5], ['10 g', 10], ['31,1 g (1 Unze)', 31.1035], ['100 g', 100], ['1 kg', 1000]];
  const ES_ROWS = [['1 g', 1], ['5 g', 5], ['10 g', 10], ['31,1 g (1 onza)', 31.1035], ['100 g', 100], ['1 kg', 1000]];
  const deFormula = '<p>Formel: Preis je Gramm = (Unzenpreis in USD × USD/EUR ÷ 31,1035) × Feingehalt.</p>';
  const esFormula = '<p>Fórmula: precio por gramo = (precio de la onza en USD × USD/EUR ÷ 31,1035) × ley.</p>';
  const deHonest = 'Der Preis oben ist der Materialwert, berechnet aus dem Weltgoldpreis und dem Euro-Kurs. Er ist kein Händlerpreis: Aufschläge für Verarbeitung und Handel kommen beim Kauf dazu, beim Verkauf ziehen Händler einen Abschlag ab.';
  const esHonest = 'El precio de arriba es el valor del metal, calculado desde el precio internacional y el tipo de cambio del euro. No es el precio de una joyería: la mano de obra y el margen se suman al comprar, y al vender se aplica un descuento.';
  let LOC = 'de-DE';
  for (const g of DE_KARAT) {
    out.push({
      lang: 'de', slug: 'goldpreis/' + g.slug, ctry: 'germany', noAds: true, alt: true, usesFx: true, lastmod: TODAY,
      alts: [['de', '/de/goldpreis/' + g.slug + '/'], ['x-default', '/de/goldpreis/' + g.slug + '/']],
      crumbs: [['Goldpreis in Deutschland', '/de/goldpreis/'], [g.short, '/de/goldpreis/' + g.slug + '/']],
      title: g.title,
      desc: g.desc,
      body: `<div class="hero"><h1>${g.h1}</h1><p class="hero-sub">${g.sub}</p></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>Preis nach Gewicht</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>Gewicht</th><th>Preis (EUR)</th><th>Preis (USD)</th></tr></thead>
<tbody>
${DE_ROWS.map(([label, w]) => `<tr><td>${label}</td><td class="n">${P(g.k, w, { cur: 'eur', loc: LOC })}</td><td class="n">$${P(g.k, w, { cur: 'usd', loc: LOC })}</td></tr>`).join('\n')}
</tbody></table></div>
<p class="note">Unze (31,1 g): ${P(g.k, 31.1035, { cur: 'eur', loc: LOC })} EUR · Kilogramm: ${P(g.k, 1000, { cur: 'eur', loc: LOC })} EUR</p>
</section>
<p class="note">Stand: <span data-upd>${stamp(at, 'de')}</span></p>
<section class="card-section"><h2>${g.h2}</h2><div class="prose">${g.about}${deFormula}<p class="note">${deHonest}</p></div></section>
<section class="card-section"><h2>Weitere Feingehalte</h2><div class="links-grid">
<a class="link-card" href="/de/goldpreis/">Goldpreis in Deutschland<span>Alle Feingehalte auf einer Seite</span></a>
${DE_KARAT.filter(o => o.slug !== g.slug).map(o => `<a class="link-card" href="/de/goldpreis/${o.slug}/">${o.short}<span>Preis pro Gramm in Euro</span></a>`).join('\n')}
</div></section>`,
      faq: g.faq,
    });
  }
  LOC = 'es-ES';
  for (const g of ES_KARAT) {
    out.push({
      lang: 'es', slug: 'precio-del-oro/' + g.slug, ctry: 'spain', noAds: true, alt: true, usesFx: true, lastmod: TODAY,
      alts: [['es', '/es/precio-del-oro/' + g.slug + '/'], ['x-default', '/es/precio-del-oro/' + g.slug + '/']],
      crumbs: [['Precio del oro en España', '/es/precio-del-oro/'], [g.short, '/es/precio-del-oro/' + g.slug + '/']],
      title: g.title,
      desc: g.desc,
      body: `<div class="hero"><h1>${g.h1}</h1><p class="hero-sub">${g.sub}</p></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>Precio por peso</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>Peso</th><th>Precio (EUR)</th><th>Precio (USD)</th></tr></thead>
<tbody>
${ES_ROWS.map(([label, w]) => `<tr><td>${label}</td><td class="n">${P(g.k, w, { cur: 'eur', loc: LOC })}</td><td class="n">$${P(g.k, w, { cur: 'usd', loc: LOC })}</td></tr>`).join('\n')}
</tbody></table></div>
<p class="note">Onza (31,1 g): ${P(g.k, 31.1035, { cur: 'eur', loc: LOC })} EUR · Kilogramo: ${P(g.k, 1000, { cur: 'eur', loc: LOC })} EUR</p>
</section>
<p class="note">Actualizado: <span data-upd>${stamp(at, 'es')}</span></p>
<section class="card-section"><h2>${g.h2}</h2><div class="prose">${g.about}${esFormula}<p class="note">${esHonest}</p></div></section>
<section class="card-section"><h2>Otros quilates</h2><div class="links-grid">
<a class="link-card" href="/es/precio-del-oro/">Precio del oro en España<span>Todos los quilates en una página</span></a>
${ES_KARAT.filter(o => o.slug !== g.slug).map(o => `<a class="link-card" href="/es/precio-del-oro/${o.slug}/">${o.short}<span>Precio por gramo en euros</span></a>`).join('\n')}
</div></section>`,
      faq: g.faq,
    });
  }
  return out;
}
