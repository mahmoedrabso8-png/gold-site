// صفحة البيانات المفتوحة: ملف تاريخ سعر الذهب اليومي مع صندوق الاقتباس والترخيص.
// الأرقام (عدد الصفوف، أول وآخر يوم، عدد العملات) تُحسب من الملف نفسه وقت البناء، فلا تتعارض معه.
export function datasetPages(ctx) {
  const rows = (ctx.countryHistory && ctx.countryHistory.rows) || [];
  const n = rows.length;
  const first = n ? rows[0].day : '—';
  const last = n ? rows[n - 1].day : '—';
  const cur = n ? Object.keys(rows[0].fx).length : 0;
  const today = typeof ctx.TODAY === 'string' ? ctx.TODAY : new Date(ctx.TODAY).toISOString().slice(0, 10);
  const d = new Date(today + 'T00:00:00Z');
  const enDate = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const arDate = d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const SITE = ctx.SITE;
  const FILE = SITE + '/assets/gold-history.json';
  const PAGE = { en: SITE + '/en/gold-history-data/', ar: SITE + '/gold-history-data/' };
  const LICENSE = 'https://creativecommons.org/licenses/by/4.0/';

  const citeEn = `Maelumatii. Gold price history: daily XAU/USD gram price and same-date exchange rates [dataset]. Retrieved ${enDate}. ${FILE}. Licence: CC BY 4.0.`;
  const citeAr = `معلومتي. تاريخ سعر الذهب: سعر غرام الذهب بالأونصة العالمي وأسعار الصرف لنفس اليوم [مجموعة بيانات]. استُخرجت في ${arDate}. ${FILE}. الترخيص: CC BY 4.0.`;
  const bib = `@misc{maelumatii_gold_history,
  title        = {Gold price history: daily XAU/USD gram price and same-date exchange rates},
  author       = {{Maelumatii}},
  year         = {${last.slice(0, 4)}},
  howpublished = {\\url{${FILE}}},
  note         = {Dataset, CC BY 4.0. Rows ${first} to ${last}, updated on every site build. Retrieved ${enDate}.}
}`;

  const fieldRows = (t) => [
    ['day', 'string', t('تاريخ اللقطة بصيغة YYYY-MM-DD', 'Calendar date of the snapshot, YYYY-MM-DD')],
    ['usdGram', 'number', t('سعر غرام الذهب الخام بالدولار الأمريكي في ذلك اليوم', 'USD per gram of raw gold on that date')],
    ['fx', 'object', t(`وحدات كل عملة من ${cur} عملة مقابل دولار واحد في اليوم نفسه`, `Units of each of the ${cur} listed currencies per 1 USD on the same date`)],
    ['source / method', 'string', t('مصدر الأسعار وطريقة تجميعها، مكتوبان داخل الملف', 'Where the rates come from and how they are assembled, written inside the file')],
    ['license / licenseUrl / citation', 'string', t('الترخيص ونص الاقتباس الجاهز داخل الملف', 'The licence and a ready citation inside the file')],
    ['updated / rowCount', 'string, number', t('آخر يوم في الملف وعدد صفوفه', 'The last day in the file and how many rows it holds')],
    ['rows', 'array', t('الصفوف نفسها، من الأقدم إلى الأحدث', 'The rows themselves, oldest first')]
  ];

  const factRow = (k, v) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;
  const codeCell = s => `<td><code>${s}</code></td>`;

  const build = (lang) => {
    const en = lang === 'en';
    const t = (a, e) => (en ? e : a);
    const page = PAGE[lang];
    const body = `
<div class="hero"><h1>${t('بيانات تاريخ سعر الذهب (JSON)', 'Gold price history dataset (JSON)')}</h1>
<p class="hero-sub">${t(`صف واحد لكل يوم: سعر غرام الذهب الخام بالدولار، وأسعار الصرف لنفس اليوم مقابل ${cur} عملة.`, `One row per day: the XAU/USD gram price and same-date exchange rates for ${cur} currencies.`)}</p></div>

<section class="card-section" id="file">
<h2>${t('الملف', 'The file')}</h2>
<p>${t('الرابط المباشر:', 'Direct file:')} <a href="/assets/gold-history.json">/assets/gold-history.json</a> <span class="note">${t('JSON، ويُعاد بناؤه مع كل عملية بناء للموقع.', 'JSON, rebuilt on every site build.')}</span></p>
<table class="data-table">
<tbody>
${factRow(t('الصفوف', 'Rows'), n)}
${factRow(t('أول يوم', 'First day'), first)}
${factRow(t('آخر يوم', 'Last day'), last)}
${factRow(t('عملات في كل صف', 'Currencies per row'), cur)}
${factRow(t('الترخيص', 'Licence'), `<a href="${LICENSE}" rel="noopener">CC BY 4.0</a>`)}
</tbody></table>
</section>

<section class="card-section" id="fields">
<h2>${t('الحقول', 'Fields')}</h2>
<div class="table-wrap"><table class="data-table">
<thead><tr><th>${t('الحقل', 'Field')}</th><th>${t('النوع', 'Type')}</th><th>${t('المعنى', 'Meaning')}</th></tr></thead>
<tbody>${fieldRows(t).map(([f, ty, m]) => `<tr>${codeCell(f)}<td>${ty}</td><td>${m}</td></tr>`).join('')}</tbody>
</table></div>
</section>

<section class="card-section" id="limits">
<h2>${t('ما هي هذه الأرقام وما ليست عليه', 'What these numbers are, and what they are not')}</h2>
<div class="prose">
<p>${t('لقطة واحدة لكل تاريخ، مأخوذة من أسعار الذهب اليومية وأسعار الصرف لنفس اليوم من واجهة بيانات صرف عامة. الصفوف متتالية من الأقدم إلى الأحدث، والصف الأخير هو أحدث لقطة يومية كانت متاحة وقت البناء.', 'One snapshot per date, taken from the daily gold rate and the same-date exchange rates of a public exchange-rate API. Rows run oldest to newest, and the last row is the newest daily snapshot available at build time.')}</p>
<p>${t('السعر مرجعي للذهب الخام: لا يشمل المصنعية ولا ضريبة القيمة المضافة ولا علاوة التاجر ولا الفحص، وليس سعر بيع في متجر. سعر الصرف هو سعر اليوم نفسه من المصدر وليس سعراً لحظياً. الملف ليس سعر تسوية ولا سعر تداول، ويُقدَّم دون أي ضمان؛ تحقق من مصدرك قبل الاعتماد عليه في أي مبلغ.', 'The price is indicative raw gold: it carries no making charge, VAT, dealer premium or assay, and it is not a shop price. The FX rate is the same-date rate from that source, not an intraday tick. The file is not a settlement or trading price and comes with no warranty; check your own source before relying on it for any amount.')}</p>
<p>${t('السعر الحيّ أعلى صفحات الأسعار يأتي من مصدر لحظي مختلف، لذلك قد يختلف عن آخر صف هنا. جدول الـ30 يوماً في صفحات الدول يقرأ من هذا الملف نفسه.', 'The live price at the top of the market pages comes from a different intraday source, so it can differ from the last row here. The 30-day table on the country pages reads from this same file.')}</p>
</div>
</section>

<section class="card-section" id="licence">
<h2>${t('الترخيص والاستخدام', 'Licence and use')}</h2>
<div class="prose">
<p>${t(`الملف المجمّع منشور بترخيص <a href="${LICENSE}" rel="noopener">CC BY 4.0</a>: يمكنك نسخه وإعادة نشره وتعديله واستخدامه تجارياً، بشرط ذكر المصدر برابط إلى هذه الصفحة أو إلى الترخيص، وبيان ما إذا أجريت تغييراً. سطر نسبة مقترح:`, `The compiled file is published under <a href="${LICENSE}" rel="noopener">CC BY 4.0</a>: you may copy, redistribute, adapt and use it commercially if you give appropriate credit with a link to this page or the licence, and say whether you changed it. Suggested credit line:`)}</p>
<p><code>${t('البيانات: معلومتي (maelumatii.com)، CC BY 4.0', 'Data: Maelumatii (maelumatii.com), CC BY 4.0')}</code></p>
<p>${t('أسعار الصرف الأصلية من <a href="https://github.com/fawazahmed0/exchange-api/" rel="noopener">fawazahmed0/exchange-api</a> المنشورة بترخيص CC0 1.0 (ملك عام).', 'The underlying exchange rates come from <a href="https://github.com/fawazahmed0/exchange-api/" rel="noopener">fawazahmed0/exchange-api</a>, published under CC0 1.0 (public domain).')}</p>
</div>
</section>

<section class="card-section" id="cite">
<h2>${t('الاقتباس', 'Cite this dataset')}</h2>
<p class="note">${t('انسخ النص كما هو، أو استخدم صيغة BibTeX.', 'Copy the text as it stands, or use the BibTeX entry.')}</p>
<div class="cite-box">
<label for="cite-plain">${t('اقتباس نصي', 'Plain text')}</label>
<textarea id="cite-plain" readonly rows="3"${en ? '' : ' dir="rtl"'}>${en ? citeEn : citeAr}</textarea>
<button type="button" class="btn" data-copy="#cite-plain">${t('انسخ', 'Copy')}</button>
<label for="cite-bibtex">BibTeX</label>
<textarea id="cite-bibtex" readonly rows="9">${bib.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</textarea>
<button type="button" class="btn" data-copy="#cite-bibtex">${t('انسخ', 'Copy')}</button>
</div>
</section>

<section class="card-section" id="faq">
<h2>${t('أسئلة سريعة', 'Quick answers')}</h2>
<div class="prose">
<h3>${t('هل يمكن استخدام الملف تجارياً؟', 'Can I use the file commercially?')}</h3>
<p>${t('نعم، بترخيص CC BY 4.0 مع ذكر المصدر وبيان التغييرات. الترخيص لا يمنحك أي ضمان على دقة الأرقام.', 'Yes, under CC BY 4.0 with credit and a note of any changes. The licence gives you no warranty on the accuracy of the numbers.')}</p>
<h3>${t('لماذا يختلف آخر صف عن السعر الحيّ؟', 'Why does the last row differ from the live price?')}</h3>
<p>${t('الصف لقطة يومية واحدة، والسعر الحيّ اقتباس لحظي من مصدر آخر. الفرق الطبيعي بضع دقائق من حركة السوق أو فرق بين المصدرين.', 'A row is one daily snapshot; the live price is an intraday quote from another source. The difference is normally a few minutes of market movement or a gap between the two sources.')}</p>
<p>${en ? '<a href="/en/gold-price-history-timeline/">Gold price history timeline</a> · <a href="/en/gold-calculator/">Gold calculator</a>' : '<a href="/gold-21k/">سعر الذهب عيار 21</a> · <a href="/gold-calculator/">حاسبة الذهب</a>'}</p>
</div>
</section>`;

    return {
      lang, slug: 'gold-history-data', alt: true, body,
      title: en
        ? 'Gold Price History Dataset (JSON): Daily XAU Gram Price and FX | Maelumatii'
        : 'بيانات تاريخ سعر الذهب (JSON): سعر الغرام وأسعار الصرف يومياً | معلوماتي',
      desc: en
        ? `A free daily dataset: the XAU/USD gram price with same-date exchange rates for ${cur} currencies, as JSON under CC BY 4.0, with the fields, the limits and a ready citation.`
        : `مجموعة بيانات مجانية: سعر غرام الذهب بالدولار مع أسعار الصرف لنفس اليوم مقابل ${cur} عملة، بصيغة JSON وبترخيص CC BY 4.0، مع الحقول والحدود ونص اقتباس جاهز.`,
      crumbs: [[en ? 'Gold history data' : 'بيانات تاريخ الذهب', page]],
      faq: [
        [en ? 'Can I use the file commercially?' : 'هل يمكن استخدام الملف تجارياً؟',
          en ? 'Yes, under CC BY 4.0 with credit and a note of any changes. The licence gives you no warranty on the accuracy of the numbers.' : 'نعم، بترخيص CC BY 4.0 مع ذكر المصدر وبيان التغييرات. الترخيص لا يمنحك أي ضمان على دقة الأرقام.'],
        [en ? 'Why does the last row differ from the live price?' : 'لماذا يختلف آخر صف عن السعر الحيّ؟',
          en ? 'A row is one daily snapshot; the live price is an intraday quote from another source. The difference is normally a few minutes of market movement or a gap between the two sources.' : 'الصف لقطة يومية واحدة، والسعر الحيّ اقتباس لحظي من مصدر آخر. الفرق الطبيعي بضع دقائق من حركة السوق أو فرق بين المصدرين.']
      ],
      schema: [{
        '@context': 'https://schema.org', '@type': 'Dataset',
        name: en ? 'Gold price history: daily XAU/USD gram price and same-date exchange rates' : 'تاريخ سعر الذهب: سعر الغرام بالدولار وأسعار الصرف لنفس اليوم',
        description: en ? `One row per day from ${first} to ${last}: the USD price of one gram of raw gold and the same-date exchange rate for ${cur} currencies.` : `صف واحد لكل يوم من ${first} إلى ${last}: سعر غرام الذهب الخام بالدولار وسعر الصرف لنفس اليوم مقابل ${cur} عملة.`,
        url: page, inLanguage: lang, isAccessibleForFree: true, license: LICENSE,
        creator: { '@type': 'Organization', name: 'Maelumatii', url: SITE + '/' },
        temporalCoverage: `${first}/${last}`,
        keywords: ['gold price', 'XAU', 'exchange rates', 'gold history', 'JSON'],
        distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: FILE }]
      }]
    };
  };

  return [build('ar'), build('en')];
}
