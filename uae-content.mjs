// Two UAE pages, Arabic and English: gold coins (8 g pound, pavan, sovereign) and the gold price by emirate.
// Every price is a live cell built by content.mjs. Place facts were checked on the day in CHECKED, on the pages
// listed under "Sources" at the end of each page.
const CHECKED = { ar: '22 ديسمبر 2026', en: '22 December 2026' };
const a = (u, t) => `<a href="${u}" rel="noopener">${t}</a>`;
const list = items => `<ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>`;

export function uaePages(ctx, h) {
  const { P, url, updated } = ctx;
  const { hero, errBox, retailCell, coinTable, tillTable, karatCards, dayMove, liveDesc, links, share, fresh, KS } = h;
  const refresh = en => `<p class="note">${en ? 'Updated' : 'آخر تحديث'}: ${updated(en ? 'en' : 'ar')} · <button class="btn-sm" id="refresh" type="button">↻ ${en ? 'Refresh' : 'تحديث'}</button></p>`;
  const src = (en, items) => `<section class="card-section"><h2>${en ? 'Sources' : 'المصادر'}</h2><div class="prose"><p>${en ? `Checked on ${CHECKED.en}.` : `راجعناها يوم ${CHECKED.ar}.`}</p>${list(items)}</div></section>`;
  const COINS = [
    [8, 21, 'جنيه ذهب 8 غرام، عيار 21', 'Gold pound, 8 g 21K'], [4, 21, 'نصف جنيه 4 غرام، عيار 21', 'Half pound, 4 g 21K'], [2, 21, 'ربع جنيه 2 غرام، عيار 21', 'Quarter pound, 2 g 21K'],
    [8, 22, 'عملة 8 غرام، عيار 22 (بافان)', '8 g coin, 22K (1 pavan)'], [7.98, 22, 'جنيه إنجليزي (سوفرين) 7.98 غرام، عيار 22', 'British sovereign, 7.98 g 22K'], [3.99, 22, 'نصف جنيه إنجليزي 3.99 غرام، عيار 22', 'Half sovereign, 3.99 g 22K']];
  const PURE = [1, 2, 4, 5, 8, 10, 20];
  const out = [];
  for (const L of ['ar', 'en']) {
    const en = L === 'en', b = en ? '/en/' : '/';
    const shop = (k, w, o) => fresh ? retailCell(k, w, o) : P(k, w, o);
    // ── Coins ──
    out.push({ lang: L, slug: 'gold-coin-price', alt: true, fixed: true,
      crumbs: [[en ? 'Gold coin price' : 'سعر الجنيه الذهب', url(L, 'gold-coin-price')]],
      title: en ? '8 Gram Gold Coin Price in UAE Today: Pavan & Sovereign' : 'سعر الجنيه الذهب اليوم في الإمارات: 8 غرام عيار 21 و22',
      ...liveDesc(L,
        en ? 'Gold coin price in the UAE, {d}: 8 g 22K coin (1 pavan) AED {s22x8}, 8 g 21K pound AED {s21x8} at the Dubai rate, before premium and VAT.'
          : 'سعر الجنيه الذهب في الإمارات {d}: جنيه 8 غرام عيار 21 بـ {s21x8} درهم بسعر محلات دبي، وعيار 22 بـ {s22x8} درهم، قبل العلاوة وضريبة 5%.',
        en ? 'Gold coin price in the UAE, {d}: 8 g 22K coin (1 pavan) AED {r22x8}, 8 g 21K pound AED {r21x8} raw value, before premium and VAT.'
          : 'سعر الجنيه الذهب في الإمارات {d}: قيمة جنيه 8 غرام عيار 21 الخام {r21x8} درهم، وعيار 22 {r22x8} درهم، قبل العلاوة والضريبة.',
        en ? 'Price of 8 gram gold coins, the pavan and the British sovereign in the UAE in AED, with weight, purity and VAT.' : 'سعر الجنيه الذهب 8 غرام والبافان والجنيه الإنجليزي في الإمارات بالدرهم، مع الوزن والعيار والضريبة.'),
      body: `${hero(en ? 'Gold Coin Price in the UAE Today' : 'سعر الجنيه الذهب اليوم في الإمارات', en ? `An 8 g 22K coin is worth ${shop(22, 8)} AED and an 8 g 21K pound ${shop(21, 8)} AED before premium and VAT.` : `جنيه الذهب 8 غرام عيار 21 يساوي ${shop(21, 8)} درهم، وعيار 22 يساوي ${shop(22, 8)} درهم، قبل علاوة المحل والضريبة.`, L)}
${errBox}
<section class="card-section"><h2>${en ? 'Gold pound, pavan and sovereign' : 'أسعار الجنيه الذهب والنصف والربع والجنيه الإنجليزي'}</h2>${coinTable(L, COINS, true)}
<p class="note">${en ? 'AED. The Dubai rate column is the gram price published by the Dubai Jewellery Group (DGJG) times the coin’s weight. Shops add their own premium.' : 'بالدرهم. عمود محلات دبي هو سعر الغرام المعلن من مجموعة دبي للذهب والمجوهرات (DGJG) مضروباً في وزن العملة. يضيف المحل علاوته فوق ذلك.'}</p>${refresh(en)}</section>
<section class="card-section"><h2>${en ? '24K gold coins by weight' : 'أسعار العملات الذهبية عيار 24 حسب الوزن'}</h2>${coinTable(L, PURE.map(w => [w, 24, `عملة ${w} غرام، عيار 24`, `${w} g coin, 24K`]))}
<p class="note">${en ? 'Coins of at least 99% purity in a form traded on global bullion markets can be zero-rated for VAT.' : 'العملات بنقاء 99% فأكثر وبشكل متداول في أسواق السبائك العالمية يمكن أن تخضع لنسبة ضريبة صفر.'}</p></section>
<section class="card-section"><h2>${en ? 'How a coin is priced in a UAE shop' : 'كيف يُحسب سعر الجنيه الذهب في المحل؟'}</h2><div class="prose">
${en ? `<ol><li><strong>Gold value:</strong> weight × the gram price of its karat. For the 8 g 22K coin that is 8 × ${shop(22, 1)} = <strong>${shop(22, 8)} AED</strong>.</li><li><strong>Premium:</strong> what the shop adds for minting and margin. It differs by coin and shop, so ask for it as a separate figure.</li><li><strong>VAT:</strong> 21K and 22K coins are below 99% purity, so 5% VAT is added. On the gold value alone that brings the 8 g 22K coin to <strong>${shop(22, 8, { pct: 5 })} AED</strong>.</li></ol>`
        : `<ol><li><strong>قيمة الذهب:</strong> الوزن × سعر غرام العيار. لجنيه 8 غرام عيار 21: 8 × ${shop(21, 1)} = <strong>${shop(21, 8)} درهم</strong>.</li><li><strong>العلاوة:</strong> ما يضيفه المحل مقابل السكّ وهامشه. تختلف حسب العملة والمحل، فاطلبها رقماً منفصلاً.</li><li><strong>الضريبة:</strong> عملات عيار 21 و22 نقاؤها أقل من 99%، فتُضاف ضريبة 5%. وعلى قيمة الذهب وحدها يصل جنيه 8 غرام عيار 21 إلى <strong>${shop(21, 8, { pct: 5 })} درهم</strong>.</li></ol>`}</div></section>
<section class="card-section"><h2>${en ? 'Which coin is which' : 'الفرق بين الجنيه الذهب والبافان والجنيه الإنجليزي'}</h2><div class="prose">
${en ? list(['<strong>Gold pound:</strong> 8 g of 21K gold, the coin most Arab buyers mean. Halves weigh 4 g and quarters 2 g.', '<strong>Pavan (sovereign in South India):</strong> 8 g of gold. Buyers from Kerala and Tamil Nadu use it as a unit of weight, usually in 22K.', '<strong>British sovereign:</strong> 7.98 g at 916.7 fineness, about 7.32 g of pure gold. The Royal Mint has kept the same standard for two centuries.', '<strong>24K coins:</strong> sold by weight from 1 g up. Their price per gram is the 24K rate plus the shop’s premium.'])
        : list(['<strong>الجنيه الذهب:</strong> 8 غرام من عيار 21، وهو المقصود غالباً عند المشترين العرب. النصف 4 غرام والربع 2 غرام.', '<strong>البافان:</strong> 8 غرام من الذهب، وحدة يستخدمها مشترو جنوب الهند، وغالباً من عيار 22.', '<strong>الجنيه الإنجليزي (سوفرين):</strong> 7.98 غرام بنقاء 916.7، أي نحو 7.32 غرام ذهب خالص، وهو ثابت على هذه المواصفات منذ قرنين.', '<strong>عملات عيار 24:</strong> تُباع بالوزن من 1 غرام فأكثر، وسعر غرامها هو سعر عيار 24 مع علاوة المحل.'])}</div></section>
<section class="card-section"><h2>${en ? 'Coin or bar for saving?' : 'الجنيه الذهب أم السبيكة للادخار؟'}</h2><div class="prose">
<p>${en ? `The 5% VAT is the main difference. On an 8 g 22K coin it is about ${shop(22, 0.4)} AED that you do not get back when you sell, while a sealed 24K bar can be zero-rated. A coin makes more sense as a gift or when you plan to keep it as jewellery. Compare the <a href="/en/gold-bars/">gold bar prices</a> before you decide.`
        : `الفرق الأساسي هو ضريبة 5%. على جنيه 8 غرام عيار 21 تساوي نحو ${shop(21, 0.4)} درهم لا تستردها عند البيع، بينما يمكن أن تخضع سبيكة عيار 24 المغلّفة لنسبة صفر. الجنيه أنسب للهدايا أو لمن يلبسه مع المجوهرات. قارن مع <a href="/gold-bars/">أسعار السبائك</a> قبل القرار.`}</p>
<p>${en ? `When you sell, the shop pays for the metal: about ${P(22, 8)} AED raw value for the 8 g 22K coin, less its margin. See <a href="/en/used-gold-price/">used gold prices</a>.` : `عند البيع يدفع المحل قيمة المعدن: نحو ${P(21, 8)} درهم قيمة خام لجنيه 8 غرام عيار 21، مخصوماً منها هامشه. راجع <a href="/used-gold-price/">سعر الذهب المستعمل</a>.`}</p></div></section>
${src(en, en ? [`Sovereign weight and fineness: ${a('https://lifestyle.royalmint.com/sovereign/weight', 'The Royal Mint')}`, `VAT on investment-grade precious metals: ${a('https://mof.gov.ae/vat', 'UAE Ministry of Finance')}`, `Gram prices: ${a('https://dubaicityofgold.com/', 'Dubai City of Gold (DGJG)')}`] : [`وزن الجنيه الإنجليزي ونقاؤه: ${a('https://lifestyle.royalmint.com/sovereign/weight', 'دار السك الملكية البريطانية')}`, `ضريبة المعادن الاستثمارية: ${a('https://mof.gov.ae/vat', 'وزارة المالية الإماراتية')}`, `أسعار الغرام: ${a('https://dubaicityofgold.com/', 'دبي مدينة الذهب (DGJG)')}`])}
${share(L, 'gold-coin-price', en ? 'Gold coin price in the UAE today' : 'سعر الجنيه الذهب اليوم في الإمارات')}
${links(L, 'gold-coin-price')}`,
      faq: en ? [
        ['How much is 1 pavan of gold in the UAE today?', 'One pavan is 8 grams. The table shows the live price of 8 g of 22K at the Dubai rate and its raw value. Shops add a premium and 5% VAT.'],
        ['Is there VAT on gold coins in the UAE?', '21K and 22K coins are below 99% purity, so 5% VAT applies. A 24K coin of at least 99% purity in a form traded on bullion markets can be zero-rated; check the invoice.'],
        ['How much gold is in a sovereign?', 'A British sovereign weighs 7.98 g at 22K, which is about 7.32 g of pure gold.'],
        ['Is an 8 gram coin cheaper than 8 grams of jewellery?', 'Usually yes, because a coin carries a smaller charge than the making charge on jewellery. Compare the final price per gram on both quotes.']
      ] : [
        ['كم سعر الجنيه الذهب في الإمارات اليوم؟', 'يعرض الجدول الأول سعر جنيه 8 غرام عيار 21 محدَّثاً بسعر محلات دبي وقيمته الخام. يضيف المحل علاوة، وتُضاف ضريبة 5%.'],
        ['كم وزن الجنيه الذهب؟', 'الجنيه الذهب المنتشر عند المشترين العرب وزنه 8 غرام من عيار 21. نصف الجنيه 4 غرام والربع 2 غرام. أما الجنيه الإنجليزي فوزنه 7.98 غرام من عيار 22.'],
        ['هل على الجنيه الذهب ضريبة في الإمارات؟', 'نعم، 5% على عملات عيار 21 و22 لأن نقاءها أقل من 99%. عملة عيار 24 بنقاء 99% فأكثر ومتداولة في أسواق السبائك يمكن أن تخضع لنسبة صفر، فراجع الفاتورة.'],
        ['ما هو البافان في الذهب؟', 'وحدة وزن تساوي 8 غرام، يستخدمها مشترو جنوب الهند، وغالباً يقصدون بها ذهباً من عيار 22.']
      ] });

    // ── Price by emirate ──
    const E = en ? [
      ['dubai', 'Dubai: Deira Gold Souk', ['In Al Ras, Deira, about five minutes on foot from Al Ras station on the Green Line.', 'More than 300 shops, so it is the easiest place to compare making charges the same day.', 'Most shops open around 10:00 and close around 22:00. Some close in the early afternoon, and many start later on Fridays.']],
      ['abu-dhabi', 'Abu Dhabi: Madinat Zayed Gold Centre', ['Inside the Madinat Zayed Shopping & Gold Centre on Sultan bin Zayed the First Street, Al Danah.', 'Over 100 gold and jewellery shops under one roof, air-conditioned.', 'The Gold Centre usually opens from 9:00 to about 22:30, later from Friday to Sunday.']],
      ['sharjah', 'Sharjah: Central Souq and Rolla', ['The Central Souq (Blue Souq) on King Faisal Street, by Khalid Lagoon, opened in 1978. Its gold shops are on the ground floor.', 'Gold is also sold at the Gold Centre and in the Rolla gold market.', 'Each shop keeps its own hours; many close for a few hours in the afternoon.']],
      ['ajman', 'Ajman: Gold Souq', ['On Sheikh Humaid bin Rashid Al Nuaimi Street in Al Nakheel, a short walk from the traditional souq.', 'A modern souq in a busy shopping district, with the same karats and the same daily rate as a reference.']],
      ['rak', 'Ras Al Khaimah', ['Gold shops are in the old market, the Kuwaiti Souq and the malls.']]
    ] : [
      ['dubai', 'دبي: سوق الذهب في ديرة', ['في منطقة الراس بديرة، على بعد نحو خمس دقائق مشياً من محطة مترو الراس على الخط الأخضر.', 'يضم أكثر من 300 محل، لذلك هو أسهل مكان لمقارنة المصنعية بين أكثر من محل في اليوم نفسه.', 'تفتح معظم المحلات نحو 10 صباحاً وتغلق نحو 10 مساءً. بعضها يغلق بعد الظهر، وكثير منها يبدأ متأخراً يوم الجمعة.']],
      ['abu-dhabi', 'أبوظبي: مركز الذهب في مدينة زايد', ['داخل مركز مدينة زايد للتسوق والذهب، شارع سلطان بن زايد الأول، منطقة الدانة.', 'أكثر من 100 محل ذهب ومجوهرات في مبنى واحد مكيّف.', 'يفتح مركز الذهب عادةً من 9 صباحاً حتى نحو 10:30 مساءً، ويمتد أكثر من الجمعة إلى الأحد.']],
      ['sharjah', 'الشارقة: السوق المركزي وسوق الرولة', ['السوق المركزي (السوق الأزرق) على شارع الملك فيصل قرب بحيرة خالد، افتُتح عام 1978، ومحلات الذهب في الطابق الأرضي.', 'يُباع الذهب أيضاً في مركز الذهب وسوق ذهب الرولة.', 'لكل محل مواعيده، وكثير منها يغلق ساعات بعد الظهر.']],
      ['ajman', 'عجمان: سوق الذهب', ['في شارع الشيخ حميد بن راشد النعيمي بمنطقة النخيل، قريب من السوق التقليدي.', 'سوق حديث في منطقة تجارية نشطة، وبالعيارات نفسها والسعر اليومي نفسه كمرجع.']],
      ['rak', 'رأس الخيمة', ['محلات الذهب في السوق القديم والسوق الكويتي والمراكز التجارية.']]
    ];
    out.push({ lang: L, slug: 'uae-gold-markets', alt: true, fixed: true,
      crumbs: [[en ? 'Gold rate by emirate' : 'سعر الذهب حسب الإمارة', url(L, 'uae-gold-markets')]],
      title: en ? 'Gold Rate Today in Abu Dhabi, Sharjah, Dubai & Ajman' : 'سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان',
      ...liveDesc(L,
        en ? 'Gold rate in Abu Dhabi, Sharjah, Dubai and Ajman, {d}: 24K AED {s24}, 22K {s22}, 21K {s21}, 18K {s18} per gram, and each gold souk.'
          : 'سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان {d}: عيار 24 بـ {s24} درهم، عيار 22 بـ {s22}، عيار 21 بـ {s21}، عيار 18 بـ {s18}، وسوق الذهب في كل إمارة.',
        en ? 'Gold rate in Abu Dhabi, Sharjah, Dubai and Ajman, {d}: raw 24K AED {r24}, 22K {r22}, 21K {r21} per gram, and each gold souk.'
          : 'سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان {d}: الخام عيار 24 بـ {r24} درهم، عيار 22 بـ {r22}، عيار 21 بـ {r21}، وسوق الذهب في كل إمارة.',
        en ? 'Gold rate per gram in Abu Dhabi, Sharjah, Dubai and Ajman, why it is the same everywhere, and where to buy.' : 'سعر غرام الذهب في أبوظبي والشارقة ودبي وعجمان، ولماذا هو واحد، وأين تشتري.'),
      body: `${hero(en ? 'Gold Rate Today in Abu Dhabi, Sharjah, Dubai and Ajman' : 'سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان', dayMove(L, en ? 22 : 21) || (en ? 'One reference price for every emirate, in AED per gram' : 'سعر مرجعي واحد لكل الإمارات، بالدرهم للغرام'), L)}
${errBox}${karatCards(L)}
<section class="card-section"><h2>${en ? 'Is gold cheaper in Sharjah or Abu Dhabi than in Dubai?' : 'هل الذهب في الشارقة أو أبوظبي أرخص من دبي؟'}</h2><div class="prose">
<p>${en ? 'The gold itself costs the same. The price above is the daily rate published by the Dubai Jewellery Group (DGJG), and UAE newspapers quote it as the country’s gold rate. It follows the world price, and the dirham is pegged to the dollar, so no emirate has a cheaper gram.' : 'الذهب نفسه بالسعر ذاته. السعر أعلاه هو السعر اليومي الذي تنشره مجموعة دبي للذهب والمجوهرات (DGJG)، وتنشره الصحف الإماراتية سعراً للذهب في الدولة. وهو يتبع السعر العالمي والدرهم مربوط بالدولار، فلا توجد إمارة غرامها أرخص.'}</p>
<p>${en ? `What changes is the making charge. A shop that charges 5 AED less per gram saves you <strong>105 AED</strong> on a 20 g piece with VAT, whichever emirate it is in. Bargaining over the making charge is normal in the gold souks.` : `الذي يختلف هو المصنعية. محل مصنعيته أقل بـ5 دراهم للغرام يوفر لك <strong>105 دراهم</strong> على قطعة 20 غرام مع الضريبة، في أي إمارة كان. والتفاوض على المصنعية أمر معتاد في أسواق الذهب.`}</p></div></section>
<section class="card-section"><h2>${en ? 'Price per gram with making charges and VAT' : 'سعر الغرام بالمصنعية والضريبة في كل الإمارات'}</h2>${tillTable(L)}</section>
<section class="card-section"><h2>${en ? 'Where to buy gold in each emirate' : 'أسواق الذهب في كل إمارة'}</h2><div class="prose">
${E.map(([id, t, xs]) => `<h3 id="${id}">${t}</h3>${list(xs)}`).join('\n')}
<p class="note">${en ? 'Opening hours are typical, not guaranteed. They change in Ramadan and on public holidays, so call the shop first.' : 'المواعيد معتادة وليست مضمونة، وتتغير في رمضان والعطلات الرسمية، فاتصل بالمحل أولاً.'}</p></div></section>
<section class="card-section"><h2>${en ? 'Before you pay, in any emirate' : 'قبل الدفع في أي إمارة'}</h2><div class="prose">
${en ? list([`Check today’s rate on your phone and ask the shop for its gram price for the same karat.`, 'Ask for the making charge per gram as a separate number, and compare it in two or three shops.', 'Look for the hallmark: 999 for 24K, 916 for 22K, 875 for 21K, 750 for 18K.', 'Get an invoice with the karat, net weight, making charge and VAT. You need it to exchange or resell.', `Work out the total first in the <a href="${b}gold-calculator/">gold calculator</a>, or put two quotes side by side in the <a href="${b}gold-shop-comparison/">shop comparison</a>.`])
        : list(['راجع سعر اليوم على هاتفك، واسأل المحل عن سعر الغرام للعيار نفسه.', 'اطلب المصنعية للغرام رقماً منفصلاً، وقارنها في محلين أو ثلاثة.', 'ابحث عن الختم: 999 لعيار 24، و916 لعيار 22، و875 لعيار 21، و750 لعيار 18.', 'خذ فاتورة فيها العيار والوزن الصافي والمصنعية والضريبة. ستحتاجها عند الاستبدال أو البيع.', `احسب الإجمالي أولاً في <a href="${b}gold-calculator/">حاسبة الذهب</a>، أو قارن عرضين في <a href="${b}gold-shop-comparison/">مقارنة عروض المحلات</a>.`])}</div></section>
${src(en, (en ? ['Deira Gold Souk', 'Madinat Zayed Shopping & Gold Centre', 'Sharjah Central Souq', 'Sharjah gold markets', 'Ajman Gold Souq', 'Gold shops across the emirates'] : ['سوق الذهب في ديرة', 'مركز مدينة زايد للتسوق والذهب', 'السوق المركزي في الشارقة', 'أسواق الذهب في الشارقة', 'سوق الذهب في عجمان', 'محلات الذهب في الإمارات']).map((t, i) => `${t}: ${[a('https://gulfnews.com/magical-dubai/culture-and-history/dubais-gold-souk-everything-you-need-to-know-before-you-visit-1.1989733', 'Gulf News'), a('https://www.bayut.com/mybayut/madinat-zayed-shopping-centre', 'Bayut'), a('https://gulfnews.com/uae/why-gold-jewellery-shoppers-throng-sharjah-central-souq-1.103455310', 'Gulf News') + (en ? ', ' : '، ') + a('https://www.emirates.com/au/english/dubai-experience/activities/2999/blue-souk/', 'Emirates'), a('https://www.wam.ae/en/article/b42pk2g-sharjah-gold-souqs-chart-journey-through-time-and', en ? 'WAM, Emirates News Agency' : 'وكالة أنباء الإمارات (وام)'), a('https://visit-ajman.ae/en/destinations/shopping/gold-souq', 'Visit Ajman'), a('https://visitrasalkhaimah.com/blog/guide-to-buying-gold-in-the-uae/', 'Visit Ras Al Khaimah')][i]}`))}
${share(L, 'uae-gold-markets', en ? 'Gold rate today in every emirate' : 'سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان')}
${links(L, 'uae-gold-markets')}`,
      faq: en ? [
        ['What is the gold rate in Abu Dhabi today?', 'The cards at the top of this page show it: Abu Dhabi shops work from the same daily rate as Dubai, per gram for 24K, 22K, 21K and 18K, before making charges and VAT.'],
        ['What is the gold rate in Sharjah today?', 'The same daily rate shown at the top of this page. Shops in the Central Souq and Rolla then add their own making charge.'],
        ['Where is the gold souk in Abu Dhabi?', 'In the Madinat Zayed Shopping & Gold Centre on Sultan bin Zayed the First Street, Al Danah.'],
        ['Which emirate is cheapest for gold?', 'None has a cheaper gram. The cheapest purchase is the one with the lowest making charge, so compare shops rather than cities.']
      ] : [
        ['كم سعر الذهب اليوم في الشارقة؟', 'هو السعر الظاهر في أعلى الصفحة: تعمل محلات الشارقة على السعر اليومي نفسه لعيار 24 و22 و21 و18، ثم يضيف كل محل مصنعيته وضريبة 5%.'],
        ['كم سعر الذهب اليوم في أبوظبي؟', 'سعر الغرام في أبوظبي هو السعر اليومي نفسه المعروض أعلى الصفحة، قبل المصنعية والضريبة.'],
        ['أين سوق الذهب في أبوظبي؟', 'في مركز مدينة زايد للتسوق والذهب، شارع سلطان بن زايد الأول، منطقة الدانة.'],
        ['أي إمارة أرخص لشراء الذهب؟', 'لا توجد إمارة غرامها أرخص. أرخص شراء هو صاحب المصنعية الأقل، فقارن بين المحلات لا بين المدن.']
      ] });
  }
  return out;
}
