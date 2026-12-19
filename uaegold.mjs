// UAE gold price site (uaegoldprices.maelumatii.com) — bilingual multi-page static portal.
// Spot: Swissquote XAU/USD (same source as the main site). Retail: DGJG via dubaicityofgold.com.
// Writes a static site into dist-uaegold/. No client-side price fetching: every build is a real
// snapshot, and each page carries both the source time and the build time it was rendered from.

import fs from 'node:fs';
import path from 'node:path';
import { fetchXAU } from './price-source.mjs';
import { fetchDgjg } from './retail-source.mjs';
import { marketClosed } from './price-state.mjs';

const AED = 3.6725;
const TROY = 31.1034768;
const TOLA = 11.6638038;
const OUT = 'dist-uaegold';
const DAILY = 'data/uaegold-daily.json';
const KARATS = [24, 22, 21, 18, 14];
const MAIN_KARATS = [24, 22, 21, 18];

const DUBAI = 'Asia/Dubai';
const HOST = (process.env.UAEGOLD_HOST || 'uaegoldprices.maelumatii.com').replace(/^https?:\/\//, '').replace(/\/$/, '');
const PUBLIC = process.env.UAEGOLD_PUBLIC !== 'false';
const ORIGIN = 'https://' + HOST;

function dubaiParts(d = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: DUBAI, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
}

function dubaiTime(iso, lang) {
  if (!iso) return lang === 'ar' ? 'غير متاح' : 'unavailable';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: DUBAI, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
}

const n2 = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── daily reference file ────────────────────────────────────────────────────────────────────────
function readDaily() {
  try {
    const d = JSON.parse(fs.readFileSync(DAILY, 'utf8'));
    if (Array.isArray(d.days)) return d;
  } catch {}
  return { days: [] };
}

function upsertToday(daily, day, g24) {
  const row = daily.days.find((r) => r.day === day);
  if (row) row.g24 = +g24.toFixed(2);
  else daily.days.push({ day, g24: +g24.toFixed(2) });
  daily.days.sort((a, b) => (a.day < b.day ? -1 : 1));
  daily.days = daily.days.slice(-120);
  daily.updated = new Date().toISOString();
  return daily;
}

// ── live sources ────────────────────────────────────────────────────────────────────────────────
const [xau, dg] = await Promise.all([fetchXAU(), fetchDgjg()]);
if (!(xau.usd > 0)) throw new Error('no spot price');
const karats = dg.karats;
for (const k of KARATS) {
  if (k !== 14 && !(karats[k] > 0)) throw new Error('DGJG missing ' + k + 'K');
}
if (!(karats[14] > 0)) karats[14] = +(karats[24] * 14 / 24).toFixed(2);

const g24usd = xau.usd / TROY;
const raw = Object.fromEntries(KARATS.map((k) => [k, (g24usd * k) / 24 * AED]));
const rawUsd = Object.fromEntries(KARATS.map((k) => [k, (g24usd * k) / 24]));
const ounceAed = xau.usd * AED;
const { day: today } = dubaiParts();

const daily = upsertToday(readDaily(), today, raw[24]);
const prev = [...daily.days].reverse().find((r) => r.day < today);
const prev24 = prev ? prev.g24 : null;
const chg = prev24 ? ((raw[24] - prev24) / prev24) * 100 : null;
const prev21 = prev24 ? (prev24 * 21) / 24 : null;

// Sanity: retail 24K must sit above raw 24K and inside the expected band.
const gap24 = ((karats[24] - raw[24]) / raw[24]) * 100;
if (!(gap24 > 0.5 && gap24 < 6)) throw new Error('retail 24K gap out of band: ' + gap24.toFixed(2) + '%');

const quoteIso = xau.quoteAt || xau.sourceAt;
const quoteAgeMin = quoteIso ? (Date.now() - Date.parse(quoteIso)) / 60000 : Infinity;
// The market shuts from Friday 22:00Z to Sunday 23:00Z. A quote from a shut market is the current
// price, not a stale one, so the refusal below only applies while the market is open. Even then a
// weekend quote is bounded: past 72 hours the feed is broken, not closed.
const closed = marketClosed();
const CLOSED_MAX_AGE_MIN = 72 * 60;
if (!(quoteAgeMin >= 0 && quoteAgeMin < 240) && !(closed && quoteAgeMin < CLOSED_MAX_AGE_MIN)) {
  throw new Error('price source is stale: quote ' + quoteIso + ' is ' + Math.round(quoteAgeMin) + ' min old' + (closed ? ' (market closed, beyond the 72h limit)' : ''));
}
// On a closed day the figures are the last close, so the reader-facing labels say so and the
// change pill does not imply a move.
const builtAt = new Date().toISOString();
const buildStamp = new Date().toISOString().slice(0, 16) + 'Z';
const history = daily.days.slice(-14).reverse();
const chartSeries = daily.days.slice(-21);

const ADSENSE = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1982414703735990" crossorigin="anonymous"></script>
<meta name="google-adsense-account" content="ca-pub-1982414703735990">`;

// GA4 tag and consent gate, byte-identical to the block the main sites serve. Shared file so the
// two gold sites and the main site can never drift apart on the consent gate.
const ANALYTICS = fs.readFileSync('analytics-tag.html', 'utf8').trim();

const KINFO = {
  24: {
    purity: '99.99%', mark: '999.9',
    ar: {
      name: 'عيار 24', badge: 'ذهب خالص للسبائك',
      use: 'السبائك الاستثمارية والعملات الذهبية والتولة للادخار',
      intro: 'الذهب عيار 24 هو أنقى عيار متداول في أسواق الإمارات بنسبة 99.99% (ختم 999.9)، وهو المرجع الأساسي الذي تُشتق منه أسعار كافة العيارات الأخرى، ويُفضَّل في السبائك السويسرية والمحلية (1 غرام إلى 1 كيلو وسبائك 10 تولة) لتمتعه بنسبة صفر ضريبة قيمة مضافة متى استوفى شروط الذهب الاستثماري.',
      tips: [
        'السبائك الاستثمارية بنقاء 99% فأكثر القابلة للتداول في الأسواق العالمية تخضع لنسبة 0% ضريبة قيمة مضافة في الإمارات وفق المادة 36 من اللائحة التنفيذية.',
        'كلما زاد وزن السبيكة (10 تولة أو 100 غرام فأكثر) انخفضت علاوة التصنيع لكل غرام مقارنة بالسبائك الصغيرة (1–5 غرام).',
        'احتفظ بالسبيكة داخل غلافها الأصلي المختوم مع الفاتورة والرقم التسلسلي لضمان أفضل سعر عند إعادة البيع.',
      ],
      faq: [
        ['كم سعر غرام الذهب عيار 24 في الإمارات اليوم؟', `السعر الخام المرجعي لعيار 24 اليوم هو ${n2(raw[24])} درهم للغرام، وسعر التجزئة المقترح من مجموعة دبي للذهب والمجوهرات هو ${n2(karats[24])} درهم للغرام قبل أي علاوة سبيكة أو مصنعية.`],
        ['هل توجد ضريبة قيمة مضافة على سبائك عيار 24 في الإمارات؟', 'تخضع السبائك والعملات الذهبية الاستثمارية بنقاء 99% فأكثر القابلة للتداول في أسواق السبائك العالمية لنسبة صفر ضريبة (0%) وفق ضوابط الهيئة الاتحادية للضرائب، بخلاف المشغولات الخاضعة لضريبة 5%.'],
        ['كم وزن سبيكة 10 تولة عيار 24؟', 'تزن سبيكة 10 تولة نحو 116.64 غرام (التولة الواحدة = 11.664 غرام)، وهي الأكثر انتشاراً لدى المستثمرين في سوق الذهب بدبي.'],
      ],
    },
    en: {
      name: '24K Gold', badge: 'Pure bullion gold',
      use: 'investment gold bars, coins and 10-tola bullion',
      intro: '24 karat gold is the purest grade traded in the UAE at 99.99% fineness (hallmark 999.9). It sets the base rate for all other karats and is the standard choice for Swiss and UAE-minted investment bars (1 g to 1 kg and 10-tola bars), qualifying for 0% VAT when meeting UAE investment precious-metal criteria.',
      tips: [
        'Qualifying investment gold (99%+ purity in globally tradeable bullion form) is zero-rated (0% VAT) under UAE FTA Executive Regulation Article 36.',
        'Larger bars such as 50 g, 100 g or 10-tola carry lower per-gram premiums over spot than 1 g–5 g retail bars.',
        'Keep the sealed assay card and original invoice intact to achieve the tightest buyback spread in Dubai Gold Souk.',
      ],
      faq: [
        ['What is the 24K gold price in the UAE today?', `Today's 24K raw reference rate is AED ${n2(raw[24])} per gram, and the Dubai Gold & Jewellery Group (DGJG) suggested retail rate is AED ${n2(karats[24])} per gram before dealer premiums.`],
        ['Is 24K bullion VAT-free in Dubai?', 'Yes, qualifying investment gold bars and coins of 99% purity or higher in tradeable bullion form are zero-rated (0% VAT) under UAE tax law, unlike jewellery which carries 5% VAT.'],
        ['How much does a 10-tola 24K gold bar weigh?', 'A 10-tola bar weighs 116.64 grams (1 tola = 11.664 g) and is one of the most liquid bullion formats in Dubai.'],
      ],
    },
  },
  22: {
    purity: '91.7%', mark: '916',
    ar: {
      name: 'عيار 22', badge: 'مجوهرات فاخرة (916)',
      use: 'الأساور والقلائد وأطقم الأعراس والمجوهرات الآسيوية',
      intro: 'الذهب عيار 22 يحتوي على 91.7% ذهب خالص ويحمل ختم 916، ويُعد العيار الأكثر مبيعاً في سوق الذهب بديرة ودبي للمجوهرات اليومية الثقيلة والأساور وأطقم الأعراس، لجمعه بين البريق الأصفر القريب من عيار 24 ومتانة أفضل للصياغة.',
      tips: [
        'تحقق من وجود ختم 916 الواضح على القطعة واطلب تفصيل سعر الغرام والمصنعية والضريبة 5% كل بند على حدة في الفاتورة.',
        'قارن المصنعية بين أكثر من محل في سوق الذهب بديرة أو الشارقة، لأن سعر الغرام المعلن متقارب بينما تتفاوت المصنعية بوضوح حسب النقش.',
        'السياح والزوار يمكنهم طلب فاتورة استرداد ضريبة القيمة المضافة (Planet Tax Free) في المحلات المشاركة عند الشراء بجواز السفر.',
      ],
      faq: [
        ['كم سعر غرام الذهب عيار 22 في دبي والإمارات اليوم؟', `السعر الخام المرجعي لعيار 22 اليوم هو ${n2(raw[22])} درهم للغرام، وسعر التجزئة المقترح من مجموعة دبي للذهب والمجوهرات هو ${n2(karats[22])} درهم للغرام قبل المصنعية وضريبة 5%.`],
        ['ما معنى ختم 916 على الذهب عيار 22؟', 'يرمز ختم 916 إلى أن القطعة تحتوي على 916 جزءاً من الذهب الخالص في كل 1000 جزء (نحو 91.7%)، وهو المعيار العالمي المعتمد لعيار 22.'],
        ['هل يشمل سعر عيار 22 المعروض المصنعية والضريبة؟', 'لا؛ الأسعار المعروضة لا تشمل أجرة المصنعية ولا ضريبة القيمة المضافة 5% المفروضة على المشغولات. استخدم الحاسبة لحساب الفاتورة النهائية.'],
      ],
    },
    en: {
      name: '22K Gold', badge: '916 Fine Jewellery',
      use: 'bangles, necklaces, bridal sets and South Asian jewellery',
      intro: '22 karat gold contains 91.7% pure gold (hallmark 916) and is the flagship jewellery karat across Dubai Deira Gold Souk. It delivers a deep yellow lustre close to 24K with enough alloy strength for bangles, chains and bridal sets.',
      tips: [
        'Confirm the 916 hallmark and ask for an itemized invoice separating the gram rate, making charge and 5% VAT.',
        'Shop around on making charges — Dubai retailers quote almost identical base gram rates, so making charges drive the real difference.',
        'Tourists can claim VAT refunds via Planet Tax Free at participating UAE jewellers by presenting their passport at checkout.',
      ],
      faq: [
        ['What is the 22K gold rate in Dubai today?', `Today's 22K raw reference rate is AED ${n2(raw[22])} per gram, while DGJG suggested retail stands at AED ${n2(karats[22])} per gram before making charges and 5% VAT.`],
        ['What does the 916 hallmark mean?', '916 indicates 916 parts pure gold per 1,000 (91.6%–91.7%), the standard fineness for 22K jewellery in the UAE.'],
        ['Does the 22K rate include making charges and VAT?', 'No. Retail shops add design-dependent making charges and 5% VAT on gold jewellery. Use the UAE calculator above to estimate the full invoice.'],
      ],
    },
  },
  21: {
    purity: '87.5%', mark: '875',
    ar: {
      name: 'عيار 21', badge: 'الأكثر طلباً خليجياً',
      use: 'المجوهرات الخليجية والعربية والشبكة والجنيه الذهب',
      intro: 'الذهب عيار 21 هو العيار الأكثر شعبية في المجوهرات الخليجية والعربية بنسبة نقاء 87.5% (ختم 875). يوازن ببراعة بين الحفاظ على القيمة والصلابة للاستخدام اليومي، كما يُصك منه الجنيه الذهب التقليدي (8 غرام عيار 21).',
      tips: [
        'الجنيه الذهب (8 غرام عيار 21) تبلغ قيمته الخام اليوم ' + n2(raw[21] * 8) + ' درهم إماراتي قبل المصنعية أو علاوة الصك.',
        'احسب تكلفة القطعة قبل التفاوض عبر حاسبة الذهب لمعرفة أثر المصنعية (عادة 5–25 درهم للغرام حسب التصميم) وضريبة 5%.',
        'عند بيع الذهب المستعمل يقيّم التاجر القطعة على وزنها الصافي بسعر الخام مخصوماً منه هامش الشراء، ولا تُسترد المصنعية.',
      ],
      faq: [
        ['كم سعر غرام الذهب عيار 21 في الإمارات اليوم؟', `السعر الخام المرجعي لعيار 21 اليوم هو ${n2(raw[21])} درهم للغرام، وسعر التجزئة المقترح من مجموعة دبي للذهب والمجوهرات هو ${n2(karats[21])} درهم للغرام قبل المصنعية وضريبة 5%.`],
        ['كم سعر الجنيه الذهب عيار 21 في الإمارات اليوم؟', `قيمة الذهب الخام في الجنيه الذهب (8 غرام عيار 21) تبلغ ${n2(raw[21] * 8)} درهم إماراتي اليوم، وبسعر التجزئة المقترح DGJG نحو ${n2(karats[21] * 8)} درهم قبل المصنعية والضريبة.`],
        ['ما الفرق بين عيار 21 وعيار 22 في الإمارات؟', 'عيار 22 يحتوي على 91.7% ذهب خالص بينما عيار 21 يحتوي على 87.5%. عيار 21 أصلب قليلاً للاستخدام اليومي وهو الأكثر رواجاً في التصاميم الخليجية والعربية.'],
      ],
    },
    en: {
      name: '21K Gold', badge: 'Gulf Favourite (875)',
      use: 'Gulf and Arabic wedding sets, rings and 8g gold pounds',
      intro: '21 karat gold contains 87.5% pure gold (hallmark 875) and is the most widely traded karat for Arabic and Gulf bridal jewellery. It strikes a durable balance between high gold value and everyday wearability, and is also the standard for the traditional 8-gram gold pound.',
      tips: [
        `An 8-gram 21K gold pound carries a raw metal value of AED ${n2(raw[21] * 8)} today before minting premium or VAT.`,
        'Always negotiate making charges separately from the daily gram rate before finalizing your purchase.',
        'When reselling 21K jewellery, dealers value the net gold weight without stones and deduct a buyback spread.',
      ],
      faq: [
        ['What is the 21K gold price in the UAE today?', `Today's 21K raw reference is AED ${n2(raw[21])} per gram, and the DGJG suggested retail rate is AED ${n2(karats[21])} per gram excluding making charges and 5% VAT.`],
        ['What is the 8g 21K gold pound value in AED today?', `The raw metal value of an 8g 21K gold pound is AED ${n2(raw[21] * 8)} (AED ${n2(karats[21] * 8)} at the DGJG retail gram rate before premiums).`],
        ['Why is 21K popular in the UAE and GCC?', 'It offers high gold purity (87.5%) with greater scratch resistance than 22K and 24K, ideal for everyday Gulf jewellery.'],
      ],
    },
  },
  18: {
    purity: '75%', mark: '750',
    ar: {
      name: 'عيار 18', badge: 'الألماس والتصاميم الإيطالية',
      use: 'مجوهرات الألماس والأحجار الكريمة والذهب الأبيض والوردي',
      intro: 'الذهب عيار 18 يحتوي على 75% ذهب خالص (ختم 750) و25% معادن تمنحه صلابة ممتازة وألواناً متنوعة (الأصفر، الأبيض، والروز جولد). وهو المعيار العالمي لمجوهرات الألماس والتصاميم الإيطالية والأوروبية الراقية في دبي وأبوظبي.',
      tips: [
        'في قطع الألماس يشكّل سعر الأحجار والتصميم النسبة الأكبر من الفاتورة؛ اطلب شهادة مستقلة (مثل GIA أو IGI) للألماس.',
        'بسبب صلابة عيار 18 يثبّت فصوص الألماس بأمان أعلى من العيارات الأطرى كـ21 و22.',
        'الذهب الأبيض عيار 18 يُطلى بطبقة رقيقة من الروديوم يمكن تجديدها دورياً للحفاظ على لمعانه.',
      ],
      faq: [
        ['كم سعر غرام الذهب عيار 18 في الإمارات اليوم؟', `السعر الخام المرجعي لعيار 18 اليوم هو ${n2(raw[18])} درهم للغرام، وسعر التجزئة المقترح من DGJG هو ${n2(karats[18])} درهم للغرام قبل المصنعية وضريبة 5%.`],
        ['لماذا يُستخدم عيار 18 في مجوهرات الألماس؟', 'لأن نسبة 25% من المعادن المضافة تمنحه صلابة كافية لتثبيت الأحجار الكريمة بإحكام مع إمكانية صياغة تفاصيل دقيقة وألوان أبيض وروز جولد.'],
        ['هل مصنعية عيار 18 أعلى من عيار 21؟', 'نعم في الغالب، لأن تصاميم عيار 18 الإيطالية والمرصعة تتطلب صياغة أدق؛ لذلك يُفضّل مقارنة الفاتورة الإجمالية وليس سعر الغرام وحده.'],
      ],
    },
    en: {
      name: '18K Gold', badge: '750 Fine & Diamond',
      use: 'diamond jewellery, Italian designs, white and rose gold',
      intro: '18 karat gold contains 75% pure gold (hallmark 750) alloyed with 25% hardening metals to create yellow, white and rose gold finishes. It is the international benchmark for diamond settings and contemporary European jewellery across Dubai malls and souks.',
      tips: [
        'For diamond-set 18K pieces, request an independent stone certificate (GIA/IGI) separate from the gold invoice.',
        '18K holds gemstone prongs far more securely than softer 21K or 22K alloys.',
        'Making charges on intricate 18K Italian designs are typically higher per gram than plain 21K/22K chains.',
      ],
      faq: [
        ['What is the 18K gold rate in Dubai today?', `Today's 18K raw reference rate is AED ${n2(raw[18])} per gram, and DGJG suggested retail is AED ${n2(karats[18])} per gram before making charges and 5% VAT.`],
        ['Is 18K real gold?', 'Yes — 18K is 75% pure gold (hallmark 750), recognized worldwide as the standard for fine diamond and luxury jewellery.'],
        ['How is white or rose 18K gold priced?', 'Its raw gold content is identical to yellow 18K (75% gold); price differences come from rhodium plating, brand, stones and design craftsmanship.'],
      ],
    },
  },
};

// ── SVG Price Trend Chart ───────────────────────────────────────────────────────────────────────
function renderChartSvg(series, ar) {
  if (!series || series.length < 2) {
    return `<p class="note">${ar ? 'تتجمع البيانات اليومية لبناء المخطط البياني.' : 'Daily snapshots are accumulating for the price chart.'}</p>`;
  }
  const vals = series.map((d) => d.g24);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = Math.max(maxV - minV, 1);
  const W = 720, H = 210, padL = 56, padR = 16, padT = 18, padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const pts = series.map((d, i) => {
    const x = padL + (i / (series.length - 1)) * plotW;
    const y = padT + (1 - (d.g24 - minV) / span) * plotH;
    return { x, y, d };
  });
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
  const midV = (minV + maxV) / 2;
  const first = series[0], last = series[series.length - 1];
  const diff = last.g24 - first.g24;
  const pct = first.g24 ? (diff / first.g24) * 100 : 0;
  const yTicks = [maxV, midV, minV].map((v, idx) => {
    const y = padT + (idx / 2) * plotH;
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="chart-grid"/>
    <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-lbl">${v.toFixed(1)}</text>`;
  }).join('');
  const labelIdxs = [0, Math.floor((series.length - 1) / 2), series.length - 1];
  const xTicks = [...new Set(labelIdxs)].map((i) => {
    const p = pts[i];
    return `<text x="${p.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" class="chart-lbl">${p.d.day.slice(5)}</text>`;
  }).join('');
  const dots = pts.map((p, i) => {
    const isLast = i === pts.length - 1;
    return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isLast ? 4.5 : 2.5}" class="${isLast ? 'chart-dot-last' : 'chart-dot'}"><title>${p.d.day}: ${n2(p.d.g24)} AED</title></circle>`;
  }).join('');
  return `<div class="chart-stats">
    <div><span>${ar ? 'أدنى سعر' : 'Period low'}</span><strong>${n2(minV)} <small>AED</small></strong></div>
    <div><span>${ar ? 'أعلى سعر' : 'Period high'}</span><strong>${n2(maxV)} <small>AED</small></strong></div>
    <div><span>${ar ? `تغيّر ${series.length} يوماً` : `${series.length}-day move`}</span><strong class="${diff >= 0 ? 'up-txt' : 'dn-txt'}">${diff >= 0 ? '+' : ''}${diff.toFixed(2)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)</strong></div>
  </div>
  <div class="chart-wrap">
    <svg viewBox="0 0 ${W} ${H}" class="trend-svg" role="img" aria-label="${ar ? 'مخطط حركة سعر الذهب عيار 24 في الإمارات' : 'UAE 24K gold price trend chart'}">
      <defs><linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--gold)" stop-opacity="0.28"/><stop offset="100%" stop-color="var(--gold)" stop-opacity="0.02"/></linearGradient></defs>
      ${yTicks}
      <path d="${areaPath}" fill="url(#goldArea)"/>
      <path d="${linePath}" fill="none" stroke="var(--gold)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      ${xTicks}
    </svg>
  </div>`;
}

// ── Shared CSS ──────────────────────────────────────────────────────────────────────────────────
const CSS = `
:root{
  --bg:#f6f8f7;--card:#ffffff;--card2:#f0f5f3;--ink:#0f241d;--muted:#496159;--line:#d5e0dc;
  --emerald:#064e3b;--emerald2:#0d6b52;--mint:#dcf5ec;--gold:#b45309;--gold-soft:#fef3c7;--gold-bd:#f59e0b;
  --up:#15803d;--up-bg:#dcfce7;--dn:#b91c1c;--dn-bg:#fee2e2;--warn:#92400e;--warn-bg:#fef3c7;
  --shadow:0 6px 24px rgba(6,78,59,.06);--rad:14px;
}
:root[data-theme="dark"]{
  --bg:#0b1210;--card:#121d1a;--card2:#182622;--ink:#ecf3f0;--muted:#9eb3ac;--line:#243832;
  --emerald:#10b981;--emerald2:#34d399;--mint:#10352b;--gold:#fbbf24;--gold-soft:#2d2410;--gold-bd:#d97706;
  --up:#4ade80;--up-bg:#113322;--dn:#f87171;--dn-bg:#381616;--warn:#fbbf24;--warn-bg:#2e220c;
  --shadow:0 10px 28px rgba(0,0,0,.35);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Cairo','Inter',system-ui,-apple-system,sans-serif;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:var(--emerald);text-decoration:none}
a:hover{text-decoration:underline}
.wrap{max-width:1120px;margin:0 auto;padding:0 16px 48px}
.site-hdr{position:sticky;top:0;z-index:80;background:color-mix(in srgb,var(--card) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.hdr-in{max-width:1120px;margin:0 auto;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);font-weight:800;font-size:17px;text-decoration:none!important}
.mark{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#064e3b,#b45309);color:#fff;font-size:14px;font-weight:800;letter-spacing:.02em;flex:none}
.brand small{display:block;font-weight:500;font-size:11px;color:var(--muted);line-height:1.2}
.hdr-actions{display:flex;align-items:center;gap:8px}
.pill-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border-radius:9px;border:1px solid var(--line);background:var(--card2);color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none!important}
.pill-btn:hover{border-color:var(--gold-bd);color:var(--gold)}
.nav-bar{background:var(--card2);border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
.nav-bar::-webkit-scrollbar{display:none}
.nav-in{max-width:1120px;margin:0 auto;padding:0 12px;display:flex;gap:4px;white-space:nowrap}
.nav-in a{display:inline-flex;align-items:center;padding:10px 13px;font-size:13.5px;font-weight:700;color:var(--muted);border-bottom:2px solid transparent;text-decoration:none!important}
.nav-in a:hover,.nav-in a[aria-current="page"]{color:var(--emerald);border-bottom-color:var(--gold-bd)}
.crumbs{font-size:12.5px;color:var(--muted);margin:14px 0 6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.crumbs a{color:var(--muted)}
.hero-head{margin:14px 0 14px}
h1{font-size:clamp(22px,4.8vw,34px);line-height:1.28;margin:0 0 6px;font-weight:800}
.lede{color:var(--muted);font-size:14px;margin:0}
.lede b{color:var(--ink)}
.snap-note{background:var(--card2);color:var(--muted);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:13px;font-weight:600;margin:12px 0}
.snap-note.warn{background:var(--warn-bg);color:var(--warn);border-color:var(--gold-bd);font-size:13.5px;font-weight:700}
.hero-card{background:linear-gradient(135deg,var(--card) 0%,var(--card2) 100%);border:1px solid var(--line);border-top:3px solid var(--gold-bd);border-radius:var(--rad);padding:20px;box-shadow:var(--shadow);display:grid;gap:16px}
@media(min-width:780px){.hero-card{grid-template-columns:1.25fr 1fr;align-items:center;padding:24px}}
.hero-kicker{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:var(--emerald);background:var(--mint);padding:3px 10px;border-radius:20px;margin-bottom:8px}
.live-dot{width:7px;height:7px;border-radius:50%;background:var(--up);display:inline-block}
.big-price{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.big-num{font-size:clamp(34px,8vw,56px);font-weight:800;color:var(--emerald);line-height:1.05;font-variant-numeric:tabular-nums;direction:ltr}
.big-unit{font-size:15px;font-weight:700;color:var(--muted)}
.sub-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.sub-pill{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:6px 11px;font-size:12.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.sub-pill b{color:var(--ink)}
.hero-side{display:grid;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}
.chg-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:8px;font-size:13.5px;font-weight:800;width:fit-content}
.chg-pill.up{background:var(--up-bg);color:var(--up)}
.chg-pill.dn{background:var(--dn-bg);color:var(--dn)}
.chg-pill.fl{background:var(--card2);color:var(--muted)}
.side-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13.5px;border-top:1px dashed var(--line);padding-top:8px}
.side-row span{color:var(--muted)}
.side-row b{font-variant-numeric:tabular-nums;direction:ltr}
.action-bar{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 18px}
.btn-share{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none!important}
.btn-share:hover{border-color:var(--emerald);color:var(--emerald)}
.btn-share.wa{border-color:rgba(21,128,61,.35);color:var(--up)}
.btn-share.tg{border-color:rgba(14,116,144,.35);color:#0284c7}
.k-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0 22px}
@media(min-width:740px){.k-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.k-card{display:flex;flex-direction:column;gap:5px;background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:15px 14px;color:var(--ink);text-decoration:none!important;box-shadow:var(--shadow);transition:transform .16s,border-color .16s}
.k-card:hover{transform:translateY(-2px);border-color:var(--gold-bd)}
.k-card.feat{border-top:3px solid var(--gold-bd)}
.k-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.k-badge{font-size:12px;font-weight:800;padding:2px 9px;border-radius:20px;background:var(--gold-soft);color:var(--gold)}
.k-pur{font-size:11.5px;color:var(--muted);font-weight:700}
.k-val{font-size:24px;font-weight:800;color:var(--emerald);line-height:1.2;font-variant-numeric:tabular-nums;direction:ltr;text-align:start}
.k-val small{font-size:12px;color:var(--muted);font-weight:600}
.k-dgjg{font-size:12px;color:var(--muted);display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:6px;margin-top:2px}
.k-dgjg b{color:var(--ink);direction:ltr;font-variant-numeric:tabular-nums}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:18px;margin:0 0 18px;box-shadow:var(--shadow)}
.sec-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.sec-h h2{margin:0;font-size:18px;font-weight:800;color:var(--ink)}
.sec-tag{font-size:12px;font-weight:700;padding:3px 9px;border-radius:7px;background:var(--mint);color:var(--emerald)}
.tbl-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:11px}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{padding:10px 11px;text-align:start;border-top:1px solid var(--line);font-variant-numeric:tabular-nums;white-space:nowrap}
thead th{background:var(--card2);color:var(--muted);font-size:12px;font-weight:800;border-top:0}
tbody tr:hover td{background:var(--card2)}
tbody tr.hi td{background:color-mix(in srgb,var(--mint) 42%,var(--card))}
td.num{direction:ltr;text-align:end;font-weight:700}
td.muted{color:var(--muted)}
.note{color:var(--muted);font-size:12.5px;margin:10px 0 0}
.grid-2{display:grid;gap:18px}
@media(min-width:860px){.grid-2{grid-template-columns:1fr 1fr;align-items:start}}
.calc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:14px}
.fld label{display:block;font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:5px}
.fld input,.fld select{width:100%;padding:10px 11px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:14px;font-weight:700}
.fld input:focus,.fld select:focus{outline:2px solid var(--gold-bd);border-color:transparent}
.preset-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.preset{padding:3px 9px;border-radius:7px;border:1px solid var(--line);background:var(--card2);color:var(--muted);font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.preset:hover{border-color:var(--gold-bd);color:var(--ink)}
.calc-out{background:var(--card2);border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;gap:8px}
.calc-line{display:flex;justify-content:space-between;align-items:baseline;font-size:13.5px}
.calc-line span{color:var(--muted)}
.calc-line b{direction:ltr;font-variant-numeric:tabular-nums}
.calc-total{border-top:2px solid var(--line);padding-top:10px;margin-top:4px;font-size:16px}
.calc-total b{font-size:21px;color:var(--emerald)}
.chart-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}
.chart-stats>div{background:var(--card2);border:1px solid var(--line);border-radius:10px;padding:9px 11px}
.chart-stats span{display:block;font-size:11.5px;color:var(--muted)}
.chart-stats strong{font-size:15px;direction:ltr;display:inline-block;font-variant-numeric:tabular-nums}
.up-txt{color:var(--up)}.dn-txt{color:var(--dn)}
.chart-wrap{width:100%;overflow:hidden}
.trend-svg{width:100%;height:auto;display:block}
.chart-grid{stroke:var(--line);stroke-dasharray:3 3;stroke-width:1}
.chart-lbl{fill:var(--muted);font-size:11px;font-family:inherit}
.chart-dot{fill:var(--card);stroke:var(--gold);stroke-width:2}
.chart-dot-last{fill:var(--emerald);stroke:var(--card);stroke-width:2}
.steps{margin:0;padding:0;list-style:none;display:grid;gap:10px}
.steps li{background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:12px 14px;font-size:13.5px}
.steps b{display:block;color:var(--emerald);margin-bottom:3px;font-size:14px}
.faq-list{display:grid;gap:8px}
.faq-list details{background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:11px 14px}
.faq-list summary{font-weight:800;font-size:14px;cursor:pointer;color:var(--ink)}
.faq-list p{margin:8px 0 0;font-size:13.5px;color:var(--muted)}
.link-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.link-pills a{padding:7px 12px;border-radius:9px;background:var(--card2);border:1px solid var(--line);font-size:13px;font-weight:700;color:var(--ink);text-decoration:none!important}
.link-pills a:hover{border-color:var(--gold-bd);color:var(--gold)}
.foot{border-top:1px solid var(--line);margin-top:26px;padding-top:16px;color:var(--muted);font-size:12.5px}
.foot p{margin:0 0 6px}
.foot-links{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:10px}
`;

// ── Client JS (Theme + Copy + UAE Calculator + Zakat Calculator + Stale/Auto-reload) ────────────
function pageScripts(builtAtIso, ar, closed) {
  const staleMsg = ar
    ? 'هذه الصفحة لم تُحدَّث منذ أكثر من 3 ساعات. الأرقام المعروضة قديمة، وراجع وقت البناء أدناه.'
    : 'This page has not updated for more than 3 hours. The figures below are old; check the build time.';
  const copiedMsg = ar ? '✓ تم نسخ ملخص الأسعار' : '✓ Price summary copied';
  const snapshotData = {
    raw,
    dgjg: karats,
    aed: AED,
    tola: TOLA,
    troy: TROY,
    ounceUsd: +xau.usd.toFixed(2),
    day: today,
  };
  return `<script>
(function(){
  // Theme toggle
  var root=document.documentElement;
  var saved=localStorage.getItem('uaegold_theme');
  if(saved==='dark'||saved==='light')root.setAttribute('data-theme',saved);
  var tbtn=document.getElementById('theme-btn');
  function syncTheme(){if(!tbtn)return;var d=root.getAttribute('data-theme')==='dark';tbtn.textContent=d?'☀️':'🌙';}
  syncTheme();
  if(tbtn)tbtn.addEventListener('click',function(){
    var next=root.getAttribute('data-theme')==='dark'?'light':'dark';
    root.setAttribute('data-theme',next);localStorage.setItem('uaegold_theme',next);syncTheme();
  });

  // Copy summary
  var D=${JSON.stringify(snapshotData)};
  var cbtn=document.getElementById('copy-summary');
  if(cbtn)cbtn.addEventListener('click',function(){
    var txt=${ar ? '`أسعار الذهب في الإمارات اليوم (${D.day}):\\nعيار 24: ${D.raw[24].toFixed(2)} د.إ (تجزئة DGJG: ${D.dgjg[24].toFixed(2)})\\nعيار 22: ${D.raw[22].toFixed(2)} د.إ (تجزئة DGJG: ${D.dgjg[22].toFixed(2)})\\nعيار 21: ${D.raw[21].toFixed(2)} د.إ (تجزئة DGJG: ${D.dgjg[21].toFixed(2)})\\nعيار 18: ${D.raw[18].toFixed(2)} د.إ (تجزئة DGJG: ${D.dgjg[18].toFixed(2)})\\nالأونصة: $${D.ounceUsd.toFixed(2)}\\nhttps://${HOST}/`' : '`UAE Gold Prices Today (${D.day}):\\n24K: AED ${D.raw[24].toFixed(2)} (DGJG: ${D.dgjg[24].toFixed(2)})\\n22K: AED ${D.raw[22].toFixed(2)} (DGJG: ${D.dgjg[22].toFixed(2)})\\n21K: AED ${D.raw[21].toFixed(2)} (DGJG: ${D.dgjg[21].toFixed(2)})\\n18K: AED ${D.raw[18].toFixed(2)} (DGJG: ${D.dgjg[18].toFixed(2)})\\nOunce: $${D.ounceUsd.toFixed(2)}\\nhttps://${HOST}/en/`'};
    if(navigator.clipboard){navigator.clipboard.writeText(txt).then(function(){var old=cbtn.textContent;cbtn.textContent=${JSON.stringify(copiedMsg)};setTimeout(function(){cbtn.textContent=old;},2200);});}
  });

  // UAE Gold Price Calculator
  function fmt(v){return Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});}
  var ck=document.getElementById('c-karat'),cb=document.getElementById('c-basis'),cw=document.getElementById('c-weight'),cu=document.getElementById('c-unit'),cm=document.getElementById('c-making'),cv=document.getElementById('c-vat');
  function calcGold(){
    if(!ck||!cw)return;
    var k=Number(ck.value)||21;
    var base=(cb&&cb.value==='dgjg'?D.dgjg[k]:D.raw[k])||0;
    var w=Math.max(0,parseFloat(cw.value)||0);
    var u=cu?cu.value:'g';
    var grams=u==='tola'?w*D.tola:u==='oz'?w*D.troy:w;
    var mc=Math.max(0,parseFloat(cm?cm.value:0)||0);
    var vatRate=cv?parseFloat(cv.value)||0:5;
    var metal=base*grams;
    var making=mc*grams;
    var sub=metal+making;
    var vat=sub*(vatRate/100);
    var tot=sub+vat;
    var set=function(id,val){var el=document.getElementById(id);if(el)el.textContent=val;};
    set('o-grams',grams.toFixed(2)+' g');
    set('o-metal',fmt(metal)+' AED');
    set('o-making',fmt(making)+' AED');
    set('o-vat',fmt(vat)+' AED ('+vatRate+'%)');
    set('o-total',fmt(tot)+' AED');
    set('o-usd','$'+fmt(tot/D.aed)+' USD');
    set('o-per-g',grams>0?fmt(tot/grams)+' AED/g':'—');
  }
  [ck,cb,cw,cu,cm,cv].forEach(function(el){if(el)el.addEventListener('input',calcGold);if(el)el.addEventListener('change',calcGold);});
  document.querySelectorAll('[data-mc-preset]').forEach(function(b){
    b.addEventListener('click',function(){if(cm){cm.value=b.getAttribute('data-mc-preset');calcGold();}});
  });
  calcGold();

  // Zakat Calculator
  var zk=document.getElementById('z-karat'),zw=document.getElementById('z-weight');
  function calcZakat(){
    if(!zk||!zw)return;
    var k=Number(zk.value)||21;
    var w=Math.max(0,parseFloat(zw.value)||0);
    var fine=w*(k/24);
    var nisabAed=85*D.raw[24];
    var valAed=fine*D.raw[24];
    var due=fine>=85?valAed*0.025:0;
    var set=function(id,val){var el=document.getElementById(id);if(el)el.textContent=val;};
    set('z-nisab',fmt(nisabAed)+' AED');
    set('z-fine',fine.toFixed(2)+' g (24K)');
    set('z-val',fmt(valAed)+' AED');
    set('z-due',fine>=85?(fmt(due)+' AED ('+(fine*0.025).toFixed(2)+' g 24K)'):${JSON.stringify(ar ? 'أقل من النصاب (85 غرام عيار 24) — لا زكاة واجبة' : 'Below Nisab (85 g 24K) — no Zakat due')});
  }
  [zk,zw].forEach(function(el){if(el){el.addEventListener('input',calcZakat);el.addEventListener('change',calcZakat);}});
  calcZakat();

  // Snapshot age. The note below is static in the HTML, so a reader with scripts off still
  // sees the snapshot time; the stale warning is re-evaluated while the tab stays open.
  var el=document.getElementById('stale');
  var baseNote=el?el.textContent:'';
  var b=Date.parse(${JSON.stringify(builtAtIso)});
  var staleMsg=${JSON.stringify(staleMsg)};
  function refreshStale(){
    if(!el||!isFinite(b))return;
    var h=(Date.now()-b)/3600000;
    if(${JSON.stringify(closed)}){el.textContent=baseNote;el.className='snap-note';return;}
    if(h>3){el.textContent=staleMsg+' ('+Math.floor(h)+'h)';el.className='snap-note warn';}
    else{el.textContent=baseNote;el.className='snap-note';}
  }
  refreshStale();
  document.addEventListener('visibilitychange',refreshStale);
  var m=document.querySelector('meta[name="uaegold-build"]');
  var stamp=m?m.content:null;
  function check(){
    refreshStale();
    if(!stamp)return;
    fetch(location.pathname+location.search,{cache:'no-store'}).then(function(r){return r.text();}).then(function(t){
      var n=/uaegold-build" content="([^"]+)"/.exec(t);
      if(n&&n[1]&&n[1]!==stamp){location.reload();}
    }).catch(function(){});
  }
  setInterval(check,60000);
})();
</script>`;
}

// ── Shared Components ───────────────────────────────────────────────────────────────────────────
function navItems(ar) {
  const p = ar ? '' : '/en';
  return [
    [p + '/', ar ? 'الرئيسية' : 'Home'],
    [p + '/24k/', ar ? 'عيار 24' : '24K'],
    [p + '/22k/', ar ? 'عيار 22' : '22K'],
    [p + '/21k/', ar ? 'عيار 21' : '21K'],
    [p + '/18k/', ar ? 'عيار 18' : '18K'],
    [p + '/bars/', ar ? 'السبائك والتولة' : 'Bars & Tola'],
    [p + '/calculator/', ar ? 'الحاسبة والزكاة' : 'Calculator & Zakat'],
  ];
}

function calculatorSection(ar, defaultKarat = 21, defaultVat = defaultKarat === 24 ? 0 : 5) {
  const t = (a, e) => (ar ? a : e);
  const defaultMc = defaultKarat === 24 ? 0 : 10;
  return `<section class="card" id="calculator">
    <div class="sec-h"><h2>${t('حاسبة تقدير فاتورة مشغولات ذهبية (بالمصنعية والضريبة)', 'Jewellery invoice estimator (making charge & VAT)')}</h2><span class="sec-tag">${t('تفاعلية فورية', 'Instant')}</span></div>
    <div class="calc-grid">
      <div class="fld">
        <label for="c-karat">${t('العيار', 'Karat')}</label>
        <select id="c-karat">${KARATS.map((k) => `<option value="${k}"${k === defaultKarat ? ' selected' : ''}>${ar ? `عيار ${k}` : `${k}K`}</option>`).join('')}</select>
      </div>
      <div class="fld">
        <label for="c-basis">${t('سعر الأساس', 'Price basis')}</label>
        <select id="c-basis">
          <option value="dgjg">${t('تجزئة دبي المقترح (DGJG)', 'Dubai Suggested Retail (DGJG)')}</option>
          <option value="raw"${defaultKarat === 24 ? ' selected' : ''}>${t('السعر الخام العالمي المرجعي', 'Global Raw Spot Reference')}</option>
        </select>
      </div>
      <div class="fld">
        <label for="c-weight">${t('الوزن', 'Weight')}</label>
        <input id="c-weight" type="number" min="0" step="0.1" value="10">
      </div>
      <div class="fld">
        <label for="c-unit">${t('الوحدة', 'Unit')}</label>
        <select id="c-unit">
          <option value="g">${t('غرام (g)', 'Gram (g)')}</option>
          <option value="tola">${t('تولة (11.664 غ)', 'Tola (11.664 g)')}</option>
          <option value="oz">${t('أونصة (31.1035 غ)', 'Troy Ounce (31.1035 g)')}</option>
        </select>
      </div>
      <div class="fld">
        <label for="c-making">${t('المصنعية (درهم / غرام)', 'Making charge (AED / g)')}</label>
        <input id="c-making" type="number" min="0" step="1" value="${defaultMc}">
        <div class="preset-row">
          <button type="button" class="preset" data-mc-preset="0">0</button>
          <button type="button" class="preset" data-mc-preset="5">+5</button>
          <button type="button" class="preset" data-mc-preset="10">+10</button>
          <button type="button" class="preset" data-mc-preset="15">+15</button>
          <button type="button" class="preset" data-mc-preset="25">+25</button>
        </div>
      </div>
      <div class="fld">
        <label for="c-vat">${t('ضريبة القيمة المضافة', 'UAE VAT')}</label>
        <select id="c-vat">
          <option value="5"${defaultVat === 5 ? ' selected' : ''}>${t('5% (مشغولات ذهبية)', '5% (Gold jewellery)')}</option>
          <option value="0"${defaultVat === 0 ? ' selected' : ''}>${t('0% (سبائك استثمارية 99%+)', '0% (99%+ Investment bullion)')}</option>
        </select>
      </div>
    </div>
    <div class="calc-out">
      <div class="calc-line"><span>${t('الوزن الإجمالي بالغرام', 'Total weight in grams')}</span><b id="o-grams">10.00 g</b></div>
      <div class="calc-line"><span>${t('قيمة الذهب قبل المصنعية', 'Gold value before making')}</span><b id="o-metal">—</b></div>
      <div class="calc-line"><span>${t('إجمالي المصنعية', 'Total making charge')}</span><b id="o-making">—</b></div>
      <div class="calc-line"><span>${t('ضريبة القيمة المضافة', 'VAT amount')}</span><b id="o-vat">—</b></div>
      <div class="calc-line calc-total"><span>${t('الإجمالي التقديري بالدرهم', 'Estimated Total (AED)')}</span><b id="o-total">—</b></div>
      <div class="calc-line"><span>${t('ما يعادله بالدولار · متوسط سعر الغرام الشامل', 'USD equivalent · Effective AED/g')}</span><b><span id="o-usd">—</span> · <span id="o-per-g">—</span></b></div>
    </div>
    <p class="note" data-nosnippet>${t('المصنعية رقم افتراضي قابل للتعديل حسب فاتورة المحل. الفاتورة الرسمية الصادرة من التاجر هي المرجع المعتمد.', 'Making charge is user-adjustable to match your shop quote. Always rely on the jeweller’s official invoice.')}</p>
  </section>`;
}

function zakatSection(ar) {
  const t = (a, e) => (ar ? a : e);
  return `<section class="card" id="zakat">
    <div class="sec-h"><h2>${t('حاسبة زكاة الذهب في الإمارات بالدرهم', 'UAE Gold Zakat Calculator (AED)')}</h2><span class="sec-tag">${t('نصاب 85 غرام عيار 24', '85g 24K Nisab')}</span></div>
    <div class="calc-grid">
      <div class="fld">
        <label for="z-karat">${t('عيار الذهب المملوك', 'Gold Karat')}</label>
        <select id="z-karat">${MAIN_KARATS.map((k) => `<option value="${k}"${k === 21 ? ' selected' : ''}>${ar ? `عيار ${k}` : `${k}K`}</option>`).join('')}</select>
      </div>
      <div class="fld">
        <label for="z-weight">${t('الوزن الصافي (غرام)', 'Net gold weight (grams)')}</label>
        <input id="z-weight" type="number" min="0" step="1" value="100">
      </div>
    </div>
    <div class="calc-out">
      <div class="calc-line"><span>${t('قيمة النصاب اليوم (85 غرام عيار 24)', 'Nisab value today (85g 24K)')}</span><b id="z-nisab">${n2(85 * raw[24])} AED</b></div>
      <div class="calc-line"><span>${t('المكافئ من الذهب الخالص (عيار 24)', 'Pure 24K equivalent weight')}</span><b id="z-fine">—</b></div>
      <div class="calc-line"><span>${t('القيمة السوقية المرجعية للذهب', 'Indicative gold value')}</span><b id="z-val">—</b></div>
      <div class="calc-line calc-total"><span>${t('الزكاة الواجبة (2.5%)', 'Zakat due (2.5%)')}</span><b id="z-due">—</b></div>
    </div>
    <p class="note" data-nosnippet>${t('تجب الزكاة بنسبة 2.5% إذا بلغ صافي الذهب الخالص 85 غراماً وحال عليه الحول الهجري.', 'Zakat of 2.5% applies when net fine gold reaches 85g (24K equivalent) and is held for one lunar year.')}</p>
  </section>`;
}

function bullionTableSection(ar) {
  const t = (a, e) => (ar ? a : e);
  const weights = [
    [1, t('1 غرام', '1 gram')],
    [2.5, t('2.5 غرام', '2.5 grams')],
    [5, t('5 غرام', '5 grams')],
    [10, t('10 غرام', '10 grams')],
    [TOLA, t('1 تولة (11.664 غ)', '1 Tola (11.664 g)')],
    [20, t('20 غرام', '20 grams')],
    [TROY, t('1 أونصة (31.1035 غ)', '1 Troy oz (31.1035 g)')],
    [50, t('50 غرام', '50 grams')],
    [100, t('100 غرام', '100 grams')],
    [TOLA * 10, t('سبيكة 10 تولة (116.64 غ)', '10 Tola Bar (116.64 g)')],
    [250, t('250 غرام', '250 grams')],
    [500, t('500 غرام', '500 grams')],
    [1000, t('1 كيلو (1000 غرام)', '1 Kilogram (1,000 g)')],
  ];
  return `<section class="card">
    <div class="sec-h"><h2>${t('أسعار سبائك الذهب والتولة في الإمارات اليوم (عيار 24)', 'UAE Gold Bar & Tola Prices Today (24K)')}</h2><span class="sec-tag">${t('نقاء 999.9', '999.9 Fine')}</span></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>${t('الوزن', 'Weight')}</th><th>${t('خام مرجعي (درهم)', 'Raw Value (AED)')}</th><th>${t('مرجع تجزئة DGJG (درهم)', 'DGJG Retail Ref (AED)')}</th><th>${t('بالدولار (USD)', 'USD Value')}</th></tr></thead>
      <tbody>${weights.map(([w, lbl]) => `<tr${w === TOLA * 10 || w === TROY ? ' class="hi"' : ''}><td><strong>${lbl}</strong></td><td class="num">${n2(raw[24] * w)}</td><td class="num">${n2(karats[24] * w)}</td><td class="num muted">$${n2(rawUsd[24] * w)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note" data-nosnippet>${t('قيمة المعدن الخالص عيار 24 قبل علاوة السك والتغليف. السبائك الاستثمارية 99%+ القابلة للتداول معفاة (0% ضريبة) وفق شروط الهيئة الاتحادية للضرائب.', 'Pure 24K metal value before refinery minting premium. Qualifying 99%+ investment bars are 0% VAT under UAE FTA rules.')}</p>
  </section>`;
}

function faqSection(ar, items) {
  return `<section class="card">
    <div class="sec-h"><h2>${ar ? 'الأسئلة الشائعة حول أسعار الذهب في الإمارات' : 'Frequently Asked Questions — UAE Gold Prices'}</h2></div>
    <div class="faq-list">${items.map(([q, a], i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </section>`;
}

// ── Page Layout Shell ───────────────────────────────────────────────────────────────────────────
function layout({ lang, slugPath, arPath, enPath, title, desc, h1, lede, crumbs, body, faq, isHome = false }) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const selfUrl = ORIGIN + slugPath;
  const altAr = ORIGIN + arPath;
  const altEn = ORIGIN + enPath;
  const nav = navItems(ar);
  const schema = [
    ...(isHome ? [{
      '@context': 'https://schema.org', '@type': 'WebSite',
      name: ar ? 'ذهب الإمارات' : 'UAE Gold',
      alternateName: ['ذهب الإمارات', 'UAE Gold', 'UAE Gold Prices'],
      url: ORIGIN + '/', inLanguage: ar ? 'ar-AE' : 'en-AE',
    }] : []),
    {
      '@context': 'https://schema.org', '@type': 'WebPage',
      name: title, description: desc, url: selfUrl, inLanguage: ar ? 'ar-AE' : 'en-AE',
      dateModified: builtAt,
      isPartOf: { '@type': 'WebSite', name: ar ? 'ذهب الإمارات' : 'UAE Gold', url: ORIGIN + '/' },
    },
    ...(crumbs && crumbs.length > 1 ? [{
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + u })),
    }] : []),
    ...(faq && faq.length ? [{
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    }] : []),
  ];

  const shareText = encodeURIComponent(`${title} — ${n2(raw[21])} AED (21K) | ${n2(raw[24])} AED (24K)`);
  const shareUrl = encodeURIComponent(selfUrl);

  return `<!doctype html>
<html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${selfUrl}">
<link rel="alternate" hreflang="ar-AE" href="${altAr}">
<link rel="alternate" hreflang="en-AE" href="${altEn}">
<link rel="alternate" hreflang="x-default" href="${altAr}">
${PUBLIC ? '' : '<meta name="robots" content="noindex,nofollow">'}
<meta name="uaegold-build" content="${buildStamp}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${ar ? 'ذهب الإمارات' : 'UAE Gold'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${selfUrl}">
<meta property="og:locale" content="${ar ? 'ar_AE' : 'en_AE'}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@500;700;800&family=Inter:wght@500;700;800&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
${ADSENSE}
${ANALYTICS}
<style>${CSS}</style>
</head>
<body>
<header class="site-hdr">
  <div class="hdr-in">
    <a class="brand" href="${ar ? '/' : '/en/'}"><span class="mark">Au</span><span>${t('ذهب الإمارات', 'UAE Gold')}<small>${t('أسعار الذهب بالدرهم · دبي وأبوظبي', 'Live UAE & Dubai Gold Rates (AED)')}</small></span></a>
    <div class="hdr-actions">
      <button type="button" class="pill-btn" id="theme-btn" aria-label="${t('تبديل المظهر', 'Toggle theme')}">🌙</button>
      <a class="pill-btn" href="${ar ? enPath : arPath}">${ar ? 'English' : 'العربية'}</a>
    </div>
  </div>
  <nav class="nav-bar" aria-label="${t('التنقل الرئيسي', 'Main navigation')}">
    <div class="nav-in">${nav.map(([u, lbl]) => `<a href="${u}"${u === slugPath ? ' aria-current="page"' : ''}>${lbl}</a>`).join('')}</div>
  </nav>
</header>

<main class="wrap">
  ${crumbs && crumbs.length > 1 ? `<nav class="crumbs" aria-label="${t('مسار الصفحة', 'Breadcrumb')}">${crumbs.map(([n, u], i) => i === crumbs.length - 1 ? `<span>${esc(n)}</span>` : `<a href="${u}">${esc(n)}</a><span>›</span>`).join('')}</nav>` : ''}
  <div class="hero-head">
    <h1>${h1}</h1>
    <p class="lede">${lede}</p>
  </div>
  <div class="snap-note" id="stale" role="status">${closed
    ? t(`السوق العالمي مغلق في عطلة الأسبوع: السعر المرجعي أعلاه هو آخر إغلاق، وقت السعر لدى المصدر ${dubaiTime(quoteIso, 'ar')}، ولا يتغير حتى إعادة الفتح. أسعار التجزئة DGJG منشورة كما وردت من المصدر ولا تدّعي أنها آخر تداول.`, `The global gold market is closed for the weekend: the reference price above is the last close, source quote time ${dubaiTime(quoteIso, 'en')}, and it does not change until the market reopens. DGJG retail rates are published as the source states them and are not claimed to be the last trade.`)
    : t(`لقطة سعرية ثابتة: بُنيت هذه الصفحة في ${dubaiTime(builtAt, 'ar')}، والأرقام أعلاه هي ما نُشر عند ذلك الوقت ولا تتغير من تلقاء نفسها.`, `Fixed price snapshot: this page was built at ${dubaiTime(builtAt, 'en')}, and the figures above are what we published at that time; they do not change on their own.`)}</div>

  ${body}

  <div class="action-bar">
    <button type="button" class="btn-share" id="copy-summary">📋 ${t('نسخ ملخص الأسعار اليوم', 'Copy today’s summary')}</button>
    <a class="btn-share wa" href="https://wa.me/?text=${shareText}%20${shareUrl}" target="_blank" rel="noopener">💬 ${t('مشاركة واتساب', 'Share WhatsApp')}</a>
    <a class="btn-share tg" href="https://t.me/share/url?url=${shareUrl}&text=${shareText}" target="_blank" rel="noopener">✈️ ${t('مشاركة تيليجرام', 'Share Telegram')}</a>
  </div>

  <footer class="foot">
    <div class="foot-links">
      ${nav.map(([u, lbl]) => `<a href="${u}">${lbl}</a>`).join('')}
      ${POLICY_LINKS.map(([u, a, e]) => `<a href="${ar ? u : '/en' + u}">${ar ? a : e}</a>`).join('\n      ')}
      <a href="https://saudigoldprices.maelumatii.com/">${t('ذهب السعودية (SAR)', 'Saudi Gold (SAR)')}</a>
      <a href="https://www.maelumatii.com/">${t('معلوماتي للذهب والعملات', 'Maelumatii Gold & FX')}</a>
    </div>
    <p>${t('الأسعار مرجعية للاطلاع وليست نصيحة استثمارية؛ سعر المحل والفاتورة الرسمية هما المعتمدان عند الشراء أو البيع.', 'Prices are an indicative market reference, not investment advice; your jeweller’s invoice is the official price.')}</p>
    <p>${t('تُبنى هذه الصفحة آلياً من Swissquote (XAU/USD) ومجموعة دبي للذهب والمجوهرات (dubaicityofgold.com)، وتُحدَّث تلقائياً في المتصفح عند صدور بناء أحدث. وقت اقتباس السعر ووقت البناء مطبوعان على الصفحة نفسها، فمن يقرأ الرقم يعرف عمره.', 'Automatically rebuilt from Swissquote (XAU/USD) and Dubai Gold & Jewellery Group (dubaicityofgold.com), reloading seamlessly when a fresher build publishes. The quote time and the build time are printed on the page itself, so a reader can see how old the number is.')}</p>
    <p data-nosnippet>${t('وقت السعر لدى المصدر:', 'Source quote time:')} <span dir="ltr">${esc(xau.quoteAt || xau.sourceAt)}</span> · ${t('وقت بناء الصفحة:', 'Page built:')} <span dir="ltr">${esc(builtAt)}</span> · DGJG: ${dubaiTime(dg.readAt, lang)}</p>
  </footer>
</main>
${pageScripts(builtAt, ar, closed)}
</body>
</html>`;
}

// ── Build All Pages ─────────────────────────────────────────────────────────────────────────────
function buildHome(lang) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const pfx = ar ? '' : '/en';
  const chgClass = closed ? 'fl' : chg === null ? 'fl' : chg >= 0 ? 'up' : 'dn';
  const chgText = closed
    ? t('بدون تغيير عن آخر إغلاق', 'No change since the last close')
    : chg === null
    ? t('بداية السجل اليومي', 'Initial daily snapshot')
    : `${chg >= 0 ? '▲' : '▼'} ${Math.abs(chg).toFixed(2)}% ${t('عن ' + prev.day, 'vs ' + prev.day)}`;

  const taxNote = `<p class="note" data-nosnippet><strong>${t('الضريبة:', 'Tax:')}</strong> ${t(
    'الأسعار هنا قيمة المعدن الخام بلا ضريبة. السبائك الاستثمارية بنقاء 99% فأكثر وبصيغة قابلة للتداول في أسواق السبائك العالمية معفاة بنسبة صفر. والمشغولات والعيارات الأقل من 99% عليها ضريبة قيمة مضافة عند الشراء من محل مسجل، 5% في الإمارات على كامل سعر البيع. والذهب المستعمل تُحسب ضريبته على هامش ربح المحل لا على كامل قيمته.',
    'Prices here are the raw metal value with no tax. Investment bullion of 99% purity or more, in a bullion-tradeable form, is zero-rated. Jewellery and the lower karats carry VAT when bought from a registered shop, 5% in the UAE, on the shop’s full selling price. Used gold is taxed on the shop’s margin, not the full value.'
  )}</p>`;

  const karatCards = MAIN_KARATS.map((k) => {
    const info = KINFO[k];
    return `<a class="k-card${k === 21 ? ' feat' : ''}" href="${pfx}/${k}k/">
      <div class="k-top"><span class="k-badge">${ar ? `عيار ${k}` : `${k}K`}</span><span class="k-pur">${info.purity}</span></div>
      <div class="k-val">${n2(raw[k])} <small>${t('د.إ/غ', 'AED/g')}</small></div>
      <div class="k-dgjg"><span>${t('تجزئة DGJG', 'DGJG Retail')}</span><b>${n2(karats[k])} AED</b></div>
    </a>`;
  }).join('');

  const fullRows = KARATS.map((k) => {
    const gap = ((karats[k] - raw[k]) / raw[k]) * 100;
    const link = k !== 14 ? `<a href="${pfx}/${k}k/"><strong>${ar ? `عيار ${k}` : `${k}K`}</strong></a>` : `<strong>${ar ? 'عيار 14' : '14K'}</strong>`;
    return `<tr${k === 21 ? ' class="hi"' : ''}>
      <td>${link}</td>
      <td class="num">${n2(raw[k])}</td>
      <td class="num">${n2(karats[k])}</td>
      <td class="num muted">${gap.toFixed(1)}%</td>
      <td class="num muted">$${n2(rawUsd[k])}</td>
      <td class="num">${n2(raw[k] * 10)}</td>
      <td class="num">${n2(raw[k] * TOLA)}</td>
    </tr>`;
  }).join('');

  const histRows = history.map((r) => `<tr><td>${r.day}</td><td class="num">${n2(r.g24)}</td><td class="num">${n2(r.g24 * 22 / 24)}</td><td class="num">${n2(r.g24 * 21 / 24)}</td></tr>`).join('');

  const faqs = ar ? [
    ['ما الفرق بين السعر الخام وسعر التجزئة المقترح (DGJG) في الإمارات؟', `السعر الخام (${n2(raw[24])} د.إ لعيار 24) محسوب مباشرة من أونصة الذهب العالمية × 3.6725 ÷ 31.1035، بينما سعر التجزئة المقترح (${n2(karats[24])} د.إ) هو السعر الاسترشادي المعلن من مجموعة دبي للذهب والمجوهرات للمحلات قبل المصنعية وضريبة 5%.`],
    ['هل أسعار الذهب في دبي تختلف عن أبوظبي والشارقة؟', 'السعر المرجعي للغرام موحّد تقريباً في جميع إمارات الدولة لأن الدرهم مربوط بالدولار عند 3.6725؛ والاختلاف الفعلي بين المحلات يكون في أجرة المصنعية والعروض.'],
    ['هل توجد ضريبة قيمة مضافة على الذهب في الإمارات؟', 'تُفرض ضريبة 5% على المشغولات الذهبية (المعدن + المصنعية)، بينما تخضع السبائك والعملات الاستثمارية بنقاء 99% فأكثر القابلة للتداول في الأسواق العالمية لنسبة 0% وفق شروط الهيئة الاتحادية للضرائب.'],
    ['كم سعر الجنيه الذهب عيار 21 وسبيكة 10 تولة اليوم في الإمارات؟', `قيمة الذهب الخام في الجنيه الذهب (8 غرام عيار 21) اليوم ${n2(raw[21] * 8)} درهم، وقيمة سبيكة 10 تولة (116.64 غرام عيار 24) هي ${n2(raw[24] * TOLA * 10)} درهم قبل العلاوة.`],
    ['هل يستطيع السائح استرداد ضريبة القيمة المضافة عند شراء الذهب من دبي؟', 'نعم؛ يمكن للسياح المؤهلين استرداد جزء من ضريبة 5% عبر نظام Planet Tax Free في المطارات والمنافذ عند الشراء من متاجر مشاركة وتقديم جواز السفر وقت الشراء.'],
    ['كيف أعرف أن الفاتورة عادلة في سوق الذهب بديرة؟', 'اسأل التاجر عن سعر الغرام اليومي أولاً وقارنه بسعر DGJG هنا، ثم اسأل عن المصنعية لكل غرام بشكل مستقل، وتأكد من مطابقة الختم (999.9 / 916 / 875 / 750) مع الفاتورة.'],
  ] : [
    ['What is the difference between Raw Spot and DGJG Suggested Retail in the UAE?', `Raw reference (AED ${n2(raw[24])}/g for 24K) is calculated directly from global XAU/USD × 3.6725 ÷ 31.1035, while DGJG Suggested Retail (AED ${n2(karats[24])}/g) is the retail benchmark published by Dubai Gold & Jewellery Group before making charges and 5% VAT.`],
    ['Is the gold rate the same in Dubai, Abu Dhabi and Sharjah?', 'Yes — the base gold rate is virtually identical across all seven emirates because AED is pegged to USD at 3.6725. Price differences come from making charges and shop offers.'],
    ['How does UAE VAT apply to gold jewellery vs bullion bars?', 'Gold jewellery carries 5% VAT on both metal and making charges. Qualifying investment gold bars and coins (99%+ purity in globally tradeable bullion form) are 0% zero-rated under UAE FTA regulations.'],
    ['What is the price of a 10-tola gold bar and 8g 21K gold pound today?', `A 10-tola 24K bar (116.64 g) has a raw metal value of AED ${n2(raw[24] * TOLA * 10)}, and an 8g 21K gold pound has a raw metal value of AED ${n2(raw[21] * 8)} before minting premiums.`],
    ['Can tourists claim a VAT refund on gold bought in Dubai?', 'Yes. Eligible tourists can process VAT refunds via Planet Tax Free when buying from participating retailers with their passport at checkout.'],
    ['How do I check a Dubai Gold Souk invoice?', 'Verify the daily gram rate against the DGJG column above, negotiate making charges per gram separately, and ensure the piece hallmark (999.9, 916, 875, or 750) matches your itemized invoice.'],
  ];

  const body = `
  <section class="hero-card">
    <div>
      <span class="hero-kicker"><span class="live-dot"></span>${t('عيار 21 — سعر الغرام الخام اليوم', '21K — Live Raw Reference per Gram')}</span>
      <div class="big-price">
        <span class="big-num">${n2(raw[21])}</span>
        <span class="big-unit">${t('درهم إماراتي / غرام', 'AED / gram')}</span>
      </div>
      <div class="sub-pills">
        <span class="sub-pill">${t('تجزئة دبي DGJG عيار 21:', 'DGJG 21K Retail:')} <b>${n2(karats[21])} AED</b></span>
        <span class="sub-pill">${t('عيار 24 خام:', '24K Raw:')} <b>${n2(raw[24])} AED</b></span>
        <span class="sub-pill">${t('عيار 22 DGJG:', '22K DGJG:')} <b>${n2(karats[22])} AED</b></span>
      </div>
    </div>
    <div class="hero-side">
      <div class="chg-pill ${chgClass}">${chgText}</div>
      <div class="side-row"><span>${t('الأونصة بالدرهم', 'Ounce (AED)')}</span><b>${n2(ounceAed)} AED</b></div>
      <div class="side-row"><span>${t('الأونصة بالدولار (XAU/USD)', 'Global Ounce (XAU/USD)')}</span><b>$${n2(xau.usd)}</b></div>
      <div class="side-row"><span>${t('وقت بناء الصفحة', 'Page built (Dubai)')}</span><b>${dubaiTime(builtAt, lang)}</b></div>
      ${prev24 ? `<div class="side-row"><span>${t('عيار 24 (السابق ← اليوم)', '24K (Prev → Today)')}</span><b>${n2(prev24)} → ${n2(raw[24])}</b></div>` : ''}
    </div>
  </section>

  ${taxNote}
  <div class="k-grid">${karatCards}</div>

  <section class="card">
    <div class="sec-h"><h2>${t('جدول أسعار الذهب في الإمارات اليوم لكل العيارات', 'UAE Gold Price Table Today — All Karats')}</h2><span class="sec-tag">${t('خام + تجزئة دبي DGJG', 'Raw + DGJG Retail')}</span></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>${t('العيار', 'Karat')}</th><th>${t('خام مرجعي (د.إ)', 'Raw (AED)')}</th><th>${t('تجزئة DGJG (د.إ)', 'DGJG Retail (AED)')}</th><th>${t('الفارق', 'Gap')}</th><th>${t('بالدولار ($)', 'USD/g')}</th><th>${t('10 غرام (د.إ)', '10g (AED)')}</th><th>${t('التولة (د.إ)', '1 Tola (AED)')}</th></tr></thead>
      <tbody>${fullRows}</tbody>
    </table></div>
    <p class="note" data-nosnippet>${t('الخام من سعر السبوت العالمي (Swissquote XAU/USD × 3.6725). التجزئة المقترحة من مجموعة دبي للذهب والمجوهرات (dubaicityofgold.com) مقروءة في', 'Raw rate derived from Swissquote XAU/USD × 3.6725. Suggested retail read from Dubai Gold & Jewellery Group (dubaicityofgold.com) at')} ${dubaiTime(dg.readAt, lang)}.</p>
  </section>

  ${calculatorSection(ar, 21)}
  ${bullionTableSection(ar)}

  <div class="grid-2">
    <section class="card">
      <div class="sec-h"><h2>${t('مخطط حركة سعر الذهب عيار 24', '24K Gold Price Trend (AED/g)')}</h2><span class="sec-tag">${t('آخر ' + chartSeries.length + ' يوماً', `Last ${chartSeries.length} days`)}</span></div>
      ${renderChartSvg(chartSeries, ar)}
      <div class="tbl-wrap" style="margin-top:14px"><table>
        <thead><tr><th>${t('التاريخ', 'Date')}</th><th>${t('عيار 24', '24K')}</th><th>${t('عيار 22', '22K')}</th><th>${t('عيار 21', '21K')}</th></tr></thead>
        <tbody>${histRows}</tbody>
      </table></div>
    </section>

    <div>
      ${zakatSection(ar)}
      <section class="card">
        <div class="sec-h"><h2>${t('دليل شراء الذهب في دبي والإمارات', 'UAE & Dubai Gold Buying Guide')}</h2></div>
        <ul class="steps">
          <li><b>${t('سوق الذهب في ديرة ومناطق التسوق', 'Dubai Deira Gold Souk & Major Hubs')}</b>${t('تضم الإمارات أكبر مراكز تجارة الذهب في المنطقة: سوق الذهب بديرة ومجمع الذهب والألماس في دبي، السوق المركزي في الشارقة، ومركز مدينة زايد في أبوظبي. السعر الأساسي موحّد والمنافسة تكون على المصنعية.', 'Major hubs include Dubai Deira Gold Souk, Gold & Diamond Park, Sharjah Central Souk and Abu Dhabi Madinat Zayed. Base gram rates match across emirates while making charges vary by shop.')}</li>
          <li><b>${t('ضريبة القيمة المضافة 5% مقابل الإعفاء 0%', '5% Jewellery VAT vs 0% Investment Bullion')}</b>${t('المشغولات الذهبية تخضع لضريبة 5%، أما السبائك والعملات الاستثمارية (99% نقاء فأكثر وقابلة للتداول عالمياً) فتخضع لنسبة صفر ضريبة. والسياح مؤهلون لاسترداد الضريبة عبر Planet Tax Free.', 'Jewellery carries 5% VAT, while qualifying 99%+ globally tradeable bullion bars are zero-rated (0%). Tourists can claim VAT refunds via Planet Tax Free at participating stores.')}</li>
          <li><b>${t('افصل دائماً بين سعر الغرام والمصنعية', 'Separate Gram Rate from Making Charges')}</b>${t('اطلب فاتورة تفصيلية تتضمن الوزن الصافي، العيار والختم، سعر الغرام، المصنعية، وضريبة القيمة المضافة بشكل مستقل لحماية حقك عند التقييم أو إعادة البيع.', 'Always request an itemized invoice listing net weight, karat hallmark, daily gram rate, making charges and VAT separately.')}</li>
        </ul>
      </section>
    </div>
  </div>

  ${faqSection(ar, faqs)}
  `;

  return layout({
    lang,
    slugPath: ar ? '/' : '/en/',
    arPath: '/',
    enPath: '/en/',
    title: t('سعر الذهب اليوم في الإمارات ودبي بالدرهم (24 و22 و21 و18) | ذهب الإمارات', 'UAE & Dubai Gold Price Today in AED (24K, 22K, 21K, 18K) | UAE Gold'),
    desc: t('أسعار الذهب اليوم في الإمارات ودبي بالدرهم والدولار لكل العيارات (24، 22، 21، 18) مع سعر التجزئة المقترح DGJG، السبائك والتولة، وحاسبة المصنعية والضريبة والزكاة.', 'Live gold prices in UAE and Dubai today in AED & USD for 24K, 22K, 21K and 18K, with DGJG suggested retail, bullion & tola bars, making-charge & VAT calculator, and price trend chart.'),
    h1: t('سعر الذهب اليوم في الإمارات ودبي بالدرهم', 'UAE & Dubai Gold Price Today in Dirhams (AED)'),
    lede: t(`سعر مرجعي مباشر للذهب الخام مع تسعيرة التجزئة المقترحة من مجموعة دبي للذهب والمجوهرات (DGJG). وقت السعر لدى المصدر: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'ar')}</b>.`, `Live raw gold reference alongside Dubai Gold & Jewellery Group (DGJG) suggested retail rates. Source quote time: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'en')}</b>.`),
    crumbs: [[t('الرئيسية', 'Home'), ar ? '/' : '/en/']],
    body,
    faq: faqs,
    isHome: true,
  });
}

function buildKaratPage(lang, k) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const pfx = ar ? '' : '/en';
  const info = KINFO[k];
  const d = info[lang];
  const gap = ((karats[k] - raw[k]) / raw[k]) * 100;
  const weights = [1, 2, 4, 5, 8, 10, 20, 50, 100];
  const rows = [
    ...weights.map((w) => [ar ? `${w} غرام` : `${w} g`, w]),
    [ar ? '1 تولة (11.664 غ)' : '1 Tola (11.664 g)', TOLA],
    [ar ? '1 أونصة (31.1035 غ)' : '1 Troy oz (31.1035 g)', TROY],
  ];
  const slugPath = `${pfx}/${k}k/`;
  const otherLinks = MAIN_KARATS.filter((x) => x !== k).map((x) => `<a href="${pfx}/${x}k/">${ar ? `سعر عيار ${x}` : `${x}K Gold Rate`}</a>`).join('');

  const body = `
  <section class="hero-card">
    <div>
      <span class="hero-kicker"><span class="live-dot"></span>${d.badge} · ${t('نقاء', 'Purity')} ${info.purity} · ${t('ختم', 'Hallmark')} ${info.mark}</span>
      <div class="big-price">
        <span class="big-num">${n2(raw[k])}</span>
        <span class="big-unit">${t('درهم / غرام (خام)', 'AED / gram (Raw)')}</span>
      </div>
      <div class="sub-pills">
        <span class="sub-pill">${t('تجزئة دبي DGJG:', 'DGJG Retail:')} <b>${n2(karats[k])} AED</b></span>
        <span class="sub-pill">${t('بالدولار:', 'USD/g:')} <b>$${n2(rawUsd[k])}</b></span>
        <span class="sub-pill">${t('فارق التجزئة:', 'Retail Gap:')} <b>${gap.toFixed(1)}%</b></span>
      </div>
    </div>
    <div class="hero-side">
      <div class="side-row"><span>${t('سعر 10 غرام خام', '10 Grams (Raw)')}</span><b>${n2(raw[k] * 10)} AED</b></div>
      <div class="side-row"><span>${t('سعر التولة (11.664 غ)', '1 Tola (11.664 g)')}</span><b>${n2(raw[k] * TOLA)} AED</b></div>
      <div class="side-row"><span>${t('سعر الأونصة (31.1 غ)', '1 Troy Ounce')}</span><b>${n2(raw[k] * TROY)} AED</b></div>
      <div class="side-row"><span>${t('وقت بناء الصفحة', 'Page built')}</span><b>${dubaiTime(builtAt, lang)}</b></div>
    </div>
  </section>

  <section class="card" style="margin-top:18px">
    <div class="sec-h"><h2>${t(`أسعار الذهب عيار ${k} حسب الوزن في الإمارات`, `${k}K Gold Price by Weight in UAE`)}</h2><span class="sec-tag">${t('درهم إماراتي', 'AED')}</span></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>${t('الوزن', 'Weight')}</th><th>${t('خام مرجعي (د.إ)', 'Raw (AED)')}</th><th>${t('تجزئة DGJG (د.إ)', 'DGJG Retail (AED)')}</th><th>${t('بالدولار (USD)', 'USD')}</th></tr></thead>
      <tbody>${rows.map(([lbl, w]) => `<tr${w === 8 || w === 10 ? ' class="hi"' : ''}><td><strong>${lbl}</strong></td><td class="num">${n2(raw[k] * w)}</td><td class="num">${n2(karats[k] * w)}</td><td class="num muted">$${n2(rawUsd[k] * w)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note" data-nosnippet>${t(`يُستخدم عيار ${k} أساساً في: ${d.use}. الأسعار لا تشمل المصنعية أو ضريبة القيمة المضافة.`, `${k}K is mainly used for ${d.use}. Figures exclude making charges and VAT.`)}</p>
  </section>

  ${calculatorSection(ar, k)}

  <section class="card">
    <div class="sec-h"><h2>${t(`معلومات ونصائح قبل شراء الذهب عيار ${k} في الإمارات`, `Guide to Buying ${k}K Gold in the UAE`)}</h2></div>
    <p style="margin:0 0 12px">${d.intro}</p>
    <ul class="steps">${d.tips.map((tip, i) => `<li><b>${t(`نصيحة ${i + 1}`, `Tip ${i + 1}`)}</b>${tip}</li>`).join('')}</ul>
    <div class="link-pills">${otherLinks}<a href="${pfx}/bars/">${t('أسعار السبائك والتولة', 'Gold Bars & Tola')}</a><a href="${pfx}/calculator/">${t('حاسبة الذهب والزكاة', 'Calculator & Zakat')}</a></div>
  </section>

  ${faqSection(ar, d.faq)}
  `;

  return layout({
    lang,
    slugPath,
    arPath: `/${k}k/`,
    enPath: `/en/${k}k/`,
    title: t(`سعر الذهب عيار ${k} اليوم في الإمارات ودبي بالدرهم | ذهب الإمارات`, `${k}K Gold Rate in UAE & Dubai Today (AED per Gram) | UAE Gold`),
    desc: t(`سعر غرام الذهب عيار ${k} اليوم في الإمارات ودبي بالدرهم والدولار (خام وتجزئة DGJG)، مع جدول الأوزان من 1 غرام إلى الأونصة والتولة وحاسبة المصنعية والضريبة.`, `Today's ${k}K gold price per gram in UAE and Dubai in AED & USD (raw spot and DGJG retail), weight table from 1g to tola & ounce, plus making-charge & VAT calculator.`),
    h1: t(`سعر الذهب عيار ${k} اليوم في الإمارات بالدرهم`, `${k}K Gold Price in UAE & Dubai Today (AED)`),
    lede: t(`${d.badge} · نقاء ${info.purity} · ختم ${info.mark}. وقت السعر لدى المصدر: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'ar')}</b>.`, `${d.badge} · ${info.purity} purity · hallmark ${info.mark}. Source quote time: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'en')}</b>.`),
    crumbs: [[t('الرئيسية', 'Home'), ar ? '/' : '/en/'], [ar ? `عيار ${k}` : `${k}K Gold`, slugPath]],
    body,
    faq: d.faq,
  });
}

function buildBarsPage(lang) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const pfx = ar ? '' : '/en';
  const slugPath = `${pfx}/bars/`;
  const faqs = ar ? [
    ['ما أفضل أوزان سبائك الذهب للادخار في الإمارات؟', 'تُعد سبائك 10 غرام، الأونصة (31.1 غرام)، 50 غرام، 100 غرام، وسبيكة 10 تولة (116.64 غرام) الأفضل توازناً بين انخفاض علاوة المصنعية وسهولة التسييل عند البيع.'],
    ['هل سبائك الذهب عيار 24 معفاة من الضريبة في دبي؟', 'نعم؛ تخضع السبائك الاستثمارية بنقاء 99% فأكثر القابلة للتداول في أسواق السبائك العالمية لنسبة صفر ضريبة (0%) وفق ضوابط الهيئة الاتحادية للضرائب.'],
    ['كم سعر سبيكة كيلو ذهب عيار 24 في الإمارات اليوم؟', `القيمة الخام لسبيكة 1 كيلو ذهب عيار 24 اليوم هي ${n2(raw[24] * 1000)} درهم إماراتي ($${n2(rawUsd[24] * 1000)}) قبل علاوة المصفاة والتاجر.`],
  ] : [
    ['Which gold bar sizes offer the best value in Dubai?', '10g, 1 oz (31.1g), 50g, 100g and 10-tola (116.64g) 24K bars offer the lowest per-gram premiums and strongest buyback liquidity in Dubai Gold Souk.'],
    ['Are 24K gold bars VAT-free in the UAE?', 'Yes. Qualifying investment bullion of 99%+ purity in globally tradeable bar form is zero-rated (0% VAT) under UAE FTA rules.'],
    ['What is the 1 kg 24K gold bar price in AED today?', `The raw 24K metal value of a 1 kg gold bar today is AED ${n2(raw[24] * 1000)} ($${n2(rawUsd[24] * 1000)}) before refinery and dealer premiums.`],
  ];

  const body = `
  <section class="hero-card">
    <div>
      <span class="hero-kicker"><span class="live-dot"></span>${t('سبائك عيار 24 · نقاء 999.9', '24K Investment Bullion · 999.9')}</span>
      <div class="big-price">
        <span class="big-num">${n2(raw[24] * TOLA * 10)}</span>
        <span class="big-unit">${t('د.إ / سبيكة 10 تولة (116.64 غ)', 'AED / 10-Tola Bar (116.64g)')}</span>
      </div>
      <div class="sub-pills">
        <span class="sub-pill">${t('سبيكة 10 غ:', '10g Bar:')} <b>${n2(raw[24] * 10)} AED</b></span>
        <span class="sub-pill">${t('أونصة 31.1 غ:', '1 oz Bar:')} <b>${n2(ounceAed)} AED</b></span>
        <span class="sub-pill">${t('كيلو ذهب:', '1 kg Bar:')} <b>${n2(raw[24] * 1000)} AED</b></span>
      </div>
    </div>
    <div class="hero-side">
      <div class="side-row"><span>${t('الجنيه الذهب (8 غ عيار 21)', 'Gold Pound (8g 21K)')}</span><b>${n2(raw[21] * 8)} AED</b></div>
      <div class="side-row"><span>${t('نصف الجنيه (4 غ عيار 21)', 'Half Pound (4g 21K)')}</span><b>${n2(raw[21] * 4)} AED</b></div>
      <div class="side-row"><span>${t('عيار 24 للغرام (خام)', '24K Gram (Raw)')}</span><b>${n2(raw[24])} AED</b></div>
      <div class="side-row"><span>${t('وقت بناء الصفحة', 'Page built')}</span><b>${dubaiTime(builtAt, lang)}</b></div>
    </div>
  </section>

  <div style="margin-top:18px">${bullionTableSection(ar)}</div>
  ${calculatorSection(ar, 24)}
  ${faqSection(ar, faqs)}
  `;

  return layout({
    lang,
    slugPath,
    arPath: '/bars/',
    enPath: '/en/bars/',
    title: t('أسعار سبائك الذهب والتولة في الإمارات اليوم (1 غرام إلى 1 كيلو) | ذهب الإمارات', 'UAE Gold Bar & 10-Tola Bullion Prices Today (1g to 1kg in AED) | UAE Gold'),
    desc: t('أسعار سبائك الذهب عيار 24 في الإمارات ودبي اليوم بالدرهم والدولار من 1 غرام وحتى 1 كيلو وسبيكة 10 تولة، مع سعر الجنيه الذهب وضوابط الإعفاء الضريبي 0%.', 'Live 24K gold bar and 10-tola bullion prices in UAE and Dubai today in AED & USD from 1g to 1kg, plus 21K gold pound value and 0% VAT bullion rules.'),
    h1: t('أسعار سبائك الذهب والتولة في الإمارات اليوم', 'UAE Gold Bar & 10-Tola Bullion Prices Today (AED)'),
    lede: t(`أسعار سبائك عيار 24 (نقاء 999.9) والجنيه الذهب بالدرهم والدولار. وقت السعر لدى المصدر: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'ar')}</b>.`, `Pure 24K (999.9) bullion bars and tola weights in AED and USD. Source quote time: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'en')}</b>.`),
    crumbs: [[t('الرئيسية', 'Home'), ar ? '/' : '/en/'], [t('السبائك والتولة', 'Bars & Tola'), slugPath]],
    body,
    faq: faqs,
  });
}

function buildCalculatorPage(lang) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const pfx = ar ? '' : '/en';
  const slugPath = `${pfx}/calculator/`;
  const faqs = ar ? [
    ['كيف أحسب سعر قطعة ذهب بالمصنعية والضريبة في الإمارات؟', 'اضرب الوزن بالغرام في (سعر غرام العيار + المصنعية للغرام)، ثم أضف 5% ضريبة القيمة المضافة للمشغولات الذهبية (أو 0% للسبائك الاستثمارية 99%+ المؤهلة).'],
    ['كم نصاب زكاة الذهب بالدرهم الإماراتي اليوم؟', `نصاب زكاة الذهب هو 85 غراماً من الذهب الخالص عيار 24، ويعادل اليوم نحو ${n2(85 * raw[24])} درهم إماراتي بناءً على السعر الخام المرجعي.`],
  ] : [
    ['How is a UAE gold jewellery invoice calculated?', 'Multiply net gold weight in grams by (daily karat gram rate + making charge per gram), then add 5% VAT for jewellery (or 0% for qualifying 99%+ investment bullion).'],
    ['What is the gold Zakat Nisab in AED today?', `The Zakat Nisab threshold is 85 grams of pure 24K gold, equal to AED ${n2(85 * raw[24])} today at the raw reference rate.`],
  ];

  const body = `
  ${calculatorSection(ar, 21)}
  ${zakatSection(ar)}
  <section class="card">
    <div class="sec-h"><h2>${t('أسعار العيارات المستخدمة في الحاسبة الآن', 'Live Snapshot Rates Used in Calculator')}</h2></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>${t('العيار', 'Karat')}</th><th>${t('خام مرجعي (د.إ/غ)', 'Raw (AED/g)')}</th><th>${t('تجزئة DGJG (د.إ/غ)', 'DGJG Retail (AED/g)')}</th></tr></thead>
      <tbody>${KARATS.map((k) => `<tr><td><strong>${ar ? `عيار ${k}` : `${k}K`}</strong></td><td class="num">${n2(raw[k])}</td><td class="num">${n2(karats[k])}</td></tr>`).join('')}</tbody>
    </table></div>
  </section>
  ${faqSection(ar, faqs)}
  `;

  return layout({
    lang,
    slugPath,
    arPath: '/calculator/',
    enPath: '/en/calculator/',
    title: t('حاسبة سعر الذهب في الإمارات بالمصنعية والضريبة + حاسبة الزكاة | ذهب الإمارات', 'UAE Gold Price Calculator (Making Charge, 5% VAT & Zakat) | UAE Gold'),
    desc: t('احسب تقدير فاتورة مشغولات ذهبية في الإمارات ودبي بالدرهم مع المصنعية والضريبة، مع إعفاء السبائك الاستثمارية، واحسب نصاب وزكاة الذهب بالدرهم فوراً.', 'Estimate a jewellery invoice in AED with making charges and VAT, with investment bullion zero-rated, plus instant gold Zakat Nisab calculation.'),
    h1: t('حاسبة الذهب بالمصنعية والضريبة وزكاة الذهب في الإمارات', 'UAE Gold Calculator — Making Charges, VAT & Zakat'),
    lede: t(`حاسبة تفاعلية مبنية على أسعار اللحظة (خام + تجزئة دبي DGJG). وقت السعر لدى المصدر: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'ar')}</b>.`, `Interactive calculator powered by the current snapshot (Raw Spot + Dubai DGJG). Source quote time: <b>${dubaiTime(xau.quoteAt || xau.sourceAt, 'en')}</b>.`),
    crumbs: [[t('الرئيسية', 'Home'), ar ? '/' : '/en/'], [t('الحاسبة والزكاة', 'Calculator & Zakat'), slugPath]],
    body,
    faq: faqs,
  });
}

// ── Policy pages ───────────────────────────────────────────────────────────────────────────────
const POLICY_LINKS = [
  ['/about/', 'عن الموقع', 'About'],
  ['/privacy/', 'الخصوصية', 'Privacy'],
  ['/terms/', 'الشروط', 'Terms'],
  ['/contact/', 'اتصل بنا', 'Contact'],
];

function policyBody(lang, kind) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  if (kind === 'privacy') {
    return `
  <section>
    <h2>${t('لا نجمع بياناتك', 'We do not collect your data')}</h2>
    <p>${t('لا يوجد على هذا الموقع حساب ولا تسجيل دخول ولا نموذج. لا نطلب اسماً ولا بريداً ولا رقم هاتف، ولا نخزّن أي بيانات شخصية عنك.', 'There is no account, no sign-in and no form on this site. We do not ask for a name, an email or a phone number, and we store no personal data about you.')}</p>
  </section>
  <section>
    <h2>${t('التحليلات (Google Analytics)', 'Analytics (Google Analytics)')}</h2>
    <p>${t('يستخدم الموقع Google Analytics لمعرفة الصفحات التي يفتحها الزائرون. التحليلات <strong>متوقفة افتراضياً</strong>: لا يُحمَّل أي شيء ولا تُرسل أي بيانات إلى Google قبل أن تختار «موافق» في شريط الموافقة.', 'This site uses Google Analytics to see which pages readers open. Analytics is <strong>off by default</strong>: nothing is loaded and nothing is sent to Google until you choose "Agree" in the consent banner.')}</p>
    <ul>
      <li>${t('بعد الموافقة يُرسَل حدث عرض صفحة واحد عند فتح كل صفحة، والعنوان المُرسَل هو النطاق والمسار. وإذا وصلت إلى الصفحة عبر رابط يحمل معاملات حملة (<code>utm_source</code> و<code>utm_medium</code> و<code>utm_campaign</code>)، تُرسَل هذه المعاملات الثلاث كما وردت في الرابط، وتُحذف بقية حقول الاستعلام من العنوان. الفلتر يتحقق من صيغة هذه القيم فقط لا من معناها، فلا يعني ذلك أنها لا تستطيع أبداً أن تدل على شخص.', 'After you agree, each page you open sends one page_view, and the address sent is the domain and path. If you arrived through a link that carries campaign parameters (<code>utm_source</code>, <code>utm_medium</code> and <code>utm_campaign</code>), those three are sent exactly as they appeared in the link, and every other query field is removed from the address. The filter checks only the format of those values, not their meaning, so this does not mean they can never identify a person.')}</li>
      <li>${t('يُحفظ اختيارك في ملف تعريف ارتباط واحد باسم <code>maelumatii-consent</code> على النطاق <code>.maelumatii.com</code>، فيسري على هذا الموقع وعلى بقية النطاقات الفرعية لشبكة maelumatii.com لمدة سنة، مع التخزين المحلي كبديل إذا كان المتصفح يمنع ملفات تعريف الارتباط.', 'Your choice is stored in one cookie named <code>maelumatii-consent</code> on the <code>.maelumatii.com</code> domain, so it applies to this site and the other maelumatii.com subdomains for one year, with local storage as a fallback when the browser blocks cookies.')}</li>
      <li>${t('التحليلات للقياس فقط: تخزين الإعلانات وبيانات المستخدم لأغراض التخصيص يظل معطلاً فيها.', 'Analytics runs for measurement only: advertising storage and ad personalisation stay denied in it.')}</li>
      <li>${t('للسحب: افتح رابط <strong>«إعدادات التحليلات»</strong> في تذييل الصفحة واختر «لا أوافق»، فيتوقف الوسم فوراً وتُحذف ملفات تعريف الارتباط الخاصة بالتحليلات.', 'To withdraw, open the <strong>"Analytics settings"</strong> link in the footer and choose "No thanks": the tag stops immediately and the analytics cookies are deleted.')}</li>
    </ul>
    <p>${t('لمعرفة كيف تعالج Google هذه البيانات:', 'How Google handles that data:')} <a href="https://policies.google.com/privacy" rel="noopener">${t('سياسة خصوصية Google', 'Google Privacy Policy')}</a>.</p>
  </section>
  <section>
    <h2>${t('الإعلانات وملفات تعريف الارتباط', 'Advertising and cookies')}</h2>
    <p>${t('يعرض الموقع إعلانات من Google AdSense. تستخدم جوجل وشركاؤها ملفات تعريف ارتباط لعرض إعلانات مبنية على زياراتك السابقة لهذا الموقع ولمواقع أخرى. يمكنك إيقاف الإعلانات المخصصة من إعدادات إعلانات جوجل على adssettings.google.com.', 'The site shows Google AdSense ads. Google and its partners use cookies to serve ads based on your earlier visits to this and other sites. You can turn off personalised advertising in Google Ads Settings at adssettings.google.com.')}</p>
  </section>
  <section>
    <h2>${t('لا بيع ولا مدفوعات', 'No sales, no payments')}</h2>
    <p>${t('لا نبيع ذهباً ولا أي منتج على هذا الموقع، ولا نستقبل مدفوعات ولا بيانات بطاقات.', 'We sell no gold and no product on this site, and we take no payments and no card details.')}</p>
  </section>
  <section>
    <h2>${t('الاستضافة', 'Hosting')}</h2>
    <p>${t('تُقدَّم الصفحات عبر Cloudflare، وقد تسجّل الشركة بيانات تقنية معتادة مثل عنوان IP ونوع المتصفح لتقديم الصفحة وحمايتها. لا نطّلع على سجل زوار فردي ولا نبنيه.', 'Pages are served through Cloudflare, which may record ordinary technical data such as IP address and browser type to deliver and protect the page. We do not read or build a per-visitor log.')}</p>
  </section>
  <section>
    <h2>${t('للتواصل', 'Contact')}</h2>
    <p>${t('أي سؤال عن هذه السياسة:', 'Any question about this policy:')} <a href="mailto:info@maelumatii.com">info@maelumatii.com</a>.</p>
  </section>`;
  }
  if (kind === 'terms') {
    return `
  <section>
    <h2>${t('ما هذا الموقع', 'What this site is')}</h2>
    <p>${t('صفحة مرجعية لسعر الذهب الخام بالدرهم للغرام لكل عيار، وسعر التجزئة المقترح في دبي حيث يتوفر. الأرقام محسوبة آلياً وليست عرضاً للبيع ولا طلباً للشراء ولا نصيحة استثمارية.', 'A reference page for the raw gold price in dirhams per gram for each karat, with the Dubai suggested retail figure where one is published. The figures are computed automatically; they are not an offer to sell, a request to buy, or investment advice.')}</p>
  </section>
  <section>
    <h2>${t('سعر المحل هو المرجع', 'The shop price is the reference')}</h2>
    <p>${t('الرقم هنا قيمة المعدن الخام، والتجزئة المقترحة رقم سوقي وليس عرضاً من متجر. سعر المحل يضيف المصنعية والهامش، والفاتورة الرسمية هي المعتمدة في أي شراء أو بيع.', 'The figure here is the raw metal value; the suggested retail number is a market figure, not a shop offer. A shop adds workmanship and margin, and the official invoice is what counts in any purchase or sale.')}</p>
  </section>
  <section>
    <h2>${t('التحديث والتأخير', 'Updates and delay')}</h2>
    <p>${t('تُبنى الصفحة آلياً على فترات، ووقت البناء ووقت السعر مكتوبان فيها. قد يتأخر التحديث أو يتوقف، وقد تكون الأرقام أقدم من اللحظة التي تقرأ فيها.', 'The page is rebuilt automatically at intervals, and both the build time and the source quote time are printed on it. Updates can lag or stop, and the figures may be older than the moment you read them.')}</p>
  </section>
  <section>
    <h2>${t('لا ضمان', 'No warranty')}</h2>
    <p>${t('نبذل جهداً معقولاً في صحة الحساب، لكننا لا نضمن دقة الأرقام ولا استمرار الموقع. الاستخدام على مسؤوليتك، ولا نتحمل أي خسارة ناتجة عن الاعتماد على ما هنا.', 'We take reasonable care with the calculation, but we do not warrant the accuracy of the figures or that the site keeps running. You use it at your own risk, and we accept no liability for loss from relying on it.')}</p>
  </section>
  <section>
    <h2>${t('الاستخدام', 'Use')}</h2>
    <p>${t('يمكنك قراءة الصفحات ومشاركة روابطها. لا يجوز إعادة نشرها آلياً بما يوحي بأنها من مصدر آخر، ولا استخدامها لادعاء أسعار رسمية.', 'You may read the pages and share their links. Do not republish them automatically in a way that suggests another source, and do not use them to claim official prices.')}</p>
  </section>
  <section>
    <h2>${t('للتواصل', 'Contact')}</h2>
    <p><a href="mailto:info@maelumatii.com">info@maelumatii.com</a></p>
  </section>`;
  }
  if (kind === 'about') {
    return `
  <section>
    <h2>${t('ما نعرضه', 'What we show')}</h2>
    <p>${t('سعر الغرام بالدرهم لكل عيار، وسعر الأونصة، والتجزئة المقترحة في دبي، وقيمة الذهب في السبائك والقطع المستعملة، محسوبة من سعر السبوت العالمي في لحظة البناء.', 'The price per gram in dirhams for each karat, the ounce price, the Dubai suggested retail figure, and the gold value in bars and used pieces, all computed from the world spot price at build time.')}</p>
  </section>
  <section>
    <h2>${t('المصادر', 'Sources')}</h2>
    <ul>
      <li>${t('سعر الأونصة العالمي: Swissquote، رمز XAU/USD.', 'World ounce price: Swissquote, symbol XAU/USD.')}</li>
      <li>${t('سعر التجزئة المقترح: مجموعة دبي للذهب والمجوهرات (dubaicityofgold.com).', 'Suggested retail price: Dubai Gold & Jewellery Group (dubaicityofgold.com).')}</li>
      <li>${t('التحويل إلى الدرهم بسعر الربط 3.6725.', 'Conversion to dirhams at the peg of 3.6725.')}</li>
    </ul>
  </section>
  <section>
    <h2>${t('ما لا نفعله', 'What we do not do')}</h2>
    <p>${t('لا نبيع ذهباً ولا نوسّط في بيعه، ولا نقدّم توصيات استثمارية أو توقعات أسعار.', 'We do not sell gold, do not broker it, and give no investment advice or price forecasts.')}</p>
  </section>
  <section>
    <h2>${t('من نحن', 'Who we are')}</h2>
    <p>${t('موقع مستقل ضمن معلوماتي (maelumatii.com)، يُبنى آلياً ويُحدَّث دون تدخل يدوي في الأرقام.', 'An independent site within Maelumatii (maelumatii.com), built automatically and updated with no manual step in the figures.')}</p>
  </section>
  <section>
    <h2>${t('للتواصل', 'Contact')}</h2>
    <p><a href="mailto:info@maelumatii.com">info@maelumatii.com</a></p>
  </section>`;
  }
  if (kind === 'contact') {
    return `
  <section>
    <h2>${t('البريد الإلكتروني', 'Email')}</h2>
    <p><a href="mailto:info@maelumatii.com">info@maelumatii.com</a></p>
  </section>
  <section>
    <h2>${t('لا يوجد نموذج على الموقع', 'No form on the site')}</h2>
    <p>${t('لا نستقبل رسائل عبر الموقع ولا نجمع بيانات من الزوار. راسلنا بالبريد فقط.', 'We take no messages through the site and collect no visitor data. Write to the address above.')}</p>
  </section>
  <section>
    <h2>${t('قبل أن تراسلنا', 'Before you write')}</h2>
    <p>${t('الأسعار هنا مرجعية، وسعر المحل والفاتورة هما المعتمدان. لا نقدّم تقييماً لقطعة ولا نصائح شراء أو بيع.', 'The prices here are a reference; the shop price and invoice are what count. We do not value individual pieces or advise on buying or selling.')}</p>
  </section>`;
  }
  throw new Error('unknown policy kind: ' + kind);
}

const POLICY_META = {
  privacy: ['سياسة الخصوصية | ذهب الإمارات', 'Privacy Policy | UAE Gold',
    'What this site does with your data: no accounts and no forms, Google AdSense ads use cookies, and Google Analytics runs only after you agree.',
    'سياسة الخصوصية', 'Privacy Policy'],
  terms: ['شروط الاستخدام | ذهب الإمارات', 'Terms of Use | UAE Gold',
    'Terms for the UAE gold price page: reference figures for raw gold, not an offer, and the shop price is the reference.',
    'شروط الاستخدام', 'Terms of Use'],
  about: ['عن الموقع | ذهب الإمارات', 'About | UAE Gold',
    'What the UAE Gold site shows and its sources: Swissquote spot and the Dubai Gold & Jewellery Group retail figure.',
    'عن الموقع', 'About'],
  contact: ['اتصل بنا | ذهب الإمارات', 'Contact | UAE Gold',
    'How to reach UAE Gold: info@maelumatii.com.',
    'اتصل بنا', 'Contact'],
};

function buildPolicyPage(lang, kind) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const pfx = ar ? '' : '/en';
  const meta = POLICY_META[kind];
  const lede = {
    privacy: t('باختصار: لا حسابات ولا نماذج، والإعلانات تستخدم ملفات تعريف الارتباط، والتحليلات لا تعمل قبل موافقتك.', 'In short: no accounts and no forms, the ads use cookies, and analytics stays off until you agree.'),
    terms: t('باختصار: أرقام مرجعية للذهب الخام، وسعر المحل والفاتورة هما المعتمدان.', 'In short: reference figures for raw gold; the shop price and invoice are what count.'),
    about: t('باختصار: سعر محسوب آلياً من مصدرين معلومين، بلا بيع ولا توصيات.', 'In short: prices computed automatically from two named sources, with no sales and no advice.'),
    contact: t('باختصار: بريد واحد، ولا نموذج ولا جمع بيانات.', 'In short: one email address, no form, no data collection.'),
  }[kind];
  return layout({
    lang,
    slugPath: `${pfx}/${kind}/`,
    arPath: `/${kind}/`,
    enPath: `/en/${kind}/`,
    title: ar ? meta[0] : meta[1],
    desc: meta[2],
    h1: ar ? meta[3] : meta[4],
    lede,
    crumbs: [[t('الرئيسية', 'Home'), pfx + '/'], [ar ? meta[3] : meta[4], `${pfx}/${kind}/`]],
    body: policyBody(lang, kind),
  });
}

// ── Emit static site ────────────────────────────────────────────────────────────────────────────
fs.rmSync(OUT, { recursive: true, force: true });

function writePage(relPath, html) {
  const full = path.join(OUT, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
}

const sitemapUrls = [];
function emitPair(subPath, arHtml, enHtml) {
  const arFile = subPath ? path.join(subPath, 'index.html') : 'index.html';
  const enFile = subPath ? path.join('en', subPath, 'index.html') : path.join('en', 'index.html');
  writePage(arFile, arHtml);
  writePage(enFile, enHtml);
  sitemapUrls.push(`${ORIGIN}/${subPath ? subPath + '/' : ''}`);
  sitemapUrls.push(`${ORIGIN}/en/${subPath ? subPath + '/' : ''}`);
}

emitPair('', buildHome('ar'), buildHome('en'));
for (const k of MAIN_KARATS) {
  emitPair(`${k}k`, buildKaratPage('ar', k), buildKaratPage('en', k));
}
emitPair('bars', buildBarsPage('ar'), buildBarsPage('en'));
emitPair('calculator', buildCalculatorPage('ar'), buildCalculatorPage('en'));
for (const kind of ['about', 'privacy', 'terms', 'contact']) {
  emitPair(kind, buildPolicyPage('ar', kind), buildPolicyPage('en', kind));
}

fs.writeFileSync(path.join(OUT, 'ads.txt'), 'google.com, pub-1982414703735990, DIRECT, f08c47fec0942fa0\n');
fs.writeFileSync(path.join(OUT, 'robots.txt'), PUBLIC
  ? `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`
  : 'User-agent: *\nDisallow: /\n');
fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.map((u) => `<url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=15552000
/*.html
  Cache-Control: public, max-age=300, must-revalidate
`);
fs.writeFileSync(path.join(OUT, '.build-stamp'), buildStamp + '\n');
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(DAILY, JSON.stringify(daily, null, 2) + '\n');

console.log(JSON.stringify({
  host: HOST, public: PUBLIC, build: buildStamp, pages: sitemapUrls.length,
  spot: xau.usd, sourceAt: xau.quoteAt || xau.sourceAt,
  g24: +raw[24].toFixed(2), g21: +raw[21].toFixed(2), gap24: +gap24.toFixed(2),
  change: chg === null ? null : +chg.toFixed(3), prevDay: prev ? prev.day : null,
  dgjgReadAt: dg.readAt, rows: daily.days.length,
}, null, 2));
