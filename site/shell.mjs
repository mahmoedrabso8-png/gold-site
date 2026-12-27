// The page around the content: head, header, footer and structured data.
import { SITE, T, date, esc, strip, url } from './core.mjs';
import { dgjgPack } from '../dgjg-move.mjs';

export const NAME = { ar: 'أسعار الذهب في الإمارات', en: 'UAE Gold Prices' };
const ORG = SITE + '/#organization';
const SOCIAL = ['https://t.me/emaratijob', 'https://play.google.com/store/apps/details?id=com.goldprices.today'];
export const FONTS = ['readex-arabic.v1.woff2', 'readex-latin.v1.woff2'];

// The mark: the same gold bar as on the home page.
export const MARK = '<svg class="mark" viewBox="0 0 48 34" aria-hidden="true"><path d="M2 22 14 6h32L34 22Z" fill="#f6cd6a"/><path d="M2 22h32v8H2Z" fill="#b57b17"/><path d="M34 22 46 6v8L34 30Z" fill="#855508"/><path d="M10 19 17.5 9h21L31 19Z" fill="none" stroke="#b57b17" stroke-width="1.4"/></svg>';

const NAV = L => [
  ['', T(L, 'سعر اليوم', 'Today')], ['gold-bars', T(L, 'السبائك', 'Bars')], ['gold-coin-price', T(L, 'الجنيه الذهب', 'Coins')], ['used-gold-price', T(L, 'بيع المستعمل', 'Sell used')],
  ['gold-calculator', T(L, 'الحاسبة', 'Calculator')], ['uae-gold-markets', T(L, 'أسواق الذهب', 'Gold souks')], ['gold-price-yesterday', T(L, 'أمس والأسبوع', 'Yesterday')], ['articles', T(L, 'الأدلة', 'Guides')]];

const FOOT = L => [
  [T(L, 'الأسعار', 'Prices'), [['gold-24k', T(L, 'عيار 24', '24K')], ['gold-22k', T(L, 'عيار 22', '22K')], ['gold-21k', T(L, 'عيار 21', '21K')], ['gold-18k', T(L, 'عيار 18', '18K')], ['gold-ounce-tola-price', T(L, 'الأونصة والتولة والكيلو', 'Ounce, tola and kilo')], ['gold-price-usd', T(L, 'السعر بالدولار', 'Price in dollars')], ['silver', T(L, 'الفضة', 'Silver')], ['history', T(L, 'أرشيف الأسعار', 'Price archive')]]],
  [T(L, 'أسواق الذهب', 'Gold souks'), [['dubai-gold-souk', T(L, 'سوق الذهب في دبي', 'Dubai Gold Souk')], ['gold-price-sharjah', T(L, 'الذهب في الشارقة', 'Gold in Sharjah')], ['gold-price-abu-dhabi', T(L, 'الذهب في أبوظبي', 'Gold in Abu Dhabi')], ['uae-gold-markets', T(L, 'كل الإمارات', 'All emirates')]]],
  [T(L, 'أدوات', 'Tools'), [['gold-calculator', T(L, 'حاسبة الفاتورة', 'Invoice calculator')], ['zakat-calculator', T(L, 'زكاة الذهب', 'Zakat')], ['gold-shop-comparison', T(L, 'مقارنة عرضين', 'Compare two quotes')], ['gold-portfolio', T(L, 'محفظة الذهب', 'My gold')], ['price-alerts', T(L, 'تنبيه السعر', 'Price alert')], ['gold-weight-converter', T(L, 'محوّل الوزن', 'Weight converter')]]],
  [T(L, 'الموقع', 'About'), [['about', T(L, 'من نحن', 'About us')], ['methodology', T(L, 'كيف نحسب السعر', 'How we calculate')], ['corrections', T(L, 'التصحيحات', 'Corrections')], ['contact', T(L, 'اتصل بنا', 'Contact')], ['embed', T(L, 'أضف السعر لموقعك', 'Embed the price')], ['privacy', T(L, 'الخصوصية', 'Privacy')], ['terms', T(L, 'الشروط', 'Terms')]]]];

const org = L => ({ '@type': 'Organization', '@id': ORG, name: NAME[L], url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/icons/icon-512x512.png', width: 512, height: 512 } });

function schema(p, ctx) {
  const L = p.lang, self = SITE + url(L, p.slug), out = [];
  if (!p.slug) {
    out.push({ '@type': 'WebSite', '@id': SITE + '/#website', name: NAME[L], alternateName: ['ذهب الإمارات', 'UAE Gold Prices', 'معلوماتي', 'Maelumatii', 'maelumatii.com'], url: SITE + '/', inLanguage: L, publisher: { '@id': ORG } });
    out.push({ ...org(L), alternateName: ['ذهب الإمارات', 'معلوماتي', 'Maelumatii'], areaServed: { '@type': 'Country', name: 'United Arab Emirates' }, sameAs: SOCIAL, publishingPrinciples: SITE + url(L, 'methodology'), correctionsPolicy: SITE + url(L, 'corrections'), contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', url: SITE + url(L, 'contact'), availableLanguage: ['ar', 'en'] } });
  }
  out.push(p.article
    ? { '@type': 'Article', headline: strip(p.h1), description: p.desc, datePublished: p.article.published, dateModified: p.article.updated, inLanguage: L, mainEntityOfPage: self, image: SITE + '/icons/og-uae.png', author: org(L), publisher: org(L) }
    : { '@type': 'WebPage', '@id': self, name: strip(p.h1), description: p.desc, url: self, inLanguage: L, dateModified: p.lastmod || ctx.today, isPartOf: { '@type': 'WebSite', '@id': SITE + '/#website', name: NAME[L], url: SITE + '/' }, publisher: org(L) });
  if (p.crumbs) out.push({ '@type': 'BreadcrumbList', itemListElement: [[T(L, 'سعر الذهب اليوم', 'Gold price today'), url(L)], ...p.crumbs].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
  if (p.faq) out.push({ '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: strip(q), acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) });
  if (p.schema) out.push(...p.schema);
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': out }).replace(/</g, '\\u003c')}</script>`;
}

// Alternates: a page that exists in both languages names both; a page in one language names itself.
export function alternates(p) {
  if (p.noindex) return [];
  const ar = p.pair === false ? null : p.lang === 'ar' ? p.slug : p.pair ?? p.slug;
  const en = p.pair === false ? null : p.lang === 'en' ? p.slug : p.pair ?? p.slug;
  if (ar == null || en == null) { const u = url(p.lang, p.slug); return [[p.lang, u], ['x-default', u]]; }
  const a = url('ar', ar), e = url('en', en);
  return [['ar', a], ['en', e], ['ar-AE', a], ['en-AE', e], ['x-default', a]];
}

export function render(p, ctx) {
  const L = p.lang, en = L === 'en', self = SITE + url(L, p.slug);
  const other = p.pair === false ? url(en ? 'ar' : 'en') : url(en ? 'ar' : 'en', p.pair ?? p.slug);
  const link = ([slug, t]) => `<a href="${url(L, slug)}"${slug === p.slug ? ' aria-current="page"' : ''}>${t}</a>`;
  const crumbs = p.crumbs ? `<nav class="crumbs" aria-label="${T(L, 'مسار الصفحة', 'Breadcrumb')}"><a href="${url(L)}">${T(L, 'سعر الذهب اليوم', 'Gold price today')}</a>${p.crumbs.map(([t, u], i) => i < p.crumbs.length - 1 ? `<a href="${u}">${t}</a>` : `<span>${t}</span>`).join('')}</nav>` : '';
  const q = ctx.price, quote = JSON.stringify({ g24: ctx.g24, usd: q.usd, at: q.sourceAt, sourceAt: q.sourceAt, fetchedAt: q.fetchedAt, storedAt: q.storedAt || null });
  return `<!DOCTYPE html>
<html lang="${L}" dir="${en ? 'ltr' : 'rtl'}">
<head>
<meta charset="UTF-8" />
<meta name='mitgo-verification' content='ab65209b-62b2-4ab3-9ed1-893664678212' />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}"${p.live ? ` data-live="${esc(p.live)}"` : ''} />
<meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow, max-snippet:-1, max-image-preview:large'}" />
${p.noindex ? '' : `<link rel="canonical" href="${self}" />
${alternates(p).map(([h, u]) => `<link rel="alternate" hreflang="${h}" href="${SITE + u}" />`).join('\n')}`}
<meta property="og:type" content="${p.article ? 'article' : 'website'}" />
<meta property="og:url" content="${self}" />
<meta property="og:title" content="${esc(p.title)}" />
<meta property="og:description" content="${esc(p.desc)}" />
<meta property="og:image" content="${SITE}/icons/og-uae.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="${en ? 'en_AE' : 'ar_AE'}" />
<meta property="og:site_name" content="${NAME[L]}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="geo.region" content="AE" />
<link rel="manifest" href="/manifest.json" />
<meta name="theme-color" content="#3a0a1f" />
<meta name='impact-site-verification' value='ee223c5b-b180-4a88-be01-07f2f845a6a9'>
<meta name="apple-mobile-web-app-title" content="${T(L, 'ذهب الإمارات', 'UAE Gold')}" />
<link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" href="/icons/icon-96x96.png" type="image/png" />
${(en ? FONTS.slice(1) : FONTS).map(f => `<link rel="preload" href="/fonts/${f}" as="font" type="font/woff2" crossorigin />`).join('\n')}
<style>${ctx.css}</style>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1982414703735990" data-overlays="bottom" crossorigin="anonymous"></script>
${schema(p, ctx)}
${ctx.analytics}
</head>
<body class="${p.cls || 'page'}" data-dgjg-days="${dgjgPack(ctx.days)}">
<a class="skip" href="#main">${T(L, 'تجاوز إلى المحتوى', 'Skip to content')}</a>
<header class="top"><div class="wrap"><a class="logo" href="${url(L)}">${MARK}<span>${NAME[L]}</span></a><a class="lang" href="${other}" hreflang="${en ? 'ar' : 'en'}" lang="${en ? 'ar' : 'en'}">${en ? 'العربية' : 'English'}</a></div>
<nav class="nav" aria-label="${T(L, 'أقسام الموقع', 'Site sections')}"><div class="wrap">${NAV(L).map(link).join('')}</div></nav></header>
<main id="main">
<div class="hero"><div class="wrap">${crumbs}<h1 class="google-anno-skip">${p.h1}</h1>${p.hero}</div></div>
<div class="wrap body">${p.body}</div>
</main>
<footer class="foot"><div class="wrap"><div class="foot-cols">${FOOT(L).map(([t, ls]) => `<div><b>${t}</b>${ls.map(link).join('')}</div>`).join('')}</div>
<div class="foot-sites"><a href="https://t.me/emaratijob" rel="noopener">${T(L, 'سعر الذهب على تيليجرام', 'Gold price on Telegram')}</a><a href="https://play.google.com/store/apps/details?id=com.goldprices.today" rel="noopener">${T(L, 'تطبيق أندرويد', 'Android app')}</a><a href="https://www.google.com/preferences/source?q=maelumatii.com" rel="noopener">${T(L, 'فضّلنا في جوجل', 'Prefer us on Google')}</a><a href="https://jobs.maelumatii.com/${en ? 'en/uae/' : 'country/uae'}">${T(L, 'وظائف الإمارات', 'UAE jobs')}</a><a href="https://tools.maelumatii.com/">${T(L, 'محوّلات ومواقيت الصلاة', 'Converters and prayer times')}</a></div></div>
<p class="wrap">${T(L, 'سعر المحلات من مجموعة دبي للذهب والمجوهرات (DGJG)، والذهب الخام من سعر Swissquote العالمي عند 3.6725 درهم للدولار. كلاهما قبل المصنعية والضريبة، وليس عرض محل ولا نصيحة استثمارية.', 'Shop prices come from the Dubai Jewellery Group (DGJG); raw gold is the Swissquote world price at 3.6725 dirhams to the dollar. Both exclude making charges and VAT, and neither is a shop offer or investment advice.')} © ${ctx.today.slice(0, 4)} maelumatii.com</p></footer>
<script>window.__QUOTE=${quote};window.__G=${ctx.g24 ? ctx.g24.toFixed(4) : 'null'};window.__SHOP=${ctx.shop ? JSON.stringify(ctx.shop) : 'null'};window.__FX=${JSON.stringify({ INR: ctx.fx.INR || null, PKR: ctx.fx.PKR || null })};window.__AG=${ctx.ag ? ctx.ag.toFixed(4) : 'null'};</script>
<script src="/assets/app.js?v=${ctx.v}" defer></script>
</body>
</html>
`;
}
