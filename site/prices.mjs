// Price pages: home, the four karats, bars, coins, used gold, dollars, yesterday, ounce and tola, rupees, silver, archive.
import { KS, PURITY, STAMP, T, TOLA, TROY, date, fmt, kName, list, shortDate, strip, url } from './core.mjs';

export function pricePages(ctx, ui, bl) {
  const { raw, retail, silver, chg, move, notes, board, retailAttr, table, sec, faq, tiles, sources, liveDesc } = ui;
  const out = [];
  const add = (L, slug, p) => out.push({ lang: L, slug, cls: 'page', ...p, body: p.body + (p.faq ? faq(L, p.faq) : '') });
  const crumb = (L, slug, t) => [[t, url(L, slug)]];

  for (const L of ['ar', 'en']) {
    const t = (a, e) => T(L, a, e), u = s => url(L, s), a = (s, x) => `<a href="${u(s)}">${x}</a>`;

    // ── Home ──
    add(L, '', {
      cls: 'home',
      title: t('سعر الذهب اليوم في الإمارات بالدرهم: عيار 21 و22 و24 و18', 'Gold Rate in Dubai & UAE Today (AED): 24K, 22K, 21K, 18K'),
      desc: t('أسعار الذهب اليوم في الإمارات ودبي وأبوظبي والشارقة بالدرهم والدولار: عيار 21 و24 و22 و18 (سعر محلات دبي DGJG والخام)، والسبائك وحاسبة المصنعية.', 'Today’s gold rate in Dubai, Abu Dhabi and Sharjah in AED and USD: 24K, 22K, 21K and 18K per gram at the DGJG shop rate and raw, plus bars and a making-charge calculator.'),
      h1: t('سعر الذهب اليوم في الإمارات ودبي بالدرهم', 'Gold Rate Today in Dubai and the UAE'),
      hero: move(L, t(21, 22)) + board(L) + notes(L),
      body: bl.invoice(L, { k: t(21, 22) })
        + bl.chart(L, t(21, 22))
        + bl.slots(L)
        + sec(t('جدول أسعار الذهب في الإمارات اليوم: 10 غرام والتولة والأونصة', 'UAE gold prices today: 10 grams, tola and ounce'),
          table([t('العيار', 'Karat'), t('10 غرام', '10 g'), t('التولة', 'Tola'), t('الأونصة', 'Ounce')], KS.map(k => [a(`gold-${k}k`, kName(L, k)), retail(k, 10), retail(k, TOLA), raw(k, TROY)]),
            { cap: t('أسعار الذهب حسب الوزن', 'Gold prices by weight'), note: t(`بالدرهم. 10 غرام والتولة بسعر محلات دبي، والأونصة بالسعر العالمي الخام، وتساوي الآن ${raw(24, TROY, { cur: 'usd' })} دولار لعيار 24. ${a('gold-ounce-tola-price', 'الأونصة والتولة والكيلو بالتفصيل')}`, `In dirhams. 10 grams and the tola are at the Dubai shop rate; the ounce is the raw world price, now ${raw(24, TROY, { cur: 'usd' })} dollars for 24K. ${a('gold-ounce-tola-price', 'Ounce, tola and kilo in detail')}`) }))
        + sec(t('سعر الذهب بالمصنعية والضريبة في الإمارات', 'Gold price with making charge and VAT'), bl.making(L) + `<p>${a('articles/making-charges-guide', t('كيف تدفع مصنعية أقل', 'How to pay a lower making charge'))}</p>`)
        + sec(t('سعر بيع الذهب المستعمل اليوم في الإمارات', 'Selling used gold in the UAE today'), bl.used(L) + `<p>${a('used-gold-price', t('كيف يقيّم المحل قطعتك وتحسب صافي البيع', 'How a shop values your piece, and what you take home'))}</p>`)
        + `<div class="duo">${sec(t('أسعار سبائك الذهب في الإمارات اليوم', 'Gold bar prices in the UAE today'), bl.bars(L, [1, 5, 10, TROY, 100, 1000]) + `<p>${a('gold-bars', t('كل أوزان السبائك', 'Every bar size'))}</p>`)}${sec(t('سعر الجنيه الذهب اليوم في الإمارات', 'Gold coin prices in the UAE today'), bl.coins(L, [[8, 21, 'جنيه ذهب <small>8 غرام عيار 21</small>', 'Gold pound <small>8 g, 21K</small>'], [8, 22, 'بافان <small>8 غرام عيار 22</small>', 'Pavan <small>8 g, 22K</small>'], [7.98, 22, 'جنيه إنجليزي <small>7.98 غرام</small>', 'Sovereign <small>7.98 g</small>']]) + `<p>${a('gold-coin-price', t('كل العملات وأنصافها وأرباعها', 'Every coin, halves and quarters'))}</p>`)}</div>`
        + sec(t('سعر الذهب في دبي وأبوظبي والشارقة وعجمان', 'Gold in Dubai, Abu Dhabi, Sharjah and Ajman'), `<p>${t('سعر الغرام واحد في كل الإمارات، لأن المحلات تعمل على السعر اليومي نفسه والدرهم مربوط بالدولار. الذي يختلف هو المصنعية، فقارن بين المحلات لا بين المدن.', 'A gram costs the same in every emirate: shops work from the same daily rate and the dirham is pegged to the dollar. The making charge is what differs, so compare shops rather than cities.')}</p>${tiles([
          [u('dubai-gold-souk'), t('سوق الذهب في ديرة، دبي', 'Gold Souk, Deira, Dubai'), t('المترو والمواعيد وأكثر من 300 محل', 'Metro, hours and 300+ shops')],
          [u('gold-price-sharjah'), t('السوق الأزرق والرولة، الشارقة', 'Blue Souk and Rolla, Sharjah'), t('أين تشتري ومتى تفتح المحلات', 'Where to buy and when shops open')],
          [u('gold-price-abu-dhabi'), t('مركز الذهب بمدينة زايد، أبوظبي', 'Madinat Zayed Gold Centre, Abu Dhabi'), t('محلات الذهب تحت سقف واحد', 'Gold shops under one roof')],
          [u('uae-gold-markets'), t('عجمان ورأس الخيمة وباقي الإمارات', 'Ajman, Ras Al Khaimah and the rest'), t('أسواق الذهب في كل إمارة', 'The gold souk in each emirate')]])}`)
        + sec(t('لماذا يختلف سعر المحل عن السعر العالمي؟', 'Why does the shop charge more than the world price?'), `<p>${t('على الصفحة سعران. <b>سعر محلات دبي</b> هو السعر المقترح الذي تنشره مجموعة دبي للذهب والمجوهرات عدة مرات في اليوم وتعمل به محلات الدولة. و<b>الذهب الخام</b> هو سعر الأونصة العالمي بالدولار × 3.6725 ÷ 31.1035 غرام، ثم × نسبة العيار.', 'There are two prices on this page. The <b>Dubai shop price</b> is the suggested rate the Dubai Jewellery Group publishes several times a day, and shops across the country work from it. <b>Raw gold</b> is the world ounce price in dollars × 3.6725 ÷ 31.1035 grams, then × the karat’s purity.')}</p>
<p>${t('سعر المحلات أعلى من الخام بنحو 2% عادةً. ثم تضاف إلى فاتورتك المصنعية حسب القطعة، وضريبة 5% على المشغولات.', 'The shop price usually sits about 2% above raw gold. Your invoice then adds the making charge for the piece and 5% VAT on jewellery.')} ${a('methodology', t('كيف نحسب السعر ومن أين نأخذه', 'How we calculate prices and where they come from'))}.</p>`)
        + sec(t('أدلة تفيدك قبل الشراء', 'Read before you buy'), tiles([
          [u('articles/first-time-gold-buying-mistakes'), t('أخطاء أول شراء ذهب', 'First-time buying mistakes'), t('قائمة قصيرة قبل أن تدفع', 'A short list before you pay')],
          [u('articles/gold-vat-uae'), t('ضريبة الذهب في الإمارات', 'VAT on gold in the UAE'), t('متى تكون 5% ومتى تكون صفراً', 'When it is 5% and when it is zero')],
          [u('articles/how-to-spot-fake-gold-hallmarks'), t('كيف تتأكد أن الذهب أصلي', 'How to check gold is real'), t('الأختام وما تعنيه', 'Stamps and what they mean')],
          [u('vat-refund-on-gold-dubai-airport'), t('استرداد الضريبة في المطار', 'VAT refund at the airport'), t('للسياح: الشروط والخطوات', 'For tourists: rules and steps')],
          [u('zakat-calculator'), t('حاسبة زكاة الذهب', 'Zakat calculator'), t('النصاب بسعر اليوم', 'Nisab at today’s price')],
          [u('gold-shop-comparison'), t('قارن عرضين من محلين', 'Compare two shop quotes'), t('أيهما أرخص للغرام الخالص', 'Which is cheaper per pure gram')]]) + bl.share(L)),
      faq: L === 'en' ? [
        ['What is the gold rate in Dubai today?', 'The board at the top shows it per gram in dirhams for 24K, 22K, 21K and 18K, as published by the Dubai Jewellery Group, with the change since yesterday. Making charges and VAT are extra.'],
        ['What is the 22K gold rate in Dubai today?', 'It is the second row of the board. 22K is 91.7% pure and is the usual choice for Indian and Pakistani jewellery. The 22K page lists every weight.'],
        ['How much is 1 tola of gold in Dubai?', 'One tola is 11.664 grams. The table on this page shows it for each karat at the Dubai shop rate, and the ounce and tola page adds the kilo and 10 tola bar.'],
        ['When do gold prices change in Dubai?', 'The Dubai Jewellery Group updates its suggested price several times a day. Raw gold moves around the clock on weekdays and stops from Friday night to early Monday, so weekend prices barely move.'],
        ['Is the gold price the same in Abu Dhabi and Sharjah?', 'Yes, the gram price is the same reference everywhere in the UAE. Only the making charge differs between shops.'],
        ['Do these prices include making charges and VAT?', 'No. Use the invoice calculator on this page: it adds the making charge and 5% VAT and shows the total.'],
        ['Can I negotiate the price in a gold shop?', 'The gram price follows the daily rate, so there is little room there. The making charge is negotiable in most shops, especially on heavier pieces.']
      ] : [
        ['كم سعر الذهب اليوم في الإمارات عيار 21؟', 'هو السطر الثالث في اللوحة أعلى الصفحة: سعر الغرام بالدرهم كما أعلنته مجموعة دبي للذهب والمجوهرات، وبجانبه الفرق عن أمس. المصنعية والضريبة تضافان فوقه.'],
        ['كم سعر الذهب عيار 24 و18 اليوم؟', 'السطر الأول في اللوحة لعيار 24 والأخير لعيار 18. ولكل عيار صفحة فيها السعر من غرام إلى 100 غرام والتولة والأونصة.'],
        ['هل أسعار الذهب مرتفعة اليوم في الإمارات؟', 'الجملة تحت عنوان الصفحة تجيب: أعلى أم أقل من أمس وبكم درهم. والرسم البياني يوضح مكان سعر اليوم بين أقل وأعلى سعر خلال شهر وستة شهور وسنة.'],
        ['كم سعر الذهب في الإمارات بالمصنعية؟', 'اكتب وزن القطعة ومصنعية المحل في الحاسبة أعلى الصفحة، فتحسب لك الإجمالي بعد ضريبة 5%. وجدول المصنعية يعرض السعر النهائي للغرام عند 5 و10 و20 و30 درهماً.'],
        ['هل سعر الذهب في الشارقة وأبوظبي مثل دبي؟', 'نعم، سعر الغرام المرجعي واحد في كل الإمارات. الفرق بين محل وآخر في المصنعية فقط.'],
        ['متى تتغير أسعار الذهب في الإمارات؟', 'تحدّث مجموعة دبي للذهب سعرها عدة مرات في اليوم. والسعر العالمي يتحرك طوال أيام الأسبوع ويتوقف من فجر السبت إلى فجر الاثنين، لذلك يكاد السعر يثبت في العطلة.'],
        ['كم سعر الجنيه الذهب في الإمارات اليوم؟', 'الجنيه المنتشر وزنه 8 غرام عيار 21، وسعره في جدول العملات بهذه الصفحة. يضيف المحل علاوته، ثم ضريبة 5% لأن نقاءه أقل من 99%.'],
        ['كيف يُحسب سعر غرام الذهب بالدرهم؟', 'سعر الأونصة بالدولار × 3.6725 ÷ 31.1035 يعطيك غرام عيار 24 الخام. اضربه في 0.875 لعيار 21، أو 0.917 لعيار 22، أو 0.75 لعيار 18.'],
        ['ما هي التولة وكم وزنها؟', 'وحدة وزن منتشرة في أسواق الذهب بالإمارات والهند، وتساوي 11.664 غرام. وسبيكة 10 تولة تزن 116.64 غرام.']
      ]
    });

    // ── Karats ──
    const ABOUT = {
      24: t(['الذهب الخالص: السبائك والعملات تُصنع منه، ويُختم 999 أو 999.9. لونه أصفر غامق ولينه يجعله نادراً في المجوهرات اليومية.', 'هو العيار الأنسب للادخار، لأن علاوته صغيرة ويمكن أن تخضع سبائكه لضريبة صفر إذا كان نقاؤها 99% فأكثر وبشكل متداول.'], ['Pure gold: bars and bullion coins are made of it and carry the stamp 999 or 999.9. It is deep yellow and too soft for most everyday jewellery.', 'It suits saving best, because premiums are small and bars of 99% purity or more in a traded form can be zero-rated for VAT.']),
      22: t(['العيار المفضل في المجوهرات الهندية والباكستانية، ويُختم 916. لونه قريب من الذهب الخالص وأصلب منه قليلاً.', 'أطقم الأعراس المشغولة منه كثيرة التفاصيل، فقد ترتفع مصنعيتها أكثر من فرق العيار نفسه. اسأل عنها رقماً منفصلاً.'], ['The favourite for Indian and Pakistani jewellery, stamped 916. Its colour is close to pure gold and it is a little harder.', 'Bridal sets in 22K are detailed work, so the making charge can matter more than the karat. Ask for it as a separate number.']),
      21: t(['العيار الأكثر طلباً في المجوهرات الخليجية والعربية، ويُختم 875. يجمع بين لون أصفر واضح وصلابة تتحمل اللبس اليومي.', 'منه الجنيه الذهب المعروف بوزن 8 غرام، وأغلب الأساور السادة التي يشتريها الناس للزينة والادخار معاً.'], ['The most requested karat for Gulf and Arab jewellery, stamped 875. It keeps a clear yellow colour and is hard enough for daily wear.', 'The 8 gram gold pound is made of it, and so are most plain bangles bought both to wear and to keep.']),
      18: t(['ثلاثة أرباعه ذهب والباقي معادن تزيده صلابة، ويُختم 750. هو عيار مجوهرات الألماس والذهب الأبيض والوردي.', 'سعر غرامه أقل، لكن التصميم والأحجار يرفعان ثمن القطعة، فلا تتوقع أن تسترد أكثر من قيمة الذهب عند البيع.'], ['Three quarters gold, with harder metals for the rest, stamped 750. It is the karat of diamond jewellery and of white and rose gold.', 'The gram costs less, but design and stones raise the price of the piece, so expect only the gold value back when you sell.']),
      14: t(['أكثر من نصفه بقليل ذهب، والباقي نحاس وفضة ومعادن تزيده صلابة، ويُختم 585. هو أرخص عيار في قائمة محلات دبي، ويناسب الخواتم والقطع الخفيفة التي تُلبس كل يوم.', 'بدأت مجموعة دبي للذهب نشر سعره يوم 29 نوفمبر 2025. وقد تجد المعروض منه أقل من عيار 21 و22، فاسأل المحل قبل أن تذهب. ولمن يشتري للادخار يبقى عيار أعلى أنسب، لأن المصنعية هنا تأخذ نصيباً أكبر من ثمن القطعة.'], ['Just over half gold, with copper, silver and other metals making it harder, stamped 585. It is the cheapest karat on the Dubai shop list and suits rings and light pieces worn every day.', 'The Dubai Jewellery Group began publishing its price on 29 November 2025. You may find less of it in shops than 21K or 22K, so ask before you go. If you are buying to save, a higher karat fits better: here the making charge is a larger share of what you pay.'])
    };
    for (const k of [...KS, 14]) {
      const slug = `gold-${k}k`, r = (k / 24).toFixed(k === 22 ? 4 : 3).replace(/0+$/, '');
      add(L, slug, {
        title: t(`سعر الذهب عيار ${k} اليوم في الإمارات بالدرهم`, `${k}K Gold Rate in UAE Today: Price per Gram in AED`),
        ...liveDesc(L, t(`سعر غرام الذهب عيار ${k} في الإمارات {d}: {s${k}} درهم في محلات دبي، والخام {r${k}} درهم. الأسعار من 1 إلى 100 غرام والتولة والأونصة.`, `${k}K gold rate in the UAE, {d}: AED {s${k}} per gram in Dubai shops, raw gold AED {r${k}}. Prices from 1 g to 100 g, tola and ounce.`), t(`سعر غرام الذهب عيار ${k} في الإمارات {d}: {r${k}} درهم للذهب الخام. الأسعار من 1 إلى 100 غرام والتولة والأونصة.`, `${k}K gold rate in the UAE, {d}: AED {r${k}} per gram, raw. Prices from 1 g to 100 g, tola and ounce.`), t(`سعر غرام الذهب عيار ${k} اليوم في الإمارات بالدرهم، بسعر محلات دبي والخام، لكل الأوزان من غرام إلى 100 غرام.`, `Today’s ${k}K gold price per gram in the UAE in dirhams, at the Dubai shop rate and raw, for every weight.`)),
        h1: t(`سعر الذهب عيار ${k} اليوم في الإمارات`, `${k}K Gold Rate in the UAE Today`),
        crumbs: crumb(L, slug, t(`عيار ${k}`, `${k}K`)),
        hero: `<div${retailAttr}><p class="big">${retail(k)} <small>${t('درهم للغرام في محلات دبي', 'dirhams a gram in Dubai shops')}</small> ${chg(k)}</p></div>${move(L, k)}<p class="lead">${t('الذهب الخام', 'Raw gold')}: ${raw(k)} ${t('درهم', 'dirhams')} = ${raw(k, 1, { cur: 'usd' })} ${t('دولار', 'dollars')}</p>${notes(L)}`,
        body: bl.invoice(L, { k })
          + sec(t(`سعر عيار ${k} حسب الوزن`, `${k}K price by weight`), bl.weights(L, k))
          + bl.chart(L, k)
          + sec(t(`ما هو الذهب عيار ${k}؟`, `What is ${k}K gold?`), ABOUT[k].map(x => `<p>${x}</p>`).join('') + `<p>${t(`نسبة الذهب فيه ${PURITY[k]}. وسعر غرامه الخام = سعر غرام عيار 24 الخام${k === 24 ? '، أي سعر الأونصة بالدولار × 3.6725 ÷ 31.1035' : ` × ${r}`}.`, `It is ${PURITY[k]} gold. Its raw gram price is ${k === 24 ? 'the ounce price in dollars × 3.6725 ÷ 31.1035' : `the raw 24K gram price × ${r}`}.`)} ${a('articles/gold-karats-difference', t('الفرق بين العيارات', 'The karats compared'))}.</p>`, { cls: 'prose' })
          + (k === 14 ? '' : bl.slots(L))
          + sec(t('باقي العيارات اليوم', 'The other karats today'), table([t('العيار', 'Karat'), t('محلات دبي', 'Dubai shops'), t('الخام', 'Raw gold'), t('الختم', 'Stamp')], [...KS, 14].filter(x => x !== k).map(x => [a(`gold-${x}k`, kName(L, x)), retail(x), raw(x), STAMP[x]])) + bl.share(L))
          + (k === 14 ? sources(L, '2026-12-28', [['https://dubaicityofgold.com/', t('السعر المعلن لعيار 14: مجموعة دبي للذهب والمجوهرات', 'The published 14K price: Dubai Jewellery Group')], ['https://www.khaleejtimes.com/uae-14k-gold-price-revealed-for-first-time-in-dubai', t('أول سعر معلن لعيار 14 في دبي: خليج تايمز', 'The first published 14K price in Dubai: Khaleej Times')]]) : ''),
        faq: [
          [t(`كم سعر غرام الذهب عيار ${k} اليوم في الإمارات؟`, `What is the ${k}K gold rate per gram in the UAE today?`), t(`الرقم الكبير أعلى الصفحة هو سعر غرام عيار ${k} المعلن لمحلات دبي بالدرهم، وتحته سعر الذهب الخام ووقت آخر قراءة. الاثنان قبل المصنعية والضريبة.`, `The large number at the top is the published Dubai shop price for one gram of ${k}K in dirhams, with raw gold and the time of the last reading below it. Both exclude making charges and VAT.`)],
          [t(`كم سعر 10 غرام ذهب عيار ${k}؟`, `How much is 10 grams of ${k}K gold in Dubai?`), t('في جدول الأوزان بهذه الصفحة: بسعر المحلات، وبالخام، وبمثال شامل المصنعية والضريبة.', 'See the weight table on this page: at the shop rate, raw, and as an example with making charge and VAT.')],
          [t(`ما الختم الذي أبحث عنه في عيار ${k}؟`, `Which stamp does ${k}K gold carry?`), t(`الرقم ${STAMP[k]}، ومعناه أن نقاء القطعة ${PURITY[k]}.`, `Look for ${STAMP[k]}, which means the piece is ${PURITY[k]} gold.`)]]
      });
    }

    // ── Bars ──
    add(L, 'gold-bars', {
      title: t('أسعار سبائك الذهب في الإمارات اليوم: 1 و10 و100 غرام والكيلو', 'Gold Bar Price in UAE Today: 10g, 100g, 1kg, 10 Tola in AED'),
      desc: t('أسعار سبائك الذهب عيار 24 اليوم في الإمارات بالدرهم والدولار: 1 و5 و10 غرام، الأونصة، 100 غرام، 10 تولة، والكيلو، مع العلاوة والضريبة.', 'Gold bar prices in the UAE today in AED and USD: 1, 5 and 10 g, 1 ounce, 100 g, 10 tola and 1 kg, with premiums and VAT explained.'),
      h1: t('أسعار سبائك الذهب اليوم في الإمارات', 'Gold Bar Prices in the UAE Today'), crumbs: crumb(L, 'gold-bars', t('سبائك الذهب', 'Gold bars')),
      hero: `<div${retailAttr}><p class="big">${raw(24, 10)} <small>${t('درهم قيمة سبيكة 10 غرام الخام', 'dirhams, raw value of a 10 gram bar')}</small></p></div><p class="lead">${t('فوقها تأتي علاوة السبيكة، وتختلف حسب الوزن والعلامة.', 'The bar’s premium comes on top and depends on its size and brand.')}</p>${notes(L)}`,
      body: sec(t('سعر كل سبيكة بالدرهم والدولار', 'Every bar in dirhams and dollars'), bl.bars(L))
        + sec(t('كيف تحكم على سعر السبيكة؟', 'How to judge a bar’s price'), `<p>${t('اطرح القيمة الخام في الجدول من السعر الذي عرضه المحل، فالباقي هو العلاوة. اقسمها على وزن السبيكة، ثم قارن العلاوة للغرام بين محلين.', 'Subtract the raw value in the table from the shop’s price: what is left is the premium. Divide it by the weight and compare the premium per gram between two shops.')}</p>${list(t(['السبيكة الصغيرة علاوتها للغرام أعلى، لأن تكلفة الصبّ والتغليف توزَّع على وزن أقل.', 'سبيكة واحدة 100 غرام أوفر من عشر سبائك 10 غرام، لكن العشر أسهل إن أردت بيع جزء فقط.', 'اختر سبيكة مغلّفة برقم متسلسل وشهادة، ولا تفتح الغلاف إن كنت تنوي البيع.', 'اسأل المحل اليوم: بكم تشتريها مني لو رجعت بها غداً؟'], ['Small bars carry a higher premium per gram, because casting and packing are spread over less gold.', 'One 100 g bar costs less than ten 10 g bars, but the ten are easier if you want to sell part of them.', 'Pick a sealed bar with a serial number and certificate, and leave the seal closed if you plan to sell.', 'Ask the shop today: what would you pay me for it if I came back tomorrow?']))}<p>${a('articles/gold-bars-vs-jewellery', t('السبائك أم المشغولات للادخار؟', 'Bars or jewellery for saving?'))}</p>`, { cls: 'prose' })
        + sec(t('هل على السبائك ضريبة؟', 'Is there VAT on gold bars?'), `<p>${t('المعادن الاستثمارية بنقاء 99% فأكثر وبشكل متداول في أسواق السبائك تخضع لنسبة صفر. تحقق من سطر الضريبة في الفاتورة قبل الدفع.', 'Investment metal of 99% purity or more, in a form traded on bullion markets, is zero-rated. Check the VAT line on the invoice before you pay.')} ${a('articles/gold-vat-uae', t('تفاصيل ضريبة الذهب', 'VAT on gold in detail'))}.</p>`, { cls: 'prose' })
        + bl.chart(L, 24) + bl.share(L),
      faq: [
        [t('كم سعر سبيكة الذهب 10 غرام في الإمارات اليوم؟', 'What is the price of a 10 gram gold bar in the UAE today?'), t('الرقم أعلى الصفحة هو قيمتها الخام بالدرهم. يضيف المحل علاوة تختلف حسب العلامة التجارية.', 'The number at the top is its raw value in dirhams. The shop adds a premium that depends on the brand.')],
        [t('كم سعر كيلو الذهب اليوم بالدرهم؟', 'How much is 1 kg of gold in Dubai today?'), t('آخر سطر في الجدول، ويساوي 1000 × سعر غرام عيار 24 الخام.', 'It is the last row of the table: 1,000 × the raw 24K gram price.')],
        [t('كم غرام في سبيكة 10 تولة؟', 'How many grams are in a 10 tola bar?'), t('116.64 غرام، وهي السبيكة المعروفة تاريخياً في أسواق دبي والهند.', '116.64 grams. It is the traditional bar of the Dubai and Indian markets.')]]
    });

    // ── Coins ──
    add(L, 'gold-coin-price', {
      title: t('سعر الجنيه الذهب اليوم في الإمارات: 8 غرام عيار 21 و22', '8 Gram Gold Coin Price in UAE Today: Pavan & Sovereign'),
      ...liveDesc(L, t('سعر الجنيه الذهب في الإمارات {d}: جنيه 8 غرام عيار 21 بـ {s21x8} درهم، وليرة الذهب الرشادي بـ {s22x7.216} درهم بسعر محلات دبي قبل العلاوة والضريبة.', 'Gold coin price in the UAE, {d}: 8 g 22K coin (1 pavan) AED {s22x8}, 8 g 21K pound AED {s21x8} at the Dubai rate, before premium and VAT.'), t('سعر الجنيه الذهب في الإمارات {d}: قيمة جنيه 8 غرام عيار 21 الخام {r21x8} درهم، وليرة الذهب الرشادي {r22x7.216} درهم، قبل العلاوة والضريبة.', 'Gold coin price in the UAE, {d}: 8 g 22K coin (1 pavan) AED {r22x8}, 8 g 21K pound AED {r21x8} raw value, before premium and VAT.'), t('سعر الجنيه الذهب 8 غرام والبافان والجنيه الإنجليزي في الإمارات بالدرهم، مع الوزن والعيار والضريبة.', 'Price of 8 gram gold coins, the pavan and the British sovereign in the UAE in AED, with weight, purity and VAT.')),
      h1: t('سعر الجنيه الذهب اليوم في الإمارات', 'Gold Coin Price in the UAE Today'), crumbs: crumb(L, 'gold-coin-price', t('الجنيه الذهب', 'Gold coins')),
      hero: `<div${retailAttr}><p class="big">${retail(t(21, 22), 8)} <small>${t('درهم لجنيه 8 غرام عيار 21، قبل العلاوة والضريبة', 'dirhams for an 8 g 22K coin, before premium and VAT')}</small></p></div>${notes(L)}`,
      body: sec(t('سعر الجنيه وليرة الذهب والبافان بالدرهم', 'Pound, pavan, sovereign and gold lira'), bl.coins(L))
        + sec(t('العملات عيار 24 حسب الوزن', '24K coins by weight'), table([t('الوزن', 'Weight'), t('القيمة الخام', 'Raw value'), t('بسعر محلات دبي', 'At the Dubai shop rate')], [1, 2, 4, 5, 8, 10, 20].map(w => [t(`${w} غرام`, `${w} g`), raw(24, w), retail(24, w)])))
        + sec(t('كيف يُحسب سعر الجنيه في المحل؟', 'How a shop prices a coin'), list(t([`<b>قيمة الذهب:</b> 8 غرام × ${retail(21)} = ${retail(21, 8)} درهم لعيار 21.`, '<b>العلاوة:</b> أجر السكّ وهامش المحل. تختلف من عملة لأخرى، فاطلبها رقماً منفصلاً.', `<b>الضريبة:</b> 5% على عيار 21 و22 لأن نقاءهما أقل من 99%، فيصل الجنيه إلى ${retail(21, 8, { pct: 5 })} درهم قبل العلاوة.`], [`<b>Gold value:</b> 8 g × ${retail(22)} = ${retail(22, 8)} dirhams for 22K.`, '<b>Premium:</b> minting and the shop’s margin. It differs by coin, so ask for it as a separate figure.', `<b>VAT:</b> 5% on 21K and 22K, which are below 99% purity. That brings the coin to ${retail(22, 8, { pct: 5 })} dirhams before the premium.`]), 'ol'), { cls: 'prose' })
        + sec(t('الفرق بين الجنيه والليرة والبافان', 'Pound, pavan, sovereign and lira: which is which'), list(t(['<b>الجنيه الذهب:</b> 8 غرام عيار 21، وهو المقصود غالباً عند المشترين العرب. النصف 4 غرام والربع 2 غرام.', '<b>البافان:</b> 8 غرام، وحدة وزن يستخدمها مشترو جنوب الهند، وغالباً عيار 22.', '<b>الجنيه الإنجليزي، ويسمى الليرة الإنجليزي:</b> 7.98 غرام بنقاء 916.7، أي نحو 7.32 غرام ذهب خالص.', '<b>ليرة الذهب الرشادي أو العثمانية:</b> 7.216 غرام عيار 22، وتسكّها اليوم دار السك التركية. وتجد في بعض البلاد ليرة عيار 21، فاسأل عن الوزن والعيار قبل أن تقارن السعر.'], ['<b>Gold pound:</b> 8 g of 21K, the coin most Arab buyers mean. Halves weigh 4 g and quarters 2 g.', '<b>Pavan:</b> 8 g, a unit used by South Indian buyers, usually in 22K.', '<b>British sovereign:</b> 7.98 g at 916.7 fineness, about 7.32 g of pure gold.', '<b>Reshad (Ottoman) gold lira:</b> 7.216 g of 22K, struck today by the Turkish mint. Some countries sell a 21K lira too, so check weight and karat before comparing prices.'])) + `<p>${t(`للادخار قارن مع ${a('gold-bars', 'السبائك')} أولاً: ضريبة الجنيه لا تعود إليك عند البيع، والسبيكة عيار 24 يمكن أن تكون بضريبة صفر.`, `For saving, compare ${a('gold-bars', 'gold bars')} first: the VAT on a coin does not come back when you sell, while a 24K bar can be zero-rated.`)}</p>`, { cls: 'prose' })
        + sources(L, '2026-12-28', [['https://lifestyle.royalmint.com/sovereign/weight', t('وزن الجنيه الإنجليزي ونقاؤه: دار السك الملكية', 'Sovereign weight and fineness: The Royal Mint')], ['https://ms.hmb.gov.tr/uploads/sites/7/2026/08/Sorularla_Cumhuriyet_Altini-c412193a82fc0317.pdf', t('وزن الليرة الرشادي وعيارها: دار السك التركية', 'Reshad lira weight and karat: Turkish mint')], ['https://mof.gov.ae/vat', t('ضريبة المعادن الاستثمارية: وزارة المالية', 'VAT on investment metals: UAE Ministry of Finance')]]) + bl.share(L),
      faq: [
        [t('كم سعر الجنيه الذهب في الإمارات اليوم؟', 'How much is 1 pavan of gold in the UAE today?'), t('الرقم أعلى الصفحة لجنيه 8 غرام عيار 21 بسعر محلات دبي. يضيف المحل علاوته ثم ضريبة 5%.', 'One pavan is 8 grams. The number at the top is its value in 22K at the Dubai shop rate; the shop adds a premium and 5% VAT.')],
        [t('كم سعر ليرة الذهب اليوم في الإمارات؟', 'How much is a gold lira in dirhams?'), t('سعر الليرة الرشادي والإنجليزي ونصفيهما في الجدول الأول بالدرهم: قيمة خام، وبسعر محلات دبي، ومع الضريبة. الرشادي 7.216 غرام والإنجليزي 7.98 غرام، وكلاهما عيار 22.', 'The first table lists the Reshad lira and its half in dirhams: raw value, at the Dubai shop rate, and with VAT. It weighs 7.216 g and is 22K.')],
        [t('كم وزن الجنيه الذهب؟', 'How much gold is in a sovereign?'), t('8 غرام من عيار 21. أما الجنيه الإنجليزي فوزنه 7.98 غرام من عيار 22.', 'A sovereign weighs 7.98 g at 22K, about 7.32 g of pure gold.')],
        [t('هل على الجنيه الذهب ضريبة؟', 'Is there VAT on gold coins in the UAE?'), t('نعم، 5% على عيار 21 و22. العملة عيار 24 بنقاء 99% فأكثر والمتداولة كسبائك يمكن أن تكون بنسبة صفر.', 'Yes, 5% on 21K and 22K coins. A 24K coin of 99% purity or more that trades as bullion can be zero-rated.')]]
    });

    // ── Used gold ──
    add(L, 'used-gold-price', {
      title: t('سعر الذهب المستعمل اليوم في الإمارات: بيع عيار 21 و18 و22', 'Used Gold Price in UAE Today: Sell 21K, 22K and 18K (AED)'),
      ...liveDesc(L, t('سعر الذهب المستعمل في الإمارات {d}: قيمة غرام عيار 21 الخام {r21} درهم، عيار 22 {r22}، عيار 18 {r18}، مقابل {s21} للجديد عيار 21 في محلات دبي.', 'Used gold in the UAE, {d}: 21K metal value AED {r21} per gram, 22K {r22}, 18K {r18}, against {s21} for new 21K in Dubai shops.'), t('سعر الذهب المستعمل في الإمارات {d}: قيمة غرام عيار 21 الخام {r21} درهم، عيار 22 {r22}، عيار 18 {r18} للغرام.', 'Used gold in the UAE, {d}: 21K metal value AED {r21} per gram, 22K {r22}, 18K {r18}.'), t('سعر بيع الذهب المستعمل في الإمارات اليوم لعيار 21 و22 و18 و24، وكيف تحسب صافي ما تستلمه.', 'Today’s used gold price in the UAE for 21K, 22K, 18K and 24K, and how to work out what you take home.')),
      h1: t('سعر الذهب المستعمل اليوم في الإمارات', 'Used Gold Price in the UAE Today'), crumbs: crumb(L, 'used-gold-price', t('الذهب المستعمل', 'Used gold')),
      hero: `<p class="big">${raw(t(21, 22))} <small>${t('درهم قيمة غرام عيار 21 عند البيع، قبل خصم المحل', 'dirhams, value of a 22K gram when you sell, before the shop’s cut')}</small></p>${notes(L)}`,
      body: sec(t('بيع وشراء حسب العيار', 'Buying and selling, by karat'), bl.used(L))
        + sec(t('احسب صافي البيع', 'Work out what you take home'), `<form class="form" id="sell"><label>${t('العيار', 'Karat')}<select id="s-k">${[21, 22, 18, 24].map(k => `<option value="${k}">${kName(L, k)}</option>`).join('')}</select></label><label>${t('الوزن الصافي بالغرام', 'Net weight in grams')}<input id="s-g" inputmode="decimal" value="20"></label><label>${t('خصم المحل %', 'Shop’s cut, %')}<input id="s-c" inputmode="decimal" value="3"></label><label>${t('ما دفعته للغرام وقت الشراء (اختياري)', 'What you paid per gram (optional)')}<input id="s-p" inputmode="decimal" placeholder="${t('بالدرهم', 'in dirhams')}"></label></form><div class="result" aria-live="polite"><dl><dt>${t('قيمة الذهب', 'Gold value')}</dt><dd id="s-v">—</dd><dt class="sum">${t('ما تستلمه', 'You receive')}</dt><dd class="sum" id="s-n">—</dd><dt id="s-dt">${t('الربح أو الخسارة', 'Gain or loss')}</dt><dd id="s-d">—</dd></dl></div>`)
        + sec(t('كيف يقيّم المحل قطعتك؟', 'How a shop values your piece'), list(t(['يفحص العيار، ثم يزن القطعة بعد استبعاد الفصوص والأجزاء غير الذهبية.', 'يضرب الوزن الصافي في سعر الذهب الخام للعيار، لا في سعر الشراء الجديد.', 'يخصم نسبته، وهي الرقم الوحيد القابل للتفاوض هنا.', 'المصنعية والضريبة التي دفعتها يوم الشراء لا تدخل في الحساب.'], ['It checks the karat, then weighs the piece without stones or non-gold parts.', 'It multiplies the net weight by the raw gold price for that karat, not by the price of new jewellery.', 'It takes its cut, which is the one number you can negotiate.', 'The making charge and VAT you paid when you bought it do not count.']), 'ol') + `<p>${t('اطلب عرضين أو ثلاثة في اليوم نفسه، وخذ معك الفاتورة الأصلية. استبدال القطعة بجديدة قد يعطيك تقييماً أفضل من البيع نقداً، لكن راجع مصنعية الجديدة قبل أن تقرر.', 'Get two or three offers on the same day and bring the original invoice. Exchanging for a new piece may get a better valuation than cash, but check the new piece’s making charge first.')} ${a('articles/selling-used-gold', t('دليل البيع خطوة بخطوة', 'Step-by-step selling guide'))}.</p>`, { cls: 'prose' })
        + bl.chart(L, t(21, 22)) + bl.share(L),
      faq: [
        [t('كم سعر بيع الذهب المستعمل عيار 21 اليوم في الإمارات؟', 'What is the used gold price in Dubai today?'), t('قيمته الخام هي الرقم أعلى الصفحة، ثم يخصم المحل نسبته. الجدول يعرض الناتج عند خصم 3% و7%.', 'Its raw value is the number at the top; the shop then takes its cut. The table shows the result at 3% and 7%.')],
        [t('لماذا أبيع بأقل مما اشتريت؟', 'Why do I sell for less than I paid?'), t('لأنك دفعت مصنعية وضريبة وفرق سعر المحل، وهذه لا تعود. تكسب فقط إذا ارتفع سعر الذهب بما يغطيها.', 'Because you paid a making charge, VAT and the shop’s margin, and those do not come back. You gain only when gold has risen enough to cover them.')],
        [t('هل أستطيع بيع ذهبي بدون الفاتورة الأصلية؟', 'Can I sell gold without the original invoice?'), t('كل محل يضع شروطه، والفاتورة تجعل البيع أسهل وأسرع. اسأل أولاً، واحمل بطاقة هويتك.', 'Shops set their own requirements; an invoice makes it easier and faster. Ask first, and bring your ID.')]]
    });

    // ── Dollars ──
    add(L, 'gold-price-usd', {
      title: t('سعر الذهب بالدولار اليوم: سعر الأونصة والغرام مباشر', 'Gold Price in Dollars Today: Live Ounce and Gram (XAU/USD)'),
      desc: t('سعر أونصة الذهب بالدولار الآن وما تساويه بالدرهم الإماراتي، وسعر الغرام بالدولار لعيار 24 و22 و21 و18، مع حركة السعر خلال سنة.', 'The live gold ounce price in dollars and in UAE dirhams, and the gram price in dollars for 24K, 22K, 21K and 18K, with a one-year chart.'),
      h1: t('سعر الذهب بالدولار اليوم', 'Gold Price in Dollars Today'), crumbs: crumb(L, 'gold-price-usd', t('السعر بالدولار', 'Price in dollars')),
      hero: `<p class="big">${raw(24, TROY, { cur: 'usd' })} <small>${t('دولار للأونصة', 'dollars an ounce')}</small></p><p class="lead">${t('تساوي', 'That is')} ${raw(24, TROY)} ${t('درهم إماراتي، لأن الدولار مثبّت عند 3.6725 درهم.', 'UAE dirhams, at the fixed rate of 3.6725 to the dollar.')}</p>${notes(L)}`,
      body: sec(t('سعر الغرام بالدولار والدرهم', 'Price per gram in dollars and dirhams'), table([t('العيار', 'Karat'), t('الغرام بالدولار', 'Gram, USD'), t('الغرام بالدرهم', 'Gram, AED'), t('الأونصة بالدولار', 'Ounce, USD')], KS.map(k => [a(`gold-${k}k`, kName(L, k)), raw(k, 1, { cur: 'usd' }), raw(k), raw(k, TROY, { cur: 'usd' })])) + `<p class="note">${t('أسعار الذهب الخام من سوق XAU/USD العالمي.', 'Raw gold from the world XAU/USD market.')}</p>`)
        + bl.chart(L, 24)
        + sec(t('من الدولار إلى سعر المحل في دبي', 'From the dollar price to a Dubai shop'), `<p>${t(`اقسم سعر الأونصة على 31.1035 واضرب في 3.6725، فتحصل على غرام عيار 24 الخام: ${raw(24)} درهم. سعر محلات دبي المعلن الآن ${retail(24)} درهم، والفرق هامش السوق المحلي.`, `Divide the ounce by 31.1035 and multiply by 3.6725 to get a raw 24K gram: ${raw(24)} dirhams. The published Dubai shop price is ${retail(24)} now; the difference is the local market’s margin.`)}</p><p>${t('والدرهم مربوط بالدولار، فسعر الصرف لا يغيّر سعر الذهب في الإمارات. الذي يحركه هو سعر الأونصة وحده.', 'The dirham is pegged to the dollar, so the exchange rate does not move UAE gold prices. Only the ounce does.')}</p>`, { cls: 'prose' }) + bl.share(L),
      faq: [
        [t('كم سعر أونصة الذهب اليوم بالدولار؟', 'What is the gold price per ounce in dollars today?'), t('هو الرقم الكبير أعلى الصفحة، ويتحدّث وأنت تتصفح.', 'It is the large number at the top, and it updates while the page is open.')],
        [t('كم سعر غرام الذهب عيار 21 بالدولار؟', 'How much is a gram of 22K gold in dollars?'), t('في الجدول: سعر الأونصة ÷ 31.1035 × 0.875.', 'See the table: the ounce ÷ 31.1035 × 0.9167.')],
        [t('متى يفتح سوق الذهب العالمي بتوقيت الإمارات؟', 'When does the gold market open, UAE time?'), t('يعمل من فجر الاثنين حتى فجر السبت تقريباً، ويتوقف في عطلة الأسبوع.', 'It trades from early Monday until the early hours of Saturday, and closes for the weekend.')]]
    });

    // ── Yesterday and the past week ──
    const y = ctx.yesterday, yd = y ? shortDate(L, y.day) : '';
    add(L, 'gold-price-yesterday', {
      title: t('سعر الذهب أمس في الإمارات وأسعار آخر 10 أيام بالدرهم', 'Gold Rate Yesterday in UAE & Last 10 Days Prices (AED)'),
      desc: y ? t(`سعر الذهب في الإمارات يوم ${date(L, y.day)}: عيار 24 بـ ${fmt(y.k[24])} درهم في محلات دبي، عيار 22 بـ ${fmt(y.k[22])}، عيار 21 بـ ${fmt(y.k[21])}، عيار 18 بـ ${fmt(y.k[18])}.`, `UAE gold rate on ${date(L, y.day)}: 24K AED ${fmt(y.k[24])} in Dubai shops, 22K ${fmt(y.k[22])}, 21K ${fmt(y.k[21])}, 18K ${fmt(y.k[18])}, with the last 10 days.`) : t('سعر الذهب أمس في الإمارات بالدرهم وأسعار آخر 10 أيام لعيار 24 و22 و21 و18.', 'Yesterday’s gold rate in the UAE in dirhams and the last 10 days for 24K, 22K, 21K and 18K.'),
      h1: t('سعر الذهب أمس في الإمارات', 'Gold Rate Yesterday in the UAE'), crumbs: crumb(L, 'gold-price-yesterday', t('سعر أمس', 'Yesterday')),
      hero: y ? `<p class="big">${fmt(y.k[t(21, 22)])} <small>${t(`درهم لغرام عيار 21 في محلات دبي يوم ${yd}`, `dirhams a gram for 22K in Dubai shops on ${yd}`)}</small></p>${move(L, t(21, 22))}` : move(L, t(21, 22)),
      body: (y ? sec(t('أمس مقابل اليوم', 'Yesterday against today'), table([t('العيار', 'Karat'), yd, t('الآن', 'Now'), t('الفرق', 'Change')], KS.map(k => [a(`gold-${k}k`, kName(L, k)), fmt(y.k[k]), retail(k), chg(k)]), { note: t('سعر محلات دبي المعلن بالدرهم للغرام.', 'Published Dubai shop price, dirhams per gram.') })) : '')
        + sec(t('أسعار آخر 10 أيام', 'The last 10 days'), table([t('اليوم', 'Day'), t('محلات دبي عيار 21', 'Dubai shops, 21K'), ...KS.map(k => t(`خام ${k}`, `Raw ${k}K`))], bl.lastDays(L), { note: t('بالدرهم للغرام. بدأ أرشيف سعر محلات دبي عندنا يوم 21 ديسمبر 2026، والسعر الخام لقطة واحدة كل يوم.', 'Dirhams per gram. Our archive of the Dubai shop price starts on 21 December 2026; raw gold is one reading a day.') }))
        + bl.chart(L, t(21, 22)) + bl.slots(L) + bl.share(L),
      faq: [
        [t('كم كان سعر الذهب أمس في الإمارات؟', 'What was the gold rate yesterday in Dubai?'), t('الجدول الأول يعرض آخر سعر معلن أمس لكل عيار بجانب سعر الآن والفرق بينهما.', 'The first table lists yesterday’s last published price for each karat beside today’s and the difference.')],
        [t('هل أشتري الذهب اليوم أم أنتظر؟', 'Should I buy gold today or wait?'), t('لا أحد يعرف اتجاه الغد. ما يمكنك معرفته هو مكان سعر اليوم بين أقل وأعلى سعر خلال شهر، وهو ما يعرضه الرسم هنا. وإن كنت تدّخر، فالشراء على دفعات يخفف أثر توقيت واحد.', 'Nobody knows tomorrow’s direction. What you can see is where today sits between the month’s low and high, which the chart shows. If you are saving, buying in parts softens the effect of any single day.')]]
    });

    // ── Ounce, tola, kilo ──
    add(L, 'gold-ounce-tola-price', {
      title: t('سعر أونصة الذهب والتولة والكيلو اليوم في الإمارات بالدرهم', 'Gold Ounce, Tola and Kilo Price in UAE Today (AED)'),
      ...liveDesc(L, t(`سعر الذهب بالأونصة والتولة في الإمارات {d}: أونصة عيار 24 بـ {r24x${TROY}} درهم، وتولة عيار 22 بـ {s22x${TOLA}} درهم بسعر محلات دبي، مع الكيلو و10 تولة.`, `Gold by the ounce and tola in the UAE, {d}: 24K ounce AED {r24x${TROY}}, 22K tola AED {s22x${TOLA}} at the Dubai shop rate, plus 10 tola and the kilo.`), t(`سعر الذهب بالأونصة والتولة في الإمارات {d}: أونصة عيار 24 بـ {r24x${TROY}} درهم، مع التولة والكيلو و10 تولة لكل العيارات.`, `Gold by the ounce and tola in the UAE, {d}: 24K ounce AED {r24x${TROY}}, plus the tola, 10 tola and kilo for every karat.`), t('سعر أونصة الذهب والتولة و10 تولة والكيلو اليوم في الإمارات بالدرهم لعيار 24 و22 و21 و18.', 'Today’s price of a gold ounce, tola, 10 tola and kilo in the UAE in dirhams for 24K, 22K, 21K and 18K.')),
      h1: t('سعر أونصة الذهب والتولة والكيلو اليوم في الإمارات', 'Gold Ounce, Tola and Kilo Price in the UAE Today'), crumbs: crumb(L, 'gold-ounce-tola-price', t('الأونصة والتولة والكيلو', 'Ounce, tola and kilo')),
      hero: `<p class="big">${raw(24, TROY, { d: 0 })} <small>${t('درهم للأونصة عيار 24', 'dirhams for an ounce of 24K')}</small></p><p class="lead">${t('التولة عيار 22 بسعر محلات دبي', 'A tola of 22K at the Dubai shop rate')}: ${retail(22, TOLA)} ${t('درهم', 'dirhams')}</p>${notes(L)}`,
      body: sec(t('سعر التولة اليوم', 'Tola price today'), table([t('العيار', 'Karat'), t('تولة خام', 'Tola, raw'), t('تولة بسعر المحلات', 'Tola, Dubai shops'), t('10 تولة خام', '10 tola, raw')], KS.map(k => [a(`gold-${k}k`, kName(L, k)), raw(k, TOLA), retail(k, TOLA), raw(k, 116.638)])))
        + sec(t('سعر الأونصة والكيلو اليوم', 'Ounce and kilo price today'), table([t('العيار', 'Karat'), t('الأونصة بالدرهم', 'Ounce, AED'), t('الأونصة بالدولار', 'Ounce, USD'), t('الكيلو بالدرهم', 'Kilo, AED')], KS.map(k => [kName(L, k), raw(k, TROY), raw(k, TROY, { cur: 'usd' }), raw(k, 1000, { d: 0 })])))
        + sec(t('كم غرام في كل وحدة؟', 'How many grams in each unit?'), list(t(['<b>التولة:</b> 11.664 غرام. وحدة قديمة من شبه القارة الهندية ما زالت محلات دبي تسعّر بها.', '<b>أونصة الذهب:</b> 31.1035 غرام. وهي أثقل من الأونصة العادية التي تساوي 28.35 غرام.', '<b>10 تولة:</b> 116.64 غرام، أشهر سبيكة في تجارة الذهب بين دبي والهند.', '<b>البافان:</b> 8 غرام.'], ['<b>Tola:</b> 11.664 g, an old unit from the Indian subcontinent that Dubai shops still quote.', '<b>Troy ounce:</b> 31.1035 g. It is heavier than the everyday ounce of 28.35 g.', '<b>10 tola:</b> 116.64 g, the best-known bar in the gold trade between Dubai and India.', '<b>Pavan:</b> 8 g.'])) + `<p>${a('gold-weight-converter', t('حوّل أي وزن', 'Convert any weight'))}</p>`, { cls: 'prose' }) + bl.chart(L, 24) + bl.share(L),
      faq: [
        [t('كم سعر تولة الذهب اليوم في دبي؟', 'What is the price of 1 tola of gold in Dubai today?'), t('الجدول الأول يعرض التولة لكل عيار بالخام وبسعر محلات دبي.', 'The first table lists one tola of each karat, raw and at the Dubai shop rate.')],
        [t('كم سعر كيلو الذهب اليوم في الإمارات؟', 'How much is 1 kg of gold in Dubai?'), t('العمود الأخير في جدول الأونصة والكيلو، وهو 1000 × سعر الغرام الخام.', 'It is the last column of the ounce and kilo table: 1,000 × the raw gram price.')]]
    });

    // ── Silver ──
    add(L, 'silver', {
      title: t('سعر الفضة اليوم في دبي والإمارات بالدرهم للغرام', 'Silver Price in Dubai & UAE Today (AED per Gram)'),
      desc: t('سعر الفضة اليوم في الإمارات بالدرهم والدولار: سعر الغرام عيار 999 و925، والأونصة والتولة والكيلو.', 'Silver price in Dubai and the UAE today in AED and USD: 999 and 925 per gram, ounce, tola and kilo.'),
      h1: t('سعر الفضة اليوم في الإمارات', 'Silver Price in the UAE Today'), crumbs: crumb(L, 'silver', t('الفضة', 'Silver')),
      hero: `<p class="big">${silver()} <small>${t('درهم لغرام الفضة 999', 'dirhams a gram for 999 silver')}</small></p><p class="lead">${t('الفضة الإسترليني 925', 'Sterling 925')}: ${silver(0.925)} ${t('درهم للغرام', 'dirhams a gram')}</p>`,
      body: sec(t('سعر الفضة حسب الوزن', 'Silver price by weight'), table([t('الوزن', 'Weight'), t('فضة 999', '999 silver'), t('فضة 925', '925 silver'), t('999 بالدولار', '999 in dollars')], [[1, t('غرام', '1 g')], [10, t('10 غرام', '10 g')], [TOLA, t('تولة', 'Tola')], [TROY, t('أونصة', 'Ounce')], [100, t('100 غرام', '100 g')], [1000, t('كيلو', '1 kilo')]].map(([w, n]) => [n, silver(1, w), silver(0.925, w), silver(1, w, { cur: 'usd' })]), { note: t('السعر الخام من السوق العالمي بالدرهم قبل المصنعية والضريبة.', 'Raw world price in dirhams, before making charges and VAT.') }))
        + sec(t('شراء الفضة في الإمارات', 'Buying silver in the UAE'), `<p>${t('المشغولات الفضية مصنعيتها عالية مقارنة بقيمة المعدن، فقد يتجاوز ثمن القطعة ضعف قيمة الفضة فيها. للادخار انظر إلى السبائك 999، وقارن سعرها بالقيمة الخام في الجدول.', 'On silver jewellery the making charge is large next to the metal, so a piece can cost more than twice the silver in it. For saving, look at 999 bars and compare their price with the raw value in the table.')}</p><p>${t('الختم 925 يعني فضة إسترليني بنقاء 92.5%، و999 فضة خالصة.', 'The stamp 925 means sterling silver, 92.5% pure; 999 is fine silver.')}</p>`, { cls: 'prose' }),
      faq: [[t('كم سعر غرام الفضة اليوم في الإمارات؟', 'What is the silver rate per gram in Dubai today?'), t('الرقم أعلى الصفحة لغرام الفضة 999 بالدرهم، وتحته الإسترليني 925.', 'The number at the top is a gram of 999 silver in dirhams, with sterling 925 below it.')], [t('كم سعر كيلو الفضة اليوم؟', 'How much is 1 kg of silver in Dubai?'), t('آخر سطر في الجدول، بنقاء 999 و925.', 'It is the last row of the table, for 999 and 925.')]]
    });

    // ── Archive ──
    const months = new Map();
    for (const r of ctx.year) { const m = r.day.slice(0, 7); if (!months.has(m)) months.set(m, []); months.get(m).push(r.v); }
    const mRows = [...months].reverse().map(([m, v]) => [date(L, m + '-01', { month: 'long', year: 'numeric' }), fmt(Math.min(...v)), fmt(Math.max(...v)), fmt(v[v.length - 1]), fmt(v[v.length - 1] * 0.875)]);
    const dayLinks = ctx.dayPages.slice().reverse();
    add(L, 'history', {
      title: t('أرشيف أسعار الذهب في الإمارات: سعر الذهب يوماً بيوم', 'UAE Gold Price History: Daily and Monthly Rates in AED'),
      desc: t('سجل أسعار الذهب في الإمارات بالدرهم: أقل وأعلى سعر كل شهر خلال سنة، وصفحة لكل يوم بسعر الفتح والإغلاق لعيار 24 و22 و21 و18.', 'UAE gold price history in dirhams: the low, high and close of each month for a year, a daily table and a chart for 24K, 22K, 21K and 18K.'),
      h1: t('أرشيف أسعار الذهب في الإمارات', 'UAE Gold Price History'), crumbs: crumb(L, 'history', t('أرشيف الأسعار', 'Price archive')),
      hero: `<p class="lead">${t('سنة كاملة من سعر الذهب الخام بالدرهم، شهراً بشهر ويوماً بيوم.', 'A full year of raw gold in dirhams, month by month and day by day.')}</p>`,
      body: bl.chart(L, 24)
        + sec(t('أقل وأعلى سعر كل شهر', 'Low and high of each month'), table([t('الشهر', 'Month'), t('أقل عيار 24', '24K low'), t('أعلى عيار 24', '24K high'), t('إغلاق عيار 24', '24K close'), t('إغلاق عيار 21', '21K close')], mRows, { note: t('بالدرهم للغرام الخام، من لقطة يومية واحدة.', 'Dirhams per raw gram, from one reading a day.') }))
        + sec(t('السعر يوماً بيوم', 'Day by day'), table([t('اليوم', 'Day'), ...KS.map(k => kName(L, k))], dayLinks.slice(0, 30).map(d => [L === 'ar' ? `<a href="/history/${d.day}/">${shortDate(L, d.day)}</a>` : shortDate(L, d.day), ...KS.map(k => fmt(d.close * k / 24))])) + (L === 'ar' && dayLinks.length > 30 ? `<details><summary>أيام أقدم</summary><ul class="tiles">${dayLinks.slice(30).map(d => `<li><a href="/history/${d.day}/"><b>${date(L, d.day)}</b><span>عيار 21: ${fmt(d.close * 0.875)} درهم</span></a></li>`).join('')}</ul></details>` : ''))
        + `<p><a href="/assets/uae-gold-daily.csv" download>${t('نزّل السنة كاملة ملف CSV', 'Download the full year as CSV')}</a> ${t('(البيانات من Exchange API، ورخصتها CC0)', '(data: Exchange API, CC0 licence)')}</p>`
    });
  }

  // ── One page per archived day (Arabic) ──
  ctx.dayPages.forEach((d, i) => {
    const before = ctx.dayPages[i - 1], after = ctx.dayPages[i + 1], pct = before ? (d.close / before.close - 1) * 100 : null, D = date('ar', d.day);
    const dir = pct == null ? '' : Math.abs(pct) < 0.005 ? 'دون تغيّر عن اليوم السابق' : `ب${pct > 0 ? 'ارتفاع' : 'انخفاض'} ${fmt(Math.abs(pct))}% عن اليوم السابق`;
    const s = (ctx.hist.days || []).find(x => x.day === d.day), shop = s && bl.last(s);
    add('ar', `history/${d.day}`, {
      pair: false, lastmod: d.day, title: `سعر الذهب في الإمارات يوم ${D} بالدرهم`,
      desc: `أسعار الذهب في الإمارات يوم ${D}: أغلق عيار 21 عند ${fmt(d.close * 0.875)} درهم للغرام وعيار 24 عند ${fmt(d.close)} درهم${dir ? `، ${dir}` : ''}.`,
      h1: `سعر الذهب في الإمارات يوم ${D}`, crumbs: [['أرشيف الأسعار', '/history/'], [D, `/history/${d.day}/`]],
      hero: `<p class="big">${fmt(d.close * 0.875)} <small>درهم، إغلاق غرام عيار 21 الخام</small></p><p class="move">${dir ? `أغلق الذهب ${dir}. ` : ''}وتراوح عيار 24 خلال اليوم بين ${fmt(d.low)} و${fmt(d.high)} درهم.</p>`,
      body: sec(`أسعار العيارات يوم ${D}`, table(['العيار', 'الفتح', 'الأعلى', 'الأدنى', 'الإغلاق', ...(shop ? ['محلات دبي'] : [])], KS.map(k => [`عيار ${k}`, ...['open', 'high', 'low', 'close'].map(f => fmt(d[f] * k / 24)), ...(shop ? [fmt(shop['k' + k])] : [])]), { note: `بالدرهم للغرام الخام بتوقيت دبي، قبل المصنعية والضريبة.${shop ? ' العمود الأخير آخر سعر معلن لمحلات دبي (DGJG) في ذلك اليوم.' : ''}` }))
        + `<div class="share">${before ? `<a class="btn" href="/history/${before.day}/">اليوم السابق: ${shortDate('ar', before.day)}</a>` : ''}${after ? `<a class="btn" href="/history/${after.day}/">اليوم التالي: ${shortDate('ar', after.day)}</a>` : ''}<a class="btn main" href="/">سعر الذهب اليوم</a></div>`
        + sec('الأونصة والأوزان في ذلك اليوم', table(['العيار', '10 غرام', 'التولة', 'الأونصة'], KS.map(k => [`عيار ${k}`, ...[10, TOLA, TROY].map(w => fmt(d.close * k / 24 * w))])))
    });
  });

  // ── Dubai gold in rupees (English) ──
  for (const [cur, slug, name, people, w0, extra] of [
    ['INR', 'gold-rate-inr', 'Indian Rupees', 'India', 10, `<p>Flying home with gold? An eligible passenger who has lived abroad for more than a year can bring 40 g of jewellery duty-free if she is a woman, or 20 g otherwise. Above that, duty applies and can wipe out the saving. <a href="/en/how-much-gold-from-dubai-to-india/">How much gold you can carry from Dubai to India</a>.</p>`],
    ['PKR', 'gold-rate-pkr', 'Pakistani Rupees', 'Pakistan', TOLA, '<p>Pakistan’s own quoted rate can sit above or below this conversion, because local associations set it and duties and demand differ. Use this page to compare, not to predict what a jeweller in Karachi or Lahore will ask.</p>']]) {
    const rate = ctx.fx[cur]; if (!rate) continue;
    const R = (k, w = 1) => `<bdi data-fxr="${k}" data-w="${w}" data-cur="${cur}">${fmt((ctx.shop ? ctx.shop[k] : ctx.g24 * k / 24) * w * rate / 3.6725, 0)}</bdi>`;
    add('en', slug, {
      pair: false, title: cur === 'INR' ? 'Dubai Gold Rate in Indian Rupees (INR) Today: 22K & 24K' : 'Dubai Gold Rate in Pakistani Rupees (PKR) per Tola Today',
      desc: `Today’s Dubai gold rate converted to ${name}: 24K, 22K, 21K and 18K per gram, 8 g, 10 g and tola, from the published Dubai shop price.`,
      h1: `Dubai Gold Rate in ${name} Today`, crumbs: [['Dubai gold in ' + name, `/en/${slug}/`]],
      hero: `<p class="big">${R(22, w0)} <small>${cur} for ${cur === 'INR' ? '10 grams' : '1 tola'} of 22K at the Dubai shop rate</small></p><p class="lead">In dirhams: ${retail(22, w0)}. One dirham = ${fmt(rate / 3.6725)} ${cur}.</p>${notes('en')}`,
      body: sec(`Dubai gold in ${cur}`, table(['Karat', '1 g', '8 g', '10 g', '1 tola'], KS.map(k => [`<a href="/en/gold-${k}k/">${k}K</a>`, R(k), R(k, 8), R(k, 10), R(k, TOLA)]), { note: `Published Dubai shop price × the daily AED/${cur} reference rate. Making charges and 5% VAT are not included, and your bank or card will use its own rate. <a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>` }))
        + sec('Is it cheaper to buy in Dubai?', `<p>Compare like with like: the same karat, the same weight and the same day. Then add what the headline rate leaves out on both sides: the making charge, 5% VAT in the UAE, tax in ${people}, and customs duty when you land.</p>${extra}`, { cls: 'prose' }) + bl.share('en'),
      faq: [[`What is the 22K gold rate in Dubai in ${name} today?`, `The large number at the top shows it for ${cur === 'INR' ? '10 grams' : 'one tola'}. The table has 1 g, 8 g, 10 g and tola for each karat.`], ['Which exchange rate do you use?', `A daily reference rate for AED/${cur}. Exchange houses in the UAE quote their own, so a real transfer will differ slightly.`]]
    });
  }
  return out;
}
