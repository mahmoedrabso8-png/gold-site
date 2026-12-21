// Brazilian gold price page (10 Dec 2026).
//
// One page for Brazil, /pt/cotacao-do-ouro/. Wording is the owner's, verbatim: the H1, the sub line,
// the four row labels, the note under the table and the disclaimer. The note leads with 18k while the
// row order stays 24k first, as written. No IOF percentage appears anywhere, on the owner's
// instruction: the rate sits in decree, it goes stale, and the reader's point is that gold is a
// financial asset.
//
// Prices run through ctx.P(karat, weight, {cur:'brl', loc:'pt-BR'}) with karat scaled to 24:
// 999 = 23.976, 916 = 21.984, 750 = 18, 585 = 14.04. app.js divides data-k by 24, so a fractional
// karat updates live like any other.
//
// The legal reference was checked on 10 Dec 2026 against the Planalto text of Lei 7.766/1989
// (https://www.planalto.gov.br/ccivil_03/leis/l7766.htm): art. 1 considers gold a financial asset or
// exchange instrument when it is destined to the financial market or to exchange-policy operations.
// The page keeps the owner's wording and gives no rate.

const oz = 31.1035;

function stamp(at, lang) {
  if (!at) return '—';
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return '—';
  const loc = lang === 'pt' ? 'pt-BR' : 'en-GB';
  return d.toLocaleString(loc, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' UTC';
}

export function ptPages(ctx) {
  const { P, price, TODAY } = ctx;
  const at = price && price.sourceAt ? price.sourceAt : '';
  const LOC = 'pt-BR';
  const brl = k => P(k, 1, { cur: 'brl', loc: LOC });
  const usd = k => P(k, 1, { cur: 'usd', loc: LOC });

  const PT_ROWS = [
    [23.976, 'Ouro 24k (999)'],
    [21.984, 'Ouro 22k (916)'],
    [18, 'Ouro 18k (750)'],
    [14.04, 'Ouro 14k (585)'],
  ];

  const pt = {
    lang: 'pt',
    slug: 'cotacao-do-ouro',
    ctry: 'brazil',
    noAds: true,
    alt: false,
    usesFx: true,
    lastmod: TODAY,
    alts: [['pt', '/pt/cotacao-do-ouro/'], ['en', '/en/brazil/'], ['x-default', '/en/brazil/']],
    crumbs: [['Cotação do ouro no Brasil', '/pt/cotacao-do-ouro/']],
    title: 'Cotação do Ouro Hoje no Brasil (R$/g): 24K, 18K, Onça e Quilo',
    desc: 'Veja o preço do grama do ouro hoje em reais (BRL) para ouro 24k (999), 22k, 18k (750) e 14k, além da onça e do quilo — calculado ao vivo pela cotação XAU/USD e dólar comercial.',
    body: `<div class="hero"><h1>Cotação do ouro hoje (R$ por grama)</h1><p class="hero-sub">Preço do ouro 24k (999) e 18k (750) em reais, calculado a partir da cotação internacional (XAU/USD) e do dólar comercial.</p><div class="update-badge"><span class="update-dot"></span>Ao vivo — com hora da fonte e estado de atualização</div></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>Preço do ouro por grama e por quilate</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>Quilate</th><th>Preço (BRL por grama)</th><th>Preço (USD por grama)</th></tr></thead>
<tbody>
${PT_ROWS.map(([k, label]) => `<tr><td>${label}</td><td class="n">${brl(k)}</td><td class="n">$${usd(k)}</td></tr>`).join('\n')}
</tbody></table></div>
<p class="note">Onça (31,1 g): ${P(23.976, oz, { cur: 'brl', loc: LOC })} BRL · Quilograma: ${P(23.976, 1000, { cur: 'brl', loc: LOC })} BRL</p>
<p class="note">No Brasil a joia é vendida em 18k; o ouro 24k serve de referência. O ouro é ativo financeiro pela Lei 7.766/1989, então a negociação tem tratamento tributário próprio e o preço de loja ainda inclui margem e mão de obra.</p>
<p class="note">Valor de referência do metal, não é o preço pago por uma joalheria nem por uma compradora de ouro usado. A cotação varia ao longo do dia.</p>
<p class="note">Esta página não dá percentual de imposto: alíquotas ficam em norma e mudam, e a nota fiscal é a referência.</p>
</section>
<p class="note">Atualizado: <span data-upd>${stamp(at, 'pt')}</span></p>
<section class="card-section"><h2>Mais sobre a cotação do ouro no Brasil</h2><div class="links-grid">
<a class="link-card" href="/en/brazil/">Gold price in Brazil (English)<span>24K, 22K, 21K, 18K</span></a>
<a class="link-card" href="/en/gold-calculator/">Calculadora de ouro<span>BRL</span></a>
<a class="link-card" href="/en/gold-bars/">Gold bars<span>1 g a 1 kg</span></a>
</div></section>`,
    faq: [
      ['Por que a página começa em 24k se a joia no Brasil é vendida em 18k?', 'O ouro 24k é a referência: os outros quilates saem dele por regra de três. O 18k (750) é o padrão da joia brasileira, e é esse preço que a loja acompanha.'],
      ['Este é o preço que uma joalheria paga?', 'Não. É o valor do metal. A joalheria acrescenta mão de obra e margem, e quem compra ouro usado aplica o próprio desconto.'],
      ['O ouro paga imposto no Brasil?', 'O ouro é ativo financeiro pela Lei 7.766/1989, então a negociação tem tratamento tributário próprio, diferente do de uma mercadoria comum. Esta página não informa alíquota: elas ficam em norma, mudam com o tempo, e a nota fiscal é a referência.'],
    ],
  };

  return [pt];
}

// Symmetric hreflang: the existing English Brazil page gains the Portuguese alternate. Nothing else
// about that page changes.
export function linkPtAlternates(out) {
  const find = (lang, slug) => out.find(p => p.lang === lang && p.slug === slug);
  const pt = find('pt', 'cotacao-do-ouro');
  const en = find('en', 'brazil');
  if (pt && en) en.alts = [['en', '/en/brazil/'], ['pt', '/pt/cotacao-do-ouro/'], ['x-default', '/en/brazil/']];
  return out;
}
