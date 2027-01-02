// About, methodology, corrections, contact, privacy, terms, the embed page, the widget and the 404 page.
import { KS, SITE, T, fmt, kName, list, url } from './core.mjs';
import { MARK, NAME } from './shell.mjs';

const MAIL = 'zza570310 [at] gmail [dot] com';

export function aboutPages(ctx, ui) {
  const { sec, retail, raw } = ui, out = [];
  const add = (L, slug, name, p) => out.push({ lang: L, slug, lastmod: '2026-12-27', ...p, crumbs: [[name, url(L, slug)]] });
  const text = parts => parts.map(([h, x]) => sec(h, x, { cls: 'prose' })).join('');

  for (const L of ['ar', 'en']) {
    const t = (a, e) => T(L, a, e), a = (s, x) => `<a href="${url(L, s)}">${x}</a>`;

    add(L, 'about', t('من نحن', 'About us'), {
      title: t('من نحن: موقع أسعار الذهب في الإمارات', 'About UAE Gold Prices: Who We Are'),
      desc: t('من يدير موقع أسعار الذهب في الإمارات، ومن أين تأتي الأسعار، وكيف نكتب الأدلة ونصححها، ومن يموّل الموقع.', 'Who runs UAE Gold Prices, where the prices come from, how guides are written and corrected, and how the site is funded.'),
      h1: t('من نحن', 'About us'), hero: `<p class="lead">${t('موقع مستقل لسعر الذهب في الإمارات، بالعربية والإنجليزية.', 'An independent site for the gold price in the UAE, in Arabic and English.')}</p>`,
      body: text([
        [t('ماذا نفعل؟', 'What we do'), `<p>${t('نعرض السعر الذي تعمل به محلات الذهب في الدولة وسعر الذهب الخام جنباً إلى جنب، ونحسب لك ما ستدفعه فعلاً بعد المصنعية والضريبة. يدير الموقع ويراجع محتواه فريق تحرير معلوماتي (maelumatii.com).', 'We show the rate that gold shops in the country work from beside the raw gold price, and work out what you will actually pay after the making charge and VAT. The site is run and reviewed by the Maelumatii editorial team (maelumatii.com).')}</p><p>${t('لا نبيع الذهب ولا نشتريه ولا نفحص القطع، ولسنا بنكاً أو مستشاراً مالياً. ولا يدفع لنا أي محل مقابل ظهوره أو سعره.', 'We do not buy, sell or test gold, and we are not a bank or a financial adviser. No shop pays us to appear or for its price.')}</p>`],
        [t('من أين تأتي الأسعار؟', 'Where prices come from'), list(t(['<b>محلات دبي:</b> السعر المقترح الذي تنشره مجموعة دبي للذهب والمجوهرات (DGJG). نقرؤه عدة مرات في اليوم ونعرضه كما نُشر.', '<b>الذهب الخام:</b> سعر الأونصة العالمي من Swissquote، محوّلاً بسعر الربط الرسمي 3.6725 درهم للدولار.'], ['<b>Dubai shops:</b> the suggested price published by the Dubai Jewellery Group (DGJG). We read it several times a day and show it as published.', '<b>Raw gold:</b> the world ounce price from Swissquote, converted at the official peg of 3.6725 dirhams to the dollar.'])) + `<p>${a('methodology', t('طريقة الحساب كاملة', 'The full method'))}</p>`],
        [t('كيف نكتب الأدلة؟', 'How we write guides'), `<p>${t('كل ما يخص الضريبة والجمارك مأخوذ من صفحات رسمية، ورابطها وتاريخ قراءتنا لها في آخر الدليل. إذا لم نجد مصدراً رسمياً لمعلومة نقول ذلك ولا نخمّن.', 'Tax and customs statements come from official pages, linked at the end of each guide with the day we read them. Where we found no official source, we say so rather than guess.')}</p>`],
        [t('التمويل والتصحيح', 'Funding and corrections'), `<p>${t(`يعتمد الموقع على إعلانات Google AdSense، ولا أثر لها في الأسعار. وجدت خطأ؟ ${a('contact', 'راسلنا')} وسنراجعه. ${a('corrections', 'سجل التصحيحات')} منشور للجميع.`, `The site is funded by Google AdSense, which has no effect on prices. Found a mistake? ${a('contact', 'Write to us')} and we will check it. The ${a('corrections', 'corrections log')} is public.`)}</p>`],
        [t('مواقعنا الأخرى', 'Our other sites'), `<p>${t('من مواقعنا على النطاق نفسه <a href="https://jobs.maelumatii.com/country/uae">وظائف الإمارات</a>، و<a href="https://tools.maelumatii.com/">تجاه</a> لمحولات العملات ومواقيت الصلاة.', 'Our other sites on this domain include <a href="https://jobs.maelumatii.com/en/uae/">UAE jobs</a> and <a href="https://tools.maelumatii.com/">Tijah</a>, for currency converters and prayer times.')}</p>`]])
    });

    add(L, 'methodology', t('كيف نحسب السعر', 'How we calculate'), {
      title: t('كيف نحسب سعر الذهب في الإمارات؟ المنهجية والمصادر', 'How We Calculate UAE Gold Prices: Method and Sources'),
      desc: t('مصدر سعر محلات دبي وسعر الذهب الخام، ومعادلة تحويل الأونصة إلى غرام بالدرهم، ومتى يتحدث السعر، وما الذي لا يشمله.', 'The sources of the Dubai shop price and raw gold, the ounce-to-gram formula in dirhams, when prices update, and what they leave out.'),
      h1: t('كيف نحسب السعر؟', 'How we calculate prices'), hero: `<p class="lead">${t('سعران مختلفان، ولكل منهما مصدر ووقت مكتوب بجانبه.', 'Two different prices, each with its own source and time beside it.')}</p>`,
      body: text([
        [t('سعر محلات دبي', 'The Dubai shop price'), `<p>${t('نقرأ السعر المقترح لعيار 24 و22 و21 و18 من موقع مجموعة دبي للذهب والمجوهرات (dubaicityofgold.com) وننشره دون تعديل. يتغير أكثر من مرة في اليوم، ونحفظ آخر قراءة في كل فترة: صباحاً من 9 إلى 1، وظهراً من 1 إلى 6، ومساءً بعد 6 بتوقيت دبي.', 'We read the suggested price for 24K, 22K, 21K and 18K from the Dubai Jewellery Group’s site (dubaicityofgold.com) and publish it unchanged. It moves more than once a day, and we keep the last reading of each part of the day: morning from 9 to 1, afternoon from 1 to 6, evening after 6, Dubai time.')}</p><p>${t('«عن أمس» هو الفرق بين السعر الحالي وآخر سعر قرأناه في اليوم السابق. بدأ أرشيفنا لهذا السعر يوم 21 ديسمبر 2026.', '“vs yesterday” is the current price less the last one we read the day before. Our archive of this price starts on 21 December 2026.')}</p>`],
        [t('الذهب الخام', 'Raw gold'), `<p>${t('سعر الأونصة بالدولار من Swissquote (XAU/USD) × 3.6725 ÷ 31.1035 = غرام عيار 24. ثم نضرب في 22/24 أو 21/24 أو 18/24. وإذا لم يستجب Swissquote نأخذ الأونصة من gold-api.com.', 'The ounce in dollars from Swissquote (XAU/USD) × 3.6725 ÷ 31.1035 = a 24K gram. We then multiply by 22/24, 21/24 or 18/24. If Swissquote does not answer, we take the ounce from gold-api.com.')}</p><p>${t('الرسم البياني والأرشيف يعتمدان قراءة واحدة كل يوم من Exchange API المفتوح، ولا نقدّر الأيام الناقصة.', 'The chart and the archive use one reading a day from the open Exchange API, and we do not estimate missing days.')}</p>`],
        [t('متى يتحدث السعر؟', 'When prices update'), `<p>${t('الصفحة المفتوحة تطلب السعر كل خمس دقائق. وإذا توقف مصدر نعرض آخر قراءة محفوظة ونكتب وقتها. في عطلة الأسبوع يتوقف السوق العالمي فيثبت السعر حتى فجر الاثنين.', 'An open page asks for the price every five minutes. If a source stops answering we show the last saved reading with its time. At the weekend the world market closes, so the price holds until early Monday.')}</p>`],
        [t('ما لا يشمله السعر', 'What the price leaves out'), `<p>${t('المصنعية وضريبة القيمة المضافة وعلاوة السبيكة أو العملة. الجداول التي تتضمنها حساباتنا على أمثلة مكتوبة فيها، وليست عروض محلات.', 'Making charges, VAT, and the premium on a bar or coin. Tables that include them are our own worked examples, not shop offers.')}</p>`],
        [t('تحويل الروبية', 'Rupee conversions'), `<p>${t('صفحات الروبية الهندية والباكستانية (بالإنجليزية) تستخدم سعر صرف مرجعياً يومياً من <a href="https://www.exchangerate-api.com">Exchange Rate API</a>.', 'The Indian and Pakistani rupee pages use a daily reference rate from <a href="https://www.exchangerate-api.com">Exchange Rate API</a>.')}</p>`]])
    });

    add(L, 'corrections', t('التصحيحات', 'Corrections'), {
      title: t('سياسة التصحيح وسجل التعديلات في موقع أسعار الذهب', 'Corrections Policy and Change Log: UAE Gold Prices'),
      desc: t('كيف نصحح الأخطاء في الأسعار والأدلة، وكيف تبلغنا عن خطأ، وسجل التصحيحات المنشورة بالتاريخ.', 'How we correct mistakes in prices and guides, how to report one, and a dated log of published corrections.'),
      h1: t('التصحيحات', 'Corrections'), hero: `<p class="lead">${t('نقارن كل بلاغ بالمصدر الأصلي، ونصحح الخطأ في مكانه، ونسجل المهم هنا.', 'We check every report against the original source, fix the mistake in place, and log the important ones here.')}</p>`,
      body: text([
        [t('أبلغنا عن خطأ', 'Report a mistake'), `<p>${t(`راسلنا على ${MAIL} مع رابط الصفحة والعيار ووقت رؤيتك للرقم.`, `Write to ${MAIL} with the page link, the karat and the time you saw the number.`)}</p>`],
        [t('السجل', 'Log'), list(t([
          '<b>27 ديسمبر 2026:</b> صار الموقع مخصصاً للإمارات بالعربية والإنجليزية. أزلنا صفحات الدول الأخرى واللغات الأخرى وأسعار الصرف.',
          '<b>22 ديسمبر 2026:</b> صارت الحاسبة تبدأ من سعر محلات دبي بدلاً من الذهب الخام، لأن الخام كان يعطي إجمالياً أقل من فاتورة المحل.',
          '<b>28 نوفمبر 2026:</b> نقاء عيار 24 صار 99.99% وختمه 999.9 في كل الصفحات.'], [
          '<b>27 December 2026:</b> the site became UAE-only, in Arabic and English. Pages for other countries, other languages and exchange rates were removed.',
          '<b>22 December 2026:</b> the calculator now starts from the Dubai shop price instead of raw gold, because raw gold gave a total below the shop’s invoice.',
          '<b>28 November 2026:</b> 24K purity is stated as 99.99% and its stamp as 999.9 on every page.']))]])
    });

    add(L, 'contact', t('اتصل بنا', 'Contact'), {
      title: t('اتصل بفريق موقع أسعار الذهب في الإمارات', 'Contact UAE Gold Prices: Questions and Corrections'),
      desc: t('راسل فريق موقع أسعار الذهب في الإمارات للاستفسار أو الاقتراح أو الإبلاغ عن خطأ في سعر أو معلومة.', 'Write to the UAE Gold Prices team with a question, a suggestion, or a mistake in a price or a guide.'),
      h1: t('اتصل بنا', 'Contact us'), hero: `<p class="lead">${t('البريد', 'Email')}: <b>${MAIL}</b></p>`,
      body: text([[t('ليصلك رد أسرع', 'To get a faster answer'), list(t(['للأخطاء: رابط الصفحة والعيار والوقت، ولقطة شاشة إن أمكن.', 'لفرق السعر عن المحل: سعر الغرام الذي ذكره المحل، ومصنعيته منفصلة.', 'لا ترسل بيانات بطاقة أو كلمات مرور أو صور هويتك.'], ['For mistakes: the page link, the karat, the time, and a screenshot if you can.', 'For a gap with a shop’s price: the gram price it quoted, with its making charge separate.', 'Do not send card details, passwords or photos of your ID.'])) + `<p>${t('لا نبيع الذهب ولا نشتريه ولا نقيّم القطع. لتقييم قطعة راجع محلاً مرخصاً.', 'We do not buy, sell or value gold. For a valuation, visit a licensed shop.')}</p>`]])
    });

    add(L, 'privacy', t('الخصوصية', 'Privacy'), {
      title: t('سياسة الخصوصية: موقع أسعار الذهب في الإمارات', 'Privacy Policy: UAE Gold Prices'),
      desc: t('ما الذي يحفظه موقع أسعار الذهب في الإمارات على جهازك، وكيف تعمل إعلانات Google والتحليلات، وكيف توقفها.', 'What UAE Gold Prices stores on your device, how Google ads and analytics work here, and how to turn them off.'),
      h1: t('سياسة الخصوصية', 'Privacy policy'), hero: `<p class="lead">${t('آخر تحديث: 27 ديسمبر 2026', 'Last updated: 27 December 2026')}</p>`,
      body: text([
        [t('ما نجمعه', 'What we collect'), `<p>${t('لا نطلب تسجيلاً ولا أسماء ولا أرقام هواتف. الأرقام التي تكتبها في الحاسبات تُحسب داخل متصفحك ولا تصلنا.', 'We ask for no account, name or phone number. The numbers you type into the calculators are worked out in your browser and never reach us.')}</p>`],
        [t('ما يُحفظ على جهازك', 'What stays on your device'), `<p>${t('تنبيهات السعر ومحفظة الذهب محفوظة في هذا المتصفح وحده دون تشفير، ويراها من يستخدم الجهاز نفسه. احذفها من صفحتها أو بمسح بيانات الموقع. إشعارات المتصفح لا تعمل إلا بإذنك.', 'Price alerts and your gold list are kept in this browser only, unencrypted, and anyone using the same device can see them. Delete them on their page or by clearing site data. Browser notifications work only with your permission.')}</p>`],
        [t('الإعلانات', 'Advertising'), `<p>${t('نعرض إعلانات Google AdSense. تستخدم Google وشركاؤها ملفات تعريف الارتباط لعرض إعلانات حسب زياراتك لهذا الموقع وغيره. يمكنك إيقاف التخصيص من <a href="https://adssettings.google.com/" rel="noopener">إعدادات الإعلانات</a>، أو قراءة <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">كيف تستخدم Google البيانات</a>.', 'We show Google AdSense ads. Google and its partners use cookies to show ads based on your visits to this and other sites. You can turn personalisation off in <a href="https://adssettings.google.com/" rel="noopener">Ads Settings</a> or read <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how Google uses data</a>.')}</p>`],
        [t('التحليلات', 'Analytics'), `<p>${t('لا يعمل Google Analytics إلا إذا وافقت في الشريط الذي يظهر أول مرة. ويمكنك تغيير اختيارك من رابط «إعدادات التحليلات» أسفل الصفحة.', 'Google Analytics runs only if you agree in the bar shown on your first visit. Change your choice with the “Analytics settings” link at the bottom of the page.')}</p>`],
        [t('خدمات أخرى', 'Other services'), `<p>${t('نستضيف الموقع على Cloudflare، وقد تسجل بيانات تقنية مثل عنوان IP للحماية. ونقرأ الأسعار من Swissquote وdubaicityofgold.com، ونحفظ الأسعار وحدها، لا بيانات الزوار، في Supabase.', 'The site is hosted on Cloudflare, which may log technical data such as your IP address for security. We read prices from Swissquote and dubaicityofgold.com, and store prices, not visitor data, in Supabase.')}</p><p>${t('الموقع غير موجه لمن هم دون 13 سنة. للأسئلة', 'The site is not aimed at children under 13. Questions')}: ${MAIL}</p>`]])
    });

    add(L, 'terms', t('الشروط', 'Terms'), {
      title: t('شروط استخدام موقع أسعار الذهب في الإمارات', 'Terms of Use: UAE Gold Prices'),
      desc: t('شروط استخدام الموقع: الأسعار والأدلة للاطلاع وليست نصيحة، وحدود الدقة، والإعلانات، وحقوق النشر.', 'Terms for using the site: prices and guides are information, not advice; limits of accuracy; advertising; and copyright.'),
      h1: t('شروط الاستخدام', 'Terms of use'), hero: `<p class="lead">${t('آخر تحديث: 27 ديسمبر 2026. باستخدام الموقع فأنت توافق عليها.', 'Last updated: 27 December 2026. By using the site you accept them.')}</p>`,
      body: text([
        [t('للاطلاع فقط', 'Information only'), `<p>${t('الأسعار والحاسبات والأدلة معلومات عامة، وليست نصيحة مالية أو ضريبية أو قانونية. راجع مصدراً رسمياً أو مختصاً قبل قرار مهم.', 'Prices, calculators and guides are general information, not financial, tax or legal advice. Check an official source or a professional before an important decision.')}</p>`],
        [t('الدقة', 'Accuracy'), `<p>${t('نأخذ الأسعار من جهات أخرى، وقد تتأخر أو تتوقف أو تخطئ. السعر المعتمد هو ما يكتبه المحل في فاتورتك. نجتهد في الدقة ولا نضمن خلو الموقع من الأخطاء.', 'Prices come from third parties and can be late, unavailable or wrong. The price that counts is the one on your invoice. We work to be accurate but do not guarantee the site is free of errors.')}</p>`],
        [t('الإعلانات والروابط', 'Ads and links'), `<p>${t('ظهور إعلان أو رابط لا يعني أننا نوصي به، ولسنا مسؤولين عن محتوى المواقع الأخرى.', 'An ad or a link is not a recommendation, and we are not responsible for other sites’ content.')}</p>`],
        [t('حقوق النشر والمسؤولية', 'Copyright and liability'), `<p>${t('يجوز اقتباس مقتطف قصير مع رابط للصفحة، ولا يجوز نسخ صفحات كاملة. وبالقدر الذي يسمح به القانون لا نتحمل خسارة ناتجة عن الاعتماد على الموقع. للاستفسار', 'You may quote a short extract with a link; please do not copy whole pages. As far as the law allows, we are not liable for losses from relying on the site. Questions')}: ${MAIL}</p>`]])
    });

    const src = `${SITE}/widget/${L === 'en' ? '?lang=en' : ''}`;
    add(L, 'embed', t('أضف السعر لموقعك', 'Embed the price'), {
      title: t('أضف سعر الذهب في الإمارات إلى موقعك مجاناً', 'Free UAE Gold Price Widget for Your Website'),
      desc: t('انسخ كوداً واحداً ليظهر سعر الذهب في الإمارات لعيار 24 و22 و21 و18 على موقعك، ويتحدث وحده. مجاناً وبدون تسجيل.', 'Copy one snippet to show the UAE gold price for 24K, 22K, 21K and 18K on your site. It updates itself. Free, no sign-up.'),
      h1: t('أضف سعر الذهب إلى موقعك', 'Put the UAE gold price on your site'), hero: `<p class="lead">${t('كود واحد يعرض سعر محلات دبي لأربعة عيارات ويتحدث وحده.', 'One snippet that shows the Dubai shop price for four karats and keeps itself current.')}</p>`,
      body: sec(t('المعاينة', 'Preview'), `<iframe src="/widget/${L === 'en' ? '?lang=en' : ''}" title="${t('سعر الذهب في الإمارات', 'UAE gold price')}" loading="lazy" style="width:100%;max-width:440px;height:230px;border:0"></iframe>`)
        + sec(t('الكود', 'The code'), `<div class="form"><label class="full">${t('انسخه في صفحتك', 'Paste it into your page')}<textarea id="emb" rows="5" readonly dir="ltr">${`<iframe src="${src}" width="100%" height="230" style="max-width:440px;border:0" loading="lazy" title="${t('سعر الذهب في الإمارات', 'UAE gold price')}"></iframe>\n<p><a href="${SITE}${url(L)}">${t('سعر الذهب اليوم في الإمارات', 'Gold price in the UAE today')}</a></p>`.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</textarea></label><div><button type="button" class="btn main" data-copy="#emb">${t('انسخ الكود', 'Copy the code')}</button></div></div>`)
    });
  }

  // ── The widget other sites embed. Its old options (country, theme) are accepted and ignored: it is about the UAE. ──
  const cell = k => `<div><span>${k}K</span><b data-k="${k}">${fmt(ctx.shop ? ctx.shop[k] : ctx.g24 * k / 24)}</b></div>`;
  out.push({ lang: 'ar', slug: 'widget', raw: `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>سعر الذهب في الإمارات</title><style>*{box-sizing:border-box;margin:0}body{font:15px/1.6 system-ui,"Segoe UI",Tahoma,sans-serif;background:#3a0a1f;color:#fff6f2;padding:14px 16px}h1{font-size:16px;font-weight:600;margin-bottom:6px}div.g{display:grid;grid-template-columns:1fr 1fr;gap:0 22px}div.g>div{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #25040f;padding:7px 0}b{font-size:22px;color:#f4cb6c}p{font-size:12.5px;color:#d9b8a4;margin-top:9px}a{color:#f4cb6c}</style></head><body><h1 id="t">سعر الذهب اليوم في الإمارات (درهم للغرام)</h1><div class="g">${KS.map(cell).join('')}</div><p><span id="n">سعر محلات دبي قبل المصنعية والضريبة.</span> <a id="l" href="${SITE}/" target="_blank" rel="noopener">أسعار الذهب في الإمارات</a></p>
<script>(function(){var en=/[?&]lang=en/.test(location.search);if(en){document.documentElement.lang='en';document.documentElement.dir='ltr';document.getElementById('t').textContent='UAE gold price today (AED per gram)';document.getElementById('n').textContent='Dubai shop price, before making charges and VAT.';var l=document.getElementById('l');l.textContent='UAE Gold Prices';l.href='${SITE}/en/';}
function load(){fetch('/api/retail').then(function(r){return r.json()}).then(function(d){if(!d.karats)return;document.querySelectorAll('[data-k]').forEach(function(e){var v=d.karats[e.getAttribute('data-k')];if(v>0)e.textContent=Number(v).toFixed(2)})}).catch(function(){})}load();setInterval(load,300000);})();</script></body></html>
`, noindex: true });

  // ── Offline and not found ──
  const plain = (title, body) => `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>${title}</title><link rel="icon" href="/favicon.ico"><style>${ctx.fonts.arabic + ctx.fonts.latin + ctx.css}</style></head><body class="page"><header class="top"><div class="wrap"><a class="logo" href="/">${MARK}<span>${NAME.ar}</span></a><a class="lang" href="/en/" lang="en">English</a></div></header><main><div class="hero"><div class="wrap">${body}</div></div></main></body></html>\n`;
  out.push({ file: '404.html', raw: plain('الصفحة غير موجودة | أسعار الذهب في الإمارات', `<h1>هذه الصفحة لم تعد موجودة</h1><p class="lead" id="saudi-only">الموقع الآن مخصص لأسعار الذهب في الإمارات فقط، فأزلنا صفحات الدول والعملات الأخرى.</p><p class="lead" id="saudi-channel" hidden>أسعار الذهب في السعودية ننشرها كل يوم على قناتنا في تيليجرام، عيار 24 و22 و21 و18 بالريال: <a href="https://t.me/uaejobsss">قناة أسعار الذهب في السعودية</a></p><script>var c=document.getElementById('saudi-channel');if(location.pathname.indexOf('/saudi/')===0){c.hidden=false;c.parentNode.insertBefore(c,document.getElementById('saudi-only'));}</script><p class="lead"><a href="/">سعر الذهب اليوم في الإمارات</a>، <a href="/gold-calculator/">حاسبة الذهب</a>، <a href="/articles/">الأدلة</a></p><p class="lead" lang="en" dir="ltr" style="margin-top:26px">This page is gone. The site now covers gold prices in the UAE only. <a href="/en/">UAE gold price today</a></p>`), noindex: true });
  out.push({ file: 'offline.html', raw: plain('لا يوجد اتصال | أسعار الذهب في الإمارات', '<h1>لا يوجد اتصال بالإنترنت</h1><p class="lead">تحقق من الشبكة ثم أعد فتح الصفحة ليظهر سعر اليوم.</p><p class="lead" lang="en" dir="ltr">You are offline. Reconnect and reload to see today’s price.</p>'), noindex: true });
  return out;
}
