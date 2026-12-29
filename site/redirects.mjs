// Old addresses with a close equivalent on the UAE site, or on our tools site for exchange rates. Everything else that
// was removed on 27 December 2026 (other countries, other languages, general finance) answers 404 on purpose: sending
// those pages to the home page would be treated as an error by search engines anyway.
const TOOLS = 'https://tools.maelumatii.com';

const BOTH = {
  '': 'gold-rate-today gcc countries assistant gold-price-per-gram articles/gold-gram-price-today-by-karat',
  'gold-price-yesterday': 'gold-forecast gold-price-forecast weekly-gold-report articles/gold-price-up-or-down-today articles/when-to-buy-gold',
  'gold-bars': 'gold-bar-calculator gold-dca-calculator gold-premium-over-spot gold-premium-breakeven-calculator articles/gold-bars-ingot-price-how-to-calculate articles/gold-dca-monthly-savings-guide',
  'used-gold-price': 'gold-resale-calculator gold-melt-value-calculator gold-melt-value-calculator-uk gold-melt-value-calculator-eur how-much-is-my-gold-worth sell-gold articles/sell-used-gold-price-how-it-works articles/gold-buy-sell-spread',
  'gold-ounce-tola-price': 'gold-price-per-ounce-today troy-ounce-vs-ounce articles/what-is-tola-gold-weight articles/gold-kilo-price-today articles/gold-ounce-price-usd-explained',
  'gold-coin-price': 'gold-sovereign gold-bullion-coins-guide articles/gold-pound-price-today-egypt-sovereign',
  'gold-price-usd': 'gold-trading-hours',
  'gold-18k': 'articles/white-gold-vs-rose-gold',
  'zakat-calculator': 'articles/gold-zakat-guide articles/gold-zakat-nisab-egypt',
  'uae-gold-markets': 'articles/gold-guide-uae',
  silver: 'silver-egypt silver-saudi silver-price-history gold-vs-silver articles/silver-price-today-how-calculated articles/gold-vs-silver-saving-guide',
  history: 'gold-history-data gold-price-history-by-year gold-price-history-timeline average-gold-price-by-year all-time-high-gold-price',
  'articles/gold-karats-difference': 'gold-purity-karats 14k-vs-18k-gold articles/gold-karats-how-to-calculate-gold-price articles/gold-weight-purity-guide',
  'articles/gold-bars-vs-jewellery': 'how-to-buy-gold-bars gold-coin-vs-gold-bar articles/swiss-vs-local-gold-bars-guide',
  'articles/how-to-spot-fake-gold-hallmarks': 'how-to-spot-fake-gold spot-fake-gold-jewelry-buying-abroad',
  'articles/how-gold-price-is-calculated': 'how-is-the-gold-price-set gold-spot-price-vs-futures-price articles/gold-price-today-how-calculated articles/world-gold-price-explained',
  'traveling-to-dubai-with-gold-customs': 'traveling-internationally-with-gold-and-cash declare-personal-gold-jewelry-at-customs'
};
const EN = { 'is-gold-cheaper-in-dubai-than-usa': 'best-countries-to-buy-24k-gold', 'how-much-gold-from-dubai-to-india': 'how-much-gold-carry-to-india-from-usa' };

// Exchange pages: the converter for the same pair when the tools site has one, else its list of pairs.
const PAIRS = new Set('sar-to-egp aed-to-egp usd-to-egp kwd-to-egp sar-to-usd aed-to-usd kwd-to-usd qar-to-usd'.split(' '));
const FX = 'aed-to-egp aed-to-eur aed-to-sar aed-to-usd egp-to-aed egp-to-kwd egp-to-sar egp-to-usd eur-to-aed eur-to-egp eur-to-sar eur-to-usd kwd-to-egp kwd-to-sar kwd-to-usd qar-to-usd sar-to-aed sar-to-egp sar-to-eur sar-to-kwd sar-to-usd usd-to-aed usd-to-eur usd-to-kwd usd-to-qar usd-to-sar'.split(' ');
const fxTarget = p => { const back = p.split('-to-').reverse().join('-to-'); return PAIRS.has(p) ? `/convert/${p}/` : PAIRS.has(back) ? `/convert/${back}/` : '/convert/'; };
const DOLLAR = { 'dollar-uae': 'aed-to-usd', 'dollar-saudi': 'sar-to-usd', 'dollar-kuwait': 'kwd-to-usd', 'dollar-qatar': 'qar-to-usd', 'dollar-bahrain': 'bhd-to-usd', 'dollar-oman': 'omr-to-usd', 'dollar-egypt': 'usd-to-egp' };
const SEND = { 'tahweel-folous': '', 'tahweel-folous-emarat-masr': 'aed-to-egp', 'tahweel-folous-saudia-masr': 'sar-to-egp', 'tahweel-folous-kuwait-masr': 'kwd-to-egp', 'tahweel-folous-qatar-masr': 'qar-to-egp', 'tahweel-folous-bahrain-masr': 'bhd-to-egp', 'tahweel-folous-oman-masr': 'omr-to-egp' };

export function redirectRules() {
  const rules = [], add = (from, to) => { rules.push([`/${from}/`, to], [`/${from}`, to]); };
  for (const [to, froms] of Object.entries(BOTH)) for (const f of froms.split(' ')) for (const L of ['', 'en/']) add(L + f, `/${L}${to ? to + '/' : ''}`);
  for (const [to, froms] of Object.entries(EN)) for (const f of froms.split(' ')) add('en/' + f, `/en/${to}/`);
  // Price pages that used to live under a country path but have an exact equivalent at the root. Nearest page, not the
  // home page: they are price pages with a specific karat and the root pages answer the same query. Main's decision,
  // 29 Dec 2026 — all three were live pages Google had crawled as recently as 15 December.
  for (const k of ['21k', '22k', '24k']) add(`saudi/gold-${k}`, `/gold-${k}/`);
  for (const L of ['', 'en/']) {
    for (const p of FX) add(L + p, TOOLS + (L ? '/en' : '') + (fxTarget(p) === '/convert/' && L ? '/' : fxTarget(p)));
    for (const [f, p] of Object.entries(DOLLAR)) add(L + f, `${TOOLS}${L ? '/en' : ''}/convert/${p}/`);
    add(L + 'dollar', TOOLS + '/convert/'); add(L + 'currency-converter', TOOLS + '/convert/'); add(L + 'egp-exchange-rates', TOOLS + '/egp-rates/');
  }
  // The sitemap used to be split in two files, and the picture had another name.
  rules.push(['/sitemap-1.xml', '/sitemap.xml'], ['/sitemap-2.xml', '/sitemap.xml'], ['/icons/og-image-v2.png', '/icons/og-uae.png']);
  for (const [f, p] of Object.entries(SEND)) add(f, `${TOOLS}/convert/${p ? p + '/' : ''}`);
  return rules;
}
