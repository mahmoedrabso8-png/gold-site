// Global English entry page for the query "gold rate today" / "gold price for today".
// 19 Dec 2026: Search Console showed 21,000+ impressions at positions 5-6 for those two queries,
// landing on the Portuguese Brazil page (a Portuguese title, 0 clicks) because no English page of
// ours targets the generic intent. This page is that target: the international reference price,
// converted to a gram price by karat, dated, and a country table that sends the reader to the
// page for their own country. It is not the UAE page and does not repeat its shop-level content.
// Decimals per currency, copied from the country config in content.mjs (the pages this table
// links to). If the two ever drift, tests/reconcile.mjs fails the build — which is the point.
const DEC = {'AED': 2, 'AUD': 2, 'BDT': 0, 'BHD': 3, 'BRL': 2, 'CAD': 2, 'CHF': 2, 'CNY': 2, 'DZD': 0, 'EGP': 0, 'EUR': 2, 'GBP': 2, 'GHS': 2, 'IDR': 0, 'INR': 0, 'IQD': 0, 'JOD': 3, 'JPY': 0, 'KES': 0, 'KWD': 3, 'LBP': 0, 'LKR': 0, 'LYD': 2, 'MAD': 2, 'MXN': 2, 'MYR': 2, 'NGN': 0, 'NPR': 0, 'OMR': 3, 'PHP': 0, 'PKR': 0, 'QAR': 2, 'SAR': 2, 'SGD': 2, 'THB': 2, 'TND': 2, 'TRY': 0, 'USD': 2, 'VND': 0, 'YER': 0, 'ZAR': 2};
export function goldRateTodayPages(ctx) {
  const { P, fmt, updated, url, rateOf, g24, TROY, TOLA } = ctx;
  const usd = (k, w = 1) => P(k, w, { cur: 'usd' });
  const MAIN = ['usa', 'uk', 'saudi', 'uae', 'egypt', 'india', 'pakistan', 'turkey', 'canada', 'australia', 'germany', 'japan', 'china', 'brazil', 'mexico', 'philippines', 'indonesia', 'malaysia', 'singapore', 'southafrica'];
  const byslug = Object.fromEntries(ctx.markets.map(m => [m.slug, m]));
  const rows = MAIN.map(s => byslug[s]).filter(Boolean).filter(m => rateOf(m.currency) != null);
  // Plain-text figures for the FAQ (the JSON-LD strips tags, so keep this one tag-free).
  const plain = (k, w = 1) => {
    const r = rateOf('usd');
    if (g24 == null || !r) return '—';
    return fmt((g24 * k / 24) * w / ctx.AED * r, 2);
  };
  const local = m => P(24, 1, { cur: m.currency.toLowerCase(), d: DEC[m.currency] ?? 2 });
  const local21 = m => P(21, 1, { cur: m.currency.toLowerCase(), d: DEC[m.currency] ?? 2 });

  const body = `<div class="hero"><h1>Gold Rate Today</h1><p class="hero-sub">The international spot price of gold, converted to a price per gram by karat, with the time it was read. A reference price, not a shop price.</p><div class="update-badge"><span class="update-dot"></span>Read at the source time</div></div>
<p class="note">Gold reference from Swissquote (XAU/USD). The badge carries the source time and the freshness state; on a market closure it reads CLOSED with the last quote time. <a href="#method">Source and method</a>.</p>

<section class="card-section"><h2>Gold rate today: ounce and gram</h2><div class="table-wrap"><table class="data-table responsive-prices"><thead><tr><th>Measure</th><th>Price (USD)</th></tr></thead><tbody>
<tr><td data-label="Measure"><strong>1 troy ounce (XAU/USD)</strong></td><td class="n" data-label="Price (USD)">$${usd(24, TROY)}</td></tr>
<tr><td data-label="Measure">24K · per gram</td><td class="n" data-label="Price (USD)">$${usd(24)}</td></tr>
<tr><td data-label="Measure">22K · per gram</td><td class="n" data-label="Price (USD)">$${usd(22)}</td></tr>
<tr><td data-label="Measure">21K · per gram</td><td class="n" data-label="Price (USD)">$${usd(21)}</td></tr>
<tr><td data-label="Measure">18K · per gram</td><td class="n" data-label="Price (USD)">$${usd(18)}</td></tr>
</tbody></table></div><p class="note" data-nosnippet>Raw gold reference, before making charges, tax or dealer margin. 1 troy ounce = 31.1035 g. Karat price = ounce price ÷ 31.1035 × (karat ÷ 24).</p></section>

<section class="card-section"><h2>Gold price for today by karat and weight</h2><div class="table-wrap"><table class="data-table responsive-prices"><thead><tr><th>Karat</th><th>1 gram</th><th>10 grams</th><th>1 tola (11.664 g)</th><th>1 ounce</th></tr></thead><tbody>
${[24, 22, 21, 18].map(k => `<tr><td data-label="Karat"><a href="/en/gold-${k}k/"><strong>${k}K</strong></a> <span class="sub">${k === 24 ? '99.99%' : k === 22 ? '91.7%' : k === 21 ? '87.5%' : '75%'}</span></td><td class="n" data-label="1 gram">$${usd(k)}</td><td class="n" data-label="10 grams">$${usd(k, 10)}</td><td class="n" data-label="1 tola">$${usd(k, TOLA)}</td><td class="n" data-label="1 ounce">$${usd(k, TROY)}</td></tr>`).join('')}
</tbody></table></div><p class="note">All figures in US dollars, from the same ounce price and the same read time shown at the top of this page.</p></section>

<section class="card-section"><h2>Gold rate today in other countries</h2><p class="note">The same ounce price converted into each country's currency at today's reference exchange rate. Open a country for its own page, in its own currency and karats.</p><div class="table-wrap"><table class="data-table responsive-prices"><thead><tr><th>Country</th><th>Currency</th><th>24K per gram</th><th>21K per gram</th></tr></thead><tbody>
${rows.map(m => `<tr><td data-label="Country"><a href="${url('en', m.slug === 'uae' ? '' : m.slug)}"><strong>${m.en}</strong></a></td><td data-label="Currency">${m.currency}</td><td class="n" data-label="24K per gram">${local(m)}</td><td class="n" data-label="21K per gram">${local21(m)}</td></tr>`).join('')}
</tbody></table></div><p class="note"><a href="${url('en', 'countries')}">All countries</a> · <a href="${url('en', 'gcc')}">Gulf comparison</a> · <a href="${url('en', 'gold-price-usd')}">Gold price in US dollars</a></p></section>

<section class="card-section"><h2>What this page is, and what it is not</h2><div class="prose">
<p>This is the <strong>international reference price</strong> of gold, the same XAU/USD quote the market trades on, converted into a price per gram by karat. It is the number every shop starts from, and it is not the number you pay.</p>
<p>A jeweller adds a <strong>making charge</strong> per piece and, where the country charges it, tax on top: the UAE adds 5% VAT on jewellery, India adds 3% GST on gold and 5% on making charges, and other countries differ. A dealer also quotes its own buy and sell prices around the reference. None of that is on this page.</p>
<p>Because the currencies differ, the same ounce gives a different gram price in every country, and a country whose currency is pegged to the dollar moves only with the ounce price. The Saudi riyal is pegged at 3.75 and the UAE dirham at 3.6725, so for those two the gram price in local currency changes only when gold moves.</p>
<p>Use the country table above to open the page for your own country, in your own currency.</p></div></section>

<section class="card-section" id="method"><h2>How the gold rate today is calculated</h2><div class="prose">
<p><strong>Ounce price:</strong> the spot XAU/USD quote, read at the time shown at the top of this page. <strong>Gram price:</strong> ounce price ÷ 31.1035 (grams in a troy ounce). <strong>Karat price:</strong> the 24K gram price × (karat ÷ 24), so 22K is 91.7% of the 24K price, 21K is 87.5% and 18K is 75%.</p>
<p><strong>Other currencies:</strong> the USD rate from the reference exchange-rate feed named below, applied to the dollar gram price. These are daily reference rates, not bank or exchange-shop quotes, and the page shows their source time next to the gold price time.</p>
<p>If the source stops responding, the last stored price is shown with its own time and marked as delayed or stale rather than presented as live. This page never shows a price without the time it was read.</p></div></section>

<section class="card-section"><h2>Data source and method</h2><div class="trust-grid">
<div class="trust-item"><strong>Spot price</strong>Swissquote (XAU/USD), based on international market prices. Read at ${updated('en')} Dubai time.</div>
<div class="trust-item"><strong>Exchange rates</strong>open.er-api.com daily reference rates, with their own source time. Not a bank or exchange-shop rate.</div>
<div class="trust-item"><strong>Refresh</strong>The page refreshes its price while it is open, and is rebuilt on every site build. Every figure carries the time it was read.</div>
<div class="trust-item"><strong>What is excluded</strong>Making charges, VAT and other taxes, dealer margins, and buy/sell spreads. Shop prices are higher than this reference.</div>
</div></section>

<section class="card-section"><h2>More gold rates and tools</h2><div class="links-grid">
<a class="link-card" href="/en/gold-24k/">24K gold rate<span>Per gram, tola and ounce</span></a>
<a class="link-card" href="/en/gold-22k/">22K gold rate<span>916 jewellery gold</span></a>
<a class="link-card" href="/en/gold-21k/">21K gold rate<span>Gulf jewellery standard</span></a>
<a class="link-card" href="/en/gold-18k/">18K gold rate<span>Diamond-setting gold</span></a>
<a class="link-card" href="/en/gold-bars/">Gold bar prices<span>1 g to 1 kg</span></a>
<a class="link-card" href="/en/gold-calculator/">Gold calculator<span>Add making charges and VAT</span></a>
<a class="link-card" href="/en/gold-price-yesterday/">Gold price yesterday<span>Last 10 days</span></a>
<a class="link-card" href="/en/countries/">All countries<span>Gold rate by country</span></a>
</div></section>`;

  const faq = [
    ['What is the gold rate today?', `The international spot price is $${plain(24, TROY)} per troy ounce, which is $${plain(24)} per gram for 24K, $${plain(22)} for 22K, $${plain(21)} for 21K and $${plain(18)} for 18K, read at the time shown at the top of this page in Dubai time. These are reference prices before making charges and tax.`],
    ['Is this the price I pay in a shop?', 'No. A shop adds a making charge per piece and any tax the country applies, and quotes its own buy and sell prices around this reference. The reference is what the shop starts from, not what you pay.'],
    ['Why is the gold price different in each country?', 'Because each country has its own currency. The ounce price is the same everywhere, but the gram price in local currency depends on that currency against the dollar. The Saudi riyal and the UAE dirham are pegged to the dollar, so their local gram price moves only when gold moves.'],
    ['How often does the gold rate on this page update?', 'The page fetches the latest quote while it is open and is rebuilt on every site build. Every figure carries the time it was read, and a price that cannot be refreshed is marked as delayed or stale rather than shown as live.'],
  ];

  return [{
    lang: 'en', slug: 'gold-rate-today', lastmod: ctx.TODAY,
    title: 'Gold Rate Today: Live Gold Price per Gram and Ounce (USD)',
    desc: `The gold rate today: the spot ounce price and the per-gram price in 24K, 22K, 21K and 18K in US dollars, with the read time and the rate in ${rows.length} countries.`,
    crumbs: [['Gold rate today', '/en/gold-rate-today/']],
    body, faq,
  }];
}
