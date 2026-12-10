// Korean gold price page (10 Dec 2026). NOT WIRED INTO THE BUILD YET.
//
// /ko/geumsise/. Page wording is the owner's, verbatim: the H1, the sub line, the row labels, the
// note and the disclaimer. The lead unit is 돈 (3.75 g), not the gram.
//
// BLOCKED ON ONE ANSWER: the 살 때 / 팔 때 split. Buy is derivable (metal value with 부가세 10 % on
// top, which the owner's note states). Sell is not: the owner's snapshot has 순금 at 710,000 buy and
// 612,000 sell per 돈, a 13.8 % gap that is a dealer margin, and no source for that margin exists in
// what we hold. Freezing today's margin into a live page is the defect the owner rejected on the
// German pages, so COLUMN_MODE stays 'c' (what can be derived honestly) until the owner answers:
//   'a' - owner supplies a sourced, datable margin rule; sell column recomputed from spot each build
//   'b' - buy and sell shown as a dated illustration exactly as the snapshot has them, with a live
//         metal-value column in between
//   'c' - buy side only (metal value with 10 % VAT), no sell column, and the note explains that the
//         buy/sell gap is the real trading cost
//
// UNVERIFIED CHROME: the ko nav, footer, status and source-time strings are our own rendering of the
// ar/en strings and have not been read by a native speaker. No ad spend or promotion behind ko until
// they have.

import { priceTable, withTax } from './price-columns.mjs';

const DON = 3.75;

function stamp(at) {
  if (!at) return '—';
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleString('ko-KR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' UTC';
}

const COLUMN_MODE = 'c';

export function koPages(ctx) {
  const { P, price, TODAY } = ctx;
  const at = price && price.sourceAt ? price.sourceAt : '';
  const LOC = 'ko-KR';
  const KRW = { cur: 'krw', loc: LOC, d: 0 };

  const KO_ROWS = [
    [24, '순금(24K)'],
    [18, '18K'],
    [14, '14K'],
  ];

  const rows = KO_ROWS.map(([k, label]) => {
    const metal = P(k, DON, KRW);
    const buy = P(k, DON, { ...KRW, pct: 10 });
    if (COLUMN_MODE === 'c') return [label, [buy, metal]];
    return [label, [buy, metal, '—']];   // modes a and b fill the sell and difference columns
  });

  const ko = {
    lang: 'ko',
    slug: 'geumsise',
    ctry: 'southkorea',
    noAds: true,
    alt: false,
    usesFx: true,
    lastmod: TODAY,
    // No English Korea page exists, so the page stands alone: self-referential hreflang only.
    alts: [['ko', '/ko/geumsise/'], ['x-default', '/ko/geumsise/']],
    crumbs: [['한국 금시세', '/ko/geumsise/']],
    title: '오늘의 금시세 (1돈 기준)｜순금·18K·14K 원화 환산',
    desc: '순금(24K), 18K, 14K의 1돈(3.75g) 기준 참고 시세를 국제 금값(XAU/USD)과 원·달러 환율로 계산해 보여드립니다.',
    body: `<div class="hero"><h1>오늘의 금시세 (1돈 기준)</h1><p class="hero-sub">순금(24K)·18K·14K의 1돈 기준 참고 시세를, 살 때 가격(부가세 10% 포함)과 금속 가치로 나눠서 보여드립니다. 1돈은 3.75g입니다.</p><div class="update-badge"><span class="update-dot"></span>실시간 — 출처 시각과 갱신 상태 표시</div></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>순도별 1돈 기준 시세</h2>
${priceTable({
      // The buy column is the metal value with 10 % VAT, which is what we can compute. A Korean shop's
      // 살 때 price also carries its own margin on top (the owner's snapshot has it about 7 % above
      // metal + VAT), so the header names the computation, not the shop's price.
      headers: COLUMN_MODE === 'c' ? ['순도', '금속 가치 + 부가세 10%', '금속 가치 (부가세 제외)'] : ['순도', '살 때', '금속 가치', '차이'],
      rows,
    })}
<p class="note">1그램: ${P(24, 1, KRW)} 원 · 1돈 = 3.75g 기준입니다.</p>
<p class="note">살 때 가격에는 부가세 10%가 포함되어 있습니다. 살 때와 팔 때의 차이가 실제 거래 비용이므로, 한 가격만 보면 오해하기 쉽습니다. 팔 때 가격은 매장과 거래소마다 달라 이 페이지에서는 제시하지 않습니다.</p>
<p class="note">본 페이지의 시세는 참고용이며 실제 거래 가격이 아닙니다. 매장과 거래소마다 가격이 다르고 금값은 실시간으로 변동합니다.</p>
</section>
<p class="note">업데이트: <span data-upd>${stamp(at)}</span></p>
<section class="card-section"><h2>관련 페이지</h2><div class="links-grid">
<a class="link-card" href="/en/gold-calculator/">금 계산기<span>KRW</span></a>
</div></section>`,
    faq: [
      ['1돈은 몇 그램인가요?', '3.75g입니다. 한국 금 시세는 1돈 기준으로 이야기하는 경우가 많아, 이 페이지도 1돈 기준으로 표시합니다.'],
      ['살 때 가격에 부가세가 포함되어 있나요?', '네. 살 때 가격에는 부가세 10%가 포함되어 있습니다. 금속 가치 열은 부가세를 제외한 값입니다.'],
      ['이 가격에 금을 살 수 있나요?', '아니요. 참고 시세이며 실제 거래 가격이 아닙니다. 매장과 거래소마다 가격이 다르고 금값은 실시간으로 변동합니다.'],
    ],
  };

  return [ko];
}

export function linkKoAlternates(out) {
  const find = (lang, slug) => out.find(p => p.lang === lang && p.slug === slug);
  const ko = find('ko', 'geumsise');
  const en = find('en', 'south-korea');
  if (ko && en) en.alts = [['en', '/en/south-korea/'], ['ko', '/ko/geumsise/'], ['x-default', '/en/south-korea/']];
  return out;
}
