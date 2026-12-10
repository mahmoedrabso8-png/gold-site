// French gold price page (10 Dec 2026).
//
// One page for the French market, /fr/cours-de-l-or/. Wording is the owner's, verbatim: the H1, the
// sub line, the four row labels, the note under the table and the disclaimer. The row order stays
// 24 carats first as written, even though the note leads with 18 carats.
//
// Prices run through ctx.P(karat, weight, {cur:'eur', loc:'fr-FR'}) with karat scaled to 24:
// 999,9 ‰ = 23.976, 916 ‰ = 21.984, 750 ‰ = 18, 585 ‰ = 14.04. app.js divides data-k by 24, so a
// fractional karat updates live like any other.
//
// The tax sentence was checked against two official pages on 10 Dec 2026: douane.gouv.fr (TFOP:
// 11 % on precious metals plus the 0,50 % CRDS of art. 1600-0 I CGI) and economie.gouv.fr (11 % for
// métaux précieux, plus 0,5 % CRDS). The source line under the note records that check.

const oz = 31.1035;

function stamp(at, lang) {
  if (!at) return '—';
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return '—';
  const loc = lang === 'fr' ? 'fr-FR' : 'en-GB';
  return d.toLocaleString(loc, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' UTC';
}

export function frPages(ctx) {
  const { P, price, TODAY } = ctx;
  const at = price && price.sourceAt ? price.sourceAt : '';
  const LOC = 'fr-FR';
  const eur = k => P(k, 1, { cur: 'eur', loc: LOC });
  const usd = k => P(k, 1, { cur: 'usd', loc: LOC });

  const FR_ROWS = [
    [23.976, 'Or 24 carats (999,9 ‰)'],
    [21.984, 'Or 22 carats (916 ‰)'],
    [18, 'Or 18 carats (750 ‰)'],
    [14.04, 'Or 14 carats (585 ‰)'],
  ];

  const fr = {
    lang: 'fr',
    slug: 'cours-de-l-or',
    ctry: 'france',
    noAds: true,
    alt: false,
    usesFx: true,
    lastmod: TODAY,
    alts: [['fr', '/fr/cours-de-l-or/'], ['en', '/en/france/'], ['x-default', '/en/france/']],
    crumbs: [["Cours de l'or en France", '/fr/cours-de-l-or/']],
    title: "Cours de l'or aujourd'hui en France : prix du gramme en euros",
    desc: "Prix de l'or fin en euros par gramme pour 24, 22, 18 et 14 carats, calculé depuis le cours international (XAU/USD) et le taux de change de l'euro, avec l'heure de la source.",
    body: `<div class="hero"><h1>Cours de l'or aujourd'hui (€ par gramme)</h1><p class="hero-sub">Prix de l'or fin et de l'or 18 carats, calculé à partir du cours international (XAU/USD) et du taux de change de l'euro.</p><div class="update-badge"><span class="update-dot"></span>En direct — avec l'heure de la source et l'état de fraîcheur</div></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>Prix de l'or au gramme par carat</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>Carat</th><th>Prix (EUR par gramme)</th><th>Prix (USD par gramme)</th></tr></thead>
<tbody>
${FR_ROWS.map(([k, label]) => `<tr><td>${label}</td><td class="n">${eur(k)}</td><td class="n">$${usd(k)}</td></tr>`).join('\n')}
</tbody></table></div>
<p class="note">Once (31,1 g) : ${P(23.976, oz, { cur: 'eur', loc: LOC })} EUR · Kilogramme : ${P(23.976, 1000, { cur: 'eur', loc: LOC })} EUR</p>
<p class="note">En France, la bijouterie se traite en 18 carats (750 millièmes) et l'or 24 carats sert de référence. L'achat d'or d'investissement (lingots, pièces) est exonéré de TVA, mais la revente est imposée : taxe forfaitaire de 11 % sur les métaux précieux, plus 0,5 % de CRDS, sauf option pour le régime des plus-values réelles.</p>
<p class="note">Valeur indicative du métal, et non le prix pratiqué par un bijoutier ou un comptoir de rachat. Le cours évolue en continu.</p>
<p class="note">Régime fiscal vérifié le 10 décembre 2026 : <a href="https://www.douane.gouv.fr/demarche/sacquitter-de-la-taxe-forfaitaire-sur-les-objets-precieux-tfop" rel="noopener">douane.gouv.fr, TFOP</a> (11 % métaux précieux, CRDS 0,50 %) et <a href="https://www.economie.gouv.fr/particuliers/vente-objet-precieux-fiscalite-taxe" rel="noopener">economie.gouv.fr</a>. Cette page n'est pas un conseil fiscal.</p>
</section>
<p class="note">Mis à jour : <span data-upd>${stamp(at, 'fr')}</span></p>
<section class="card-section"><h2>Pour aller plus loin</h2><div class="links-grid">
<a class="link-card" href="/en/france/">Gold price in France (English)<span>24K, 22K, 21K, 18K</span></a>
<a class="link-card" href="/en/gold-melt-value-calculator-eur/">Calcul de la valeur de fonte (EUR)<span>750, 585, 333</span></a>
<a class="link-card" href="/en/gold-calculator/">Calculatrice or<span>EUR</span></a>
</div></section>`,
    faq: [
      ["Pourquoi la page commence-t-elle par 24 carats alors que la bijouterie française se traite en 18 ?", "L'or 24 carats est la référence : les autres carats se calculent à partir de lui. L'or 18 carats (750 millièmes) reste le standard de la bijouterie en France, et c'est le prix que suit un bijoutier."],
      ["Est-ce le prix payé par un bijoutier ou un comptoir de rachat ?", "Non. C'est la valeur du métal. Un bijoutier ajoute la fabrication et sa marge, et un comptoir de rachat applique sa propre décote."],
      ["L'or d'investissement est-il exonéré de TVA en France ?", "Oui pour les lingots et les pièces d'investissement. La revente par un particulier relève de la taxe forfaitaire sur les métaux précieux (11 % plus 0,5 % de CRDS), sauf option pour le régime des plus-values réelles. Cette page n'est pas un conseil fiscal."],
    ],
  };

  return [fr];
}

// Symmetric hreflang: the existing English France page gains the French alternate. Nothing else
// about that page changes.
export function linkFrAlternates(out) {
  const find = (lang, slug) => out.find(p => p.lang === lang && p.slug === slug);
  const fr = find('fr', 'cours-de-l-or');
  const en = find('en', 'france');
  if (fr && en) en.alts = [['en', '/en/france/'], ['fr', '/fr/cours-de-l-or/'], ['x-default', '/en/france/']];
  return out;
}
