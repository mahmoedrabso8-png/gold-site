// Japanese gold price page (10 Dec 2026).
//
// One page for Japan, /ja/kinka/. Page wording is the owner's, verbatim: the H1, the sub line, the
// four row labels, the note and the disclaimer. It needs the shared two-column component
// (price-columns.mjs) because it shows the price with and without 10 % consumption tax.
//
// UNVERIFIED CHROME: the nav, footer, status and source-time strings for ja are my own rendering of
// the existing ar/en strings, not the owner's text and not read by a native speaker. No ad spend or
// promotion behind this language until someone reads it.
//
// Prices run through ctx.P with karat scaled to 24: 999.9 = 23.9976, 916 = 21.984, 750 = 18,
// 585 = 14.04. The tax column is P(..., {pct: 10}) so the browser keeps both figures live.

import { priceTable, withTax } from './price-columns.mjs';

const oz = 31.1035;

function stamp(at) {
  if (!at) return '—';
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleString('ja-JP', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' UTC';
}

export function jaPages(ctx) {
  const { P, price, TODAY } = ctx;
  const at = price && price.sourceAt ? price.sourceAt : '';
  const LOC = 'ja-JP';
  const JPY = { cur: 'jpy', loc: LOC, d: 0 };

  const JA_ROWS = [
    [23.9976, '純金（24K・999.9）'],
    [21.984, '22金（916）'],
    [18, '18金（750）'],
    [14.04, '14金（585）'],
  ];

  const ja = {
    lang: 'ja',
    slug: 'kinka',
    ctry: 'japan',
    noAds: true,
    alt: false,
    usesFx: true,
    lastmod: TODAY,
    alts: [['ja', '/ja/kinka/'], ['en', '/en/japan/'], ['x-default', '/en/japan/']],
    crumbs: [['日本の金価格', '/ja/kinka/']],
    title: '今日の金価格（1グラム・税込）｜24K・22金・18金・14金の円換算',
    desc: '純金（24K）から14金までの1グラムあたりの参考価格を、国際相場（XAU/USD）と円相場から円換算し、消費税10%の税込と税抜で表示します。',
    body: `<div class="hero"><h1>今日の金価格（1グラム・税込）</h1><p class="hero-sub">純金（24K）と18金の国内参考価格を、国際相場（XAU/USD）と円相場から円換算し、消費税10%を含めて表示しています。</p><div class="update-badge"><span class="update-dot"></span>リアルタイム — 情報源の時刻と更新状態を表示</div></div>
<p id="price-error" class="error-box" hidden></p>
<section class="card-section"><h2>金種別・1グラムあたりの価格</h2>
${priceTable({
      headers: ['金の種類', '税込 円/g', '税抜 円/g'],
      rows: JA_ROWS.map(([k, label]) => [label, withTax(P, k, { ...JPY, pct: 10 }).reverse()]),
    })}
<p class="note">1オンス（31.1g）：${P(23.9976, oz, { ...JPY, pct: 10 })} 円（税込） · 1キログラム：${P(23.9976, 1000, { ...JPY, pct: 10 })} 円（税込）</p>
<p class="note">表示額は消費税10%込みの参考価格です。実際の販売価格はこれより高く、買取価格は販売価格より低くなります（田中貴金属の店頭小売価格21,769円/g・買取21,219円/g、12月10日17:00時点）。</p>
<p class="note">当サイトの価格は参考値であり、販売店の店頭価格ではありません。金地金の売買には消費税がかかります。価格は変動します。</p>
</section>
<p class="note">更新：<span data-upd>${stamp(at)}</span></p>
<section class="card-section"><h2>関連ページ</h2><div class="links-grid">
<a class="link-card" href="/en/japan/">Gold price in Japan (English)<span>24K, 22K, 21K, 18K</span></a>
<a class="link-card" href="/en/gold-calculator/">金の計算ツール<span>JPY</span></a>
</div></section>`,
    faq: [
      ['表示価格は税込ですか、税抜ですか？', '両方を並べています。税込は金属価値に消費税10%を加えた参考額、税抜は金属価値そのものです。店頭の販売価格や買取価格はこれとは別です。'],
      ['なぜ22金や14金も表示するのですか？', '同じ国際相場から金種ごとの含有率で計算できるためです。国内で実際に取引される中心は純金（24K）と18金です。'],
      ['この価格で金を売買できますか？', 'できません。参考値であり、販売店の店頭価格でも買取価格でもありません。実際の価格は店舗ごとに異なります。'],
    ],
  };

  return [ja];
}

// Symmetric hreflang: the existing English Japan page gains the Japanese alternate.
export function linkJaAlternates(out) {
  const find = (lang, slug) => out.find(p => p.lang === lang && p.slug === slug);
  const ja = find('ja', 'kinka');
  const en = find('en', 'japan');
  if (ja && en) en.alts = [['en', '/en/japan/'], ['ja', '/ja/kinka/'], ['x-default', '/en/japan/']];
  return out;
}
