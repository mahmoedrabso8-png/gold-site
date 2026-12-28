// Guides. Legal, tax and customs statements come from the official pages listed under each guide, with the day they
// were read. A guide exists in both languages unless its subject belongs to one group of readers.
import { T, date, ext, kName, list, STAMP, PURITY, url } from './core.mjs';

const FTA_LAW = 'https://tax.gov.ae/datafolder/Files/Legislation/2025/Federal%20Decree-Law%20No.%208%20of%202017%20and%20amendments%20-%20publishing%2028%2011%202025.pdf';
const FTA_FAQ = 'https://tax.gov.ae/en/faq.aspx?keyword=What+sectors+will+be+zero+rated';
const FTA_FIN = 'https://tax.gov.ae/DownloadOpenTextFile?fileUrl=en%2FVAT_VAT_Guides%2FFinancial_Services_VAT_Guide%2FFinancial_Services_VAT_Guide_VATGFS1_EN_07_2019_EN.pdf';
const FTA_TOUR = 'https://tax.gov.ae/en/services/tourist.VAT.refunds.aspx';
const UAE_TOUR = 'https://u.ae/en/information-and-services/finance-and-investment/taxation/vat/tax-refund-for-tourists';
const PLANET = 'https://planetpayment.ae/merchants/local-rules';
const UAE_CUST = 'https://u.ae/en/information-and-services/visiting-and-exploring-the-uae/Tourist-services-and-information/Customs-clearance';
const DXB_CUST = 'https://www.dubaicustoms.gov.ae/en/OpenData/Publications/PassengerCustomsGuide.pdf';
const DXB_MONEY = 'https://www.dubaicustoms.gov.ae/en/eServices/ServicesForIndividuals/ViewCustomsProcedure/Pages/DeclaringMoneyProcedure.aspx';
const NOW = '2026-12-27';

export function guidePages(ctx, ui, bl) {
  const { retail, raw, table, sec, faq, tiles, sources, move, notes } = ui;
  const out = [], index = { ar: [], en: [] };

  // g: {slug, title, desc, h1, lead, teaser, parts: [[heading, html], ...], faq, src, day, published, pair}
  const add = (L, group, g) => {
    index[L].push([group, url(L, g.slug), g.h1, g.teaser]);
    out.push({
      lang: L, slug: g.slug, pair: g.pair, title: g.title, desc: g.desc, h1: g.h1, cls: 'guide', lastmod: g.updated || NOW,
      article: { published: g.published, updated: g.updated || NOW },
      crumbs: [[T(L, 'الأدلة', 'Guides'), url(L, 'articles')], [g.h1, url(L, g.slug)]],
      hero: `<p class="lead">${g.lead}</p><p class="stamp">${T(L, `راجعه فريق التحرير يوم ${date('ar', g.updated || NOW)}`, `Reviewed by our editors on ${date('en', g.updated || NOW)}`)}</p>`,
      body: g.parts.map(([h, x]) => sec(h, x, { cls: 'prose' })).join('') + (g.src ? sources(L, g.day || NOW, g.src) : '') + faq(L, g.faq) + sec(T(L, 'السعر الآن', 'The price now'), table([T(L, 'العيار', 'Karat'), T(L, 'محلات دبي', 'Dubai shops'), T(L, 'ذهب خام', 'Raw gold')], [24, 22, 21, 18].map(k => [`<a href="${url(L, `gold-${k}k`)}">${kName(L, k)}</a>`, retail(k), raw(k)]), { note: T(L, 'بالدرهم للغرام قبل المصنعية والضريبة.', 'Dirhams per gram, before making charges and VAT.') })),
      faq: g.faq
    });
  };

  for (const L of ['ar', 'en']) {
    const t = (a, e) => T(L, a, e), a = (s, x) => `<a href="${url(L, s)}">${x}</a>`, buy = t('قبل الشراء', 'Before you buy'), tax = t('الضريبة والسفر', 'Tax and travel');

    add(L, buy, {
      slug: 'articles/first-time-gold-buying-mistakes', published: '2026-12-02', teaser: t('ستة أخطاء تكلفك أكثر من فرق السعر', 'Six mistakes that cost more than the price'),
      title: t('أخطاء شراء الذهب لأول مرة في الإمارات وكيف تتجنبها', 'First-Time Gold Buying in the UAE: 6 Mistakes to Avoid'),
      desc: t('ستة أخطاء شائعة عند شراء أول قطعة ذهب في الإمارات: المصنعية المخفية، والوزن بالفصوص، والفاتورة الناقصة، وغيرها، مع ما تفعله بدلاً منها.', 'Six common mistakes when buying your first gold in the UAE, from hidden making charges to weighing stones as gold, and what to do instead.'),
      h1: t('أخطاء شراء الذهب لأول مرة', 'First-time gold buying mistakes'),
      lead: t('أغلب ما يخسره المشتري الجديد لا يأتي من سعر الذهب، بل من أسئلة لم يطرحها.', 'Most of what a new buyer loses does not come from the gold price. It comes from questions nobody asked.'),
      parts: [
        [t('السؤال عن الإجمالي فقط', 'Asking only for the total'), `<p>${t('إذا سمعت رقماً واحداً فلن تعرف أين المشكلة. اطلب ثلاثة أرقام: سعر الغرام، والوزن الصافي، والمصنعية. سعر الغرام تعرفه من هنا، والوزن تراه على الميزان، فيبقى رقم واحد للتفاوض.', 'One number hides where the money goes. Ask for three: the gram price, the net weight and the making charge. You can check the first here and see the second on the scale, which leaves one to negotiate.')}</p>`],
        [t('دفع سعر الذهب مقابل الفصوص', 'Paying the gold price for stones'), `<p>${t('الأحجار والقطع المعدنية والميناء لها وزن. اسأل عن الوزن بعد استبعادها، وتأكد أنه المكتوب في الفاتورة.', 'Stones, clasps of other metals and enamel all weigh something. Ask for the weight without them and check that it is the one on the invoice.')}</p>`],
        [t('شراء قطعة مشغولة بنية الادخار', 'Buying ornate jewellery to save'), `<p>${t(`المصنعية والضريبة لا تعودان عند البيع. إن كان هدفك الادخار فالسبيكة أو السوار السادة أقرب إليه من طقم مزخرف. ${a('articles/gold-bars-vs-jewellery', 'السبائك أم المشغولات؟')}`, `The making charge and VAT do not come back when you sell. To save, a bar or a plain bangle makes more sense than an ornate set. ${a('articles/gold-bars-vs-jewellery', 'Bars or jewellery?')}`)}</p>`],
        [t('نسيان الختم', 'Skipping the stamp'), `<p>${t('ابحث عن الرقم داخل الخاتم أو على قفل السلسلة: 999 أو 916 أو 875 أو 750. إذا لم تجده فاسأل قبل الدفع لا بعده.', 'Look inside the ring or on the clasp for 999, 916, 875 or 750. If it is missing, ask before you pay, not after.')} ${a('articles/how-to-spot-fake-gold-hallmarks', t('معنى كل ختم', 'What each stamp means'))}.</p>`],
        [t('الخروج بفاتورة ناقصة', 'Leaving with a thin invoice'), list(t(['العيار والوزن الصافي.', 'سعر الغرام في يوم الشراء.', 'المصنعية رقماً منفصلاً.', 'الضريبة والرقم الضريبي للمحل.'], ['Karat and net weight.', 'The gram price on the day.', 'The making charge as its own line.', 'VAT and the shop’s tax number.'])) + `<p>${t('بدونها يصعب عليك الاستبدال أو البيع أو الشكوى.', 'Without these, exchanging, selling or complaining gets harder.')}</p>`],
        [t('عدم السؤال عن سعر الرجوع', 'Not asking what happens if you come back'), `<p>${t('اسأل قبل الشراء: كم تخصمون لو بعته لكم بعد سنة؟ وهل الاستبدال بلا خصم؟ إجابة المحل جزء من ثمن القطعة.', 'Ask before you buy: what do you deduct if I sell it back in a year? Is an exchange free of deductions? The answer is part of the price.')}</p>`]],
      faq: [[t('كم أدفع مصنعية لأول قطعة؟', 'How much making charge should I expect?'), t('يعتمد على التصميم. اختر قطعة سادة في أول شراء، وقارن مصنعيتها بين محلين على الأقل.', 'It depends on the design. For a first purchase pick a plain piece and compare the charge in at least two shops.')], [t('أي عيار أبدأ به؟', 'Which karat should I start with?'), t('عيار 21 للبس اليومي، وعيار 24 سبيكة للادخار.', '21K or 22K to wear every day, a 24K bar to save.')]]
    });

    add(L, buy, {
      slug: 'articles/making-charges-guide', published: '2026-11-22', teaser: t('الرقم الوحيد القابل للتفاوض', 'The one number you can negotiate'),
      title: t('المصنعية في الذهب: كم تكون في الإمارات وكيف تدفع أقل؟', 'Gold Making Charges in Dubai & UAE: How to Pay Less'),
      desc: t('ما هي المصنعية وكيف تُحسب في محلات الذهب بالإمارات، ومثال كامل بسعر اليوم، وخمس طرق لتقليلها قبل أن تدفع.', 'What gold making charges are, how UAE shops calculate them, a worked example at today’s price, and five ways to pay less.'),
      h1: t('المصنعية في الذهب: كيف تدفع أقل؟', 'Gold making charges: how to pay less'),
      lead: t('سعر الغرام تحدده السوق. المصنعية يحددها المحل، ولهذا يمكنك التفاوض عليها.', 'The market sets the gram price. The shop sets the making charge, so that is the part you can negotiate.'),
      parts: [
        [t('كيف تُحسب؟', 'How it is charged'), list(t(['<b>للغرام:</b> مبلغ يُضرب في وزن القطعة. هو الأشيع والأسهل في المقارنة.', '<b>للقطعة:</b> مبلغ واحد، ويكثر في القطع الخفيفة والمرصعة. اقسمه على الوزن لتقارن.', '<b>نسبة مئوية:</b> نسبة من قيمة الذهب، فتزيد كلما زاد السعر.'], ['<b>Per gram:</b> an amount times the weight. It is the most common and the easiest to compare.', '<b>Per piece:</b> one amount, common on light and stone-set pieces. Divide it by the weight to compare.', '<b>Percentage:</b> a share of the gold value, so it grows when gold rises.']))],
        [t('مثال بسعر اليوم', 'An example at today’s price'), `<p>${t(`سوار عيار 21 وزنه 20 غراماً ومصنعيته 15 درهماً للغرام: الذهب ${retail(21, 20)} درهم، والمصنعية 300 درهم، والإجمالي بعد ضريبة 5% يساوي ${retail(21, 20, { mc: 15, pct: 5 })} درهم.`, `A 20 gram 22K bangle at 15 dirhams a gram: gold ${retail(22, 20)}, making 300, and a total of ${retail(22, 20, { mc: 15, pct: 5 })} dirhams after 5% VAT.`)}</p><p>${t(`القطعة نفسها بمصنعية 10 دراهم تصبح ${retail(21, 20, { mc: 10, pct: 5 })} درهم، أي أقل بـ105 دراهم.`, `The same piece at 10 dirhams a gram comes to ${retail(22, 20, { mc: 10, pct: 5 })}, which is 105 dirhams less.`)} ${a('gold-calculator', t('احسب بأرقامك', 'Use your own numbers'))}.</p>`],
        [t('خمس طرق لتدفع أقل', 'Five ways to pay less'), list(t(['اسأل عن المصنعية قبل أن تُظهر إعجابك بالقطعة.', 'قارن التصميم نفسه في ثلاثة محلات. الفرق بينها أكبر مما تتوقع.', 'اختر القطع السادة، فالنقش اليدوي والحجارة أغلى ما في الفاتورة.', 'اشترِ قطعتين من محل واحد واطلب خصماً على مصنعيتهما.', 'اسأل عن عروض «بدون مصنعية»، وتأكد أن سعر الغرام فيها هو سعر اليوم.'], ['Ask about the making charge before you show that you love the piece.', 'Price the same design in three shops. The gap is wider than most people expect.', 'Choose plain pieces: hand engraving and stones are the expensive part.', 'Buy two pieces in one shop and ask for less on the making charge of both.', 'For “zero making charge” offers, check that the gram price is still today’s rate.']), 'ol')]],
      faq: [[t('هل المصنعية تُسترد عند البيع؟', 'Do I get making charges back when I sell?'), t('لا. يشتري المحل قيمة الذهب فقط.', 'No. The shop pays for the gold only.')], [t('هل على المصنعية ضريبة؟', 'Is VAT charged on making charges?'), t('في فاتورة المشغولات تُحسب 5% على الإجمالي، أي الذهب والمصنعية معاً.', 'On a jewellery invoice the 5% is applied to the total, gold and making charge together.')]]
    });

    add(L, buy, {
      slug: 'articles/gold-karats-difference', published: '2026-11-22', teaser: t('أيها للبس وأيها للادخار', 'Which to wear and which to keep'),
      title: t('الفرق بين عيارات الذهب 24 و22 و21 و18: أيها تختار؟', '24K vs 22K vs 21K vs 18K Gold: Which Should You Buy?'),
      desc: t('مقارنة عيارات الذهب الأربعة في الإمارات: نسبة الذهب والختم والصلابة والاستخدام، مع سعر غرام كل عيار اليوم.', 'The four gold karats sold in the UAE compared: purity, stamp, hardness and best use, with today’s gram price for each.'),
      h1: t('الفرق بين عيار 24 و22 و21 و18', '24K, 22K, 21K and 18K compared'),
      lead: t('العيار يقول كم جزءاً من 24 في القطعة ذهب. كلما زاد، زاد السعر وقلّت الصلابة.', 'The karat says how many parts in 24 are gold. The higher it is, the higher the price and the softer the piece.'),
      parts: [
        [t('المقارنة', 'Side by side'), table([t('العيار', 'Karat'), t('ذهب خالص', 'Pure gold'), t('الختم', 'Stamp'), t('الغرام اليوم', 'Gram today')], [24, 22, 21, 18, 14].map(k => [a(`gold-${k}k`, kName(L, k)), PURITY[k], STAMP[k], retail(k)]), { note: t('السعر بالدرهم من مجموعة دبي للذهب.', 'Price in dirhams from the Dubai Jewellery Group.') })],
        [t('أيها يناسبك؟', 'Which one fits you'), list(t(['<b>للادخار:</b> عيار 24 سبائك، لأن علاوتها قليلة.', '<b>للأعراس والطقم الهندي:</b> عيار 22.', '<b>للبس اليومي والأساور:</b> عيار 21، يجمع اللون والصلابة.', '<b>للألماس والذهب الأبيض والوردي:</b> عيار 18.'], ['<b>To save:</b> 24K bars, because the premium is small.', '<b>For weddings and Indian sets:</b> 22K.', '<b>For daily wear and bangles:</b> 21K or 22K, for colour with some strength.', '<b>For diamonds, white and rose gold:</b> 18K.']))],
        [t('هل عيار 18 أقل قيمة؟', 'Is 18K worth less?'), `<p>${t('غرامه أرخص لأن فيه ذهباً أقل، لا لأنه ذهب رديء. لكن عند البيع ستأخذ ثمن 75% من الوزن، فاحسبها قبل أن تعتبره ادخاراً.', 'A gram costs less because it holds less gold, not because the gold is poor. When you sell you are paid for 75% of the weight, so do that sum before you call it savings.')}</p>`]],
      faq: [[t('ما معنى ختم 916؟', 'What does 916 mean on gold?'), t('أن 91.6% من القطعة ذهب، وهو عيار 22.', 'That 91.6% of the piece is gold, which is 22K.')], [t('أيهما أفضل عيار 21 أم 22؟', 'Is 22K better than 21K?'), t('الفرق في نسبة الذهب نحو 4%. اختر التصميم والمصنعية الأفضل، فأثرهما على السعر أكبر غالباً.', 'They differ by about 4% in gold content. Design and making charge usually matter more to the price.')]]
    });

    add(L, buy, {
      slug: 'articles/gold-bars-vs-jewellery', published: '2026-11-22', teaser: t('ما يبقى لك عند البيع', 'What is left when you sell'),
      title: t('السبائك أم المشغولات للادخار في الإمارات؟ مقارنة بالأرقام', 'Gold Bars or Jewellery for Saving in the UAE?'),
      desc: t('كم يبقى لك عند بيع سبيكة وعند بيع مشغولات بالوزن نفسه؟ مقارنة المصنعية والضريبة والبيع، ومتى تختار السبيكة السويسرية أو المحلية.', 'How much you keep when you sell a bar and a piece of jewellery of the same weight: making charges, VAT, resale, and Swiss or local bars.'),
      h1: t('السبائك أم المشغولات للادخار؟', 'Gold bars or jewellery for saving?'),
      lead: t('القطعة التي تلبسها لها قيمة لا تُحسب بالدرهم. لكن إن كان السؤال عن الادخار وحده فالأرقام واضحة.', 'A piece you wear has a value no price can show. If the question is only about saving, though, the numbers are clear.'),
      parts: [
        [t('ما تدفعه فوق قيمة الذهب', 'What you pay on top of the gold'), table(['', t('سبيكة 24', '24K bar'), t('مشغولات', 'Jewellery')], [[t('الضريبة', 'VAT'), t('صفر إذا كان نقاؤها 99% فأكثر ومتداولة', 'Zero at 99%+ in a traded form'), '5%'], [t('المصنعية أو العلاوة', 'Making or premium'), t('قليلة، وتنخفض مع الوزن', 'Small, and falls with size'), t('من دراهم للغرام إلى أضعافها', 'From a few dirhams a gram to many times that')], [t('عند البيع', 'When you sell'), t('سعر قريب من الخام', 'Close to the raw price'), t('الخام ناقص خصم المحل', 'Raw, less the shop’s cut')]]).replace('class="tbl ', 'class="tbl words ')],
        [t('سويسرية أم محلية؟', 'Swiss or local?'), `<p>${t('النقاء واحد 999.9. العلامة السويسرية المعروفة علاوتها أعلى قليلاً ويقبلها أي محل في العالم. والسبيكة المحلية أوفر عند الشراء وتُباع بسهولة داخل الإمارات. إن كنت ستبيع هنا فالمحلية كافية، وإن كنت قد تسافر بها فالعلامة العالمية أريح.', 'The purity is the same, 999.9. A known Swiss brand has a slightly higher premium and is recognised anywhere. A local bar is cheaper to buy and easy to sell inside the UAE. If you will sell here, local is enough; if you may travel with it, a global brand is simpler.')}</p>`],
        [t('قواعد تحفظ قيمة السبيكة', 'Keeping a bar’s value'), list(t(['لا تفتح الغلاف. السبيكة المفتوحة قد تُفحص أو يُخصم من سعرها.', 'احتفظ بالفاتورة والشهادة في مكان غير مكان السبيكة.', 'اشترِ وزناً تستطيع بيعه: خمس سبائك 20 غراماً أسهل من واحدة 100 غرام إن احتجت جزءاً فقط.'], ['Leave the seal closed. An opened bar may be tested or discounted.', 'Keep the invoice and certificate somewhere other than the bar.', 'Buy a size you can sell: five 20 g bars are easier than one of 100 g if you need part of it.'])) + `<p>${a('gold-bars', t('أسعار كل الأوزان اليوم', 'Today’s price of every size'))}</p>`]],
      faq: [[t('ما أصغر سبيكة ذهب في الإمارات؟', 'What is the smallest gold bar I can buy in Dubai?'), t('تجد أوزاناً من غرام واحد أو أقل، لكن علاوتها للغرام هي الأعلى.', 'You will find 1 gram and smaller, but the premium per gram is the highest.')], [t('هل أخسر إذا بعت السبيكة في اليوم نفسه؟', 'Do I lose money if I sell a bar the same day?'), t('نعم، تخسر العلاوة وفرق الشراء والبيع. السبيكة ادخار لأشهر وسنوات.', 'Yes, the premium and the buy-sell gap. A bar is for months and years.')]]
    });

    add(L, buy, {
      slug: 'articles/how-to-spot-fake-gold-hallmarks', published: '2026-12-02', teaser: t('الأختام والفحص الذي يعتمد عليه', 'Stamps, and tests you can trust'),
      title: t('كيف تعرف الذهب الأصلي؟ الأختام 999 و916 و875 و750', 'How to Check Gold Is Real: Stamps 999, 916, 875 and 750'),
      desc: t('كيف تتأكد من الذهب قبل الشراء في الإمارات: معنى الأختام، وعلامات التحذير، والفحوصات التي يُعتمد عليها والتي لا تفيد.', 'How to check gold before you buy in the UAE: what the stamps mean, warning signs, and which tests help and which do not.'),
      h1: t('كيف تتأكد أن الذهب أصلي؟', 'How to check that gold is real'),
      lead: t('الختم والفاتورة أولاً، ثم الجهاز. تجارب المنزل لا تكفي للحكم على قطعة.', 'Stamp and invoice first, then a machine. Home tests are not enough to judge a piece.'),
      parts: [
        [t('ماذا يعني الرقم المحفور؟', 'What the engraved number means'), table([t('الختم', 'Stamp'), t('العيار', 'Karat'), t('ذهب خالص', 'Pure gold')], [['999 / 999.9', '24', '99.9%+'], ['916', '22', '91.6%'], ['875', '21', '87.5%'], ['750', '18', '75%']]) + `<p>${t('تجده داخل الخاتم أو على قفل السلسلة والسوار. ومعه غالباً علامة الصانع.', 'You will find it inside a ring or on the clasp of a chain or bangle, usually with the maker’s mark.')}</p>`],
        [t('علامات تستحق التوقف', 'Signs to stop at'), list(t(['سعر أقل بكثير من سعر اليوم المعلن.', 'أحرف مثل GP أو GF أو Plated، ومعناها مطلي.', 'لون مختلف عند الحواف أو مكان الاحتكاك.', 'بائع يرفض كتابة العيار والوزن في الفاتورة.'], ['A price far below the published rate.', 'Letters such as GP, GF or Plated, which mean a thin gold layer.', 'A different colour at the edges or where it rubs.', 'A seller who will not write the karat and weight on the invoice.']))],
        [t('الفحص الذي يُعتمد عليه', 'Tests worth trusting'), `<p>${t('جهاز الأشعة (XRF) الموجود عند كثير من المحلات يقرأ نسبة المعادن في ثوانٍ دون خدش القطعة. اطلب الفحص أمامك. المغناطيس يستبعد المزيّف المصنوع من الحديد فقط، لأن النحاس والتنغستن لا ينجذبان إليه. والعضّ والخل يفسدان القطعة ولا يثبتان شيئاً.', 'Many shops have an XRF machine that reads the metals in seconds without scratching. Ask to watch. A magnet rules out only iron fakes, since copper and tungsten are not magnetic. Biting and vinegar damage the piece and prove nothing.')}</p>`]],
      faq: [[t('هل الذهب بدون ختم مزيّف؟', 'Is unstamped gold always fake?'), t('ليس دائماً، فالقطع القديمة أو المصلّحة قد تفقد ختمها. لا تشترها قبل فحصها بالجهاز.', 'Not always; old or repaired pieces can lose the stamp. Do not buy one before a machine test.')], [t('ماذا أفعل إذا اكتشفت أن القطعة مغشوشة؟', 'What can I do if a piece turns out to be fake?'), t('ارجع إلى المحل بالفاتورة، فإن رفض فقدّم شكوى لحماية المستهلك في إمارتك.', 'Return to the shop with the invoice. If it refuses, complain to consumer protection in your emirate.')]]
    });

    add(L, buy, {
      slug: 'articles/how-gold-price-is-calculated', published: '2026-11-22', teaser: t('من الأونصة إلى فاتورتك', 'From the ounce to your invoice'),
      title: t('كيف يُحسب سعر الذهب في الإمارات؟ من الأونصة إلى الغرام', 'How Gold Prices Are Calculated in the UAE, Step by Step'),
      desc: t('خطوات حساب سعر غرام الذهب بالدرهم من سعر الأونصة العالمي: الدولار والدرهم والعيار، ثم سعر محلات دبي والمصنعية والضريبة، بأرقام اليوم.', 'How a gram of gold is priced in dirhams from the world ounce: the dollar peg, the karat, the Dubai shop rate, making charge and VAT, with today’s numbers.'),
      h1: t('كيف يُحسب سعر الذهب في الإمارات؟', 'How gold is priced in the UAE'),
      lead: t('أربع خطوات تفصل بين الرقم الذي تسمعه في الأخبار والرقم في فاتورتك.', 'Four steps separate the number on the news from the one on your invoice.'),
      parts: [
        [t('الخطوات بأرقام اليوم', 'The steps with today’s numbers'), list(t([`سعر الأونصة العالمي: ${raw(24, 31.1035, { cur: 'usd' })} دولار.`, `اقسمه على 31.1035 غرام واضربه في 3.6725 درهم للدولار: ${raw(24)} درهم لغرام عيار 24 الخام.`, `اضربه في نسبة العيار، مثلاً 0.875 لعيار 21: ${raw(21)} درهم.`, `سعر محلات دبي المعلن لعيار 21 هو ${retail(21)} درهم، ثم تضاف المصنعية وضريبة 5%.`], [`The world ounce: ${raw(24, 31.1035, { cur: 'usd' })} dollars.`, `Divide by 31.1035 grams and multiply by 3.6725 dirhams to the dollar: ${raw(24)} dirhams for a raw 24K gram.`, `Multiply by the karat’s purity, for example 0.9167 for 22K: ${raw(22)} dirhams.`, `The published Dubai shop price for 22K is ${retail(22)} dirhams; the making charge and 5% VAT come on top.`]), 'ol')],
        [t('من يحدد سعر محلات دبي؟', 'Who sets the Dubai shop price?'), `<p>${t('مجموعة دبي للذهب والمجوهرات (DGJG) تنشر سعراً مقترحاً لكل عيار عدة مرات في اليوم. وهو أعلى قليلاً من الخام، لأنه يغطي تكلفة تجار التجزئة.', 'The Dubai Jewellery Group (DGJG) publishes a suggested price for each karat several times a day. It sits slightly above raw gold because it covers the retail trade’s costs.')}</p>`],
        [t('ما الذي يحرك السعر؟', 'What moves the price'), `<p>${t('الدرهم مربوط بالدولار، فلا أثر لسعر الصرف في الإمارات. ما يحرك السعر هو الأونصة: الفائدة الأمريكية وقوة الدولار ومشتريات البنوك المركزية والتوتر السياسي.', 'The dirham is pegged to the dollar, so exchange rates do not matter inside the UAE. The ounce does the moving: US interest rates, the dollar’s strength, central bank buying and political tension.')}</p>`]],
      faq: [[t('لماذا يختلف السعر في موقعين؟', 'Why do two websites show different prices?'), t('غالباً لأن أحدهما يعرض الخام والآخر سعر المحلات، أو لأن وقت القراءة مختلف.', 'Usually because one shows raw gold and the other the shop rate, or because they were read at different times.')], [t('هل السعر المعلن ملزم للمحلات؟', 'Must shops follow the published price?'), t('هو سعر مقترح تعمل به المحلات عادةً. اسأل عن سعر الغرام وقارنه بالمعلن قبل الشراء.', 'It is a suggested price that shops usually follow. Ask for the gram price and compare it before you buy.')]]
    });

    add(L, t('عند البيع', 'When you sell'), {
      slug: 'articles/selling-used-gold', published: '2026-11-22', teaser: t('كيف تأخذ أفضل عرض', 'How to get the best offer'),
      title: t('كيف تبيع الذهب المستعمل في الإمارات بأفضل سعر؟', 'How to Sell Gold in Dubai & the UAE for the Best Price'),
      desc: t('خطوات بيع الذهب المستعمل في الإمارات: ماذا تحضر، وكيف يقيّم المحل قطعتك، ومتى يكون الاستبدال أفضل من البيع نقداً.', 'How to sell used gold in the UAE: what to bring, how a shop values it, how to compare offers, and when exchanging beats cash.'),
      h1: t('كيف تبيع الذهب المستعمل؟', 'How to sell your gold'),
      lead: t(`قيمة غرام عيار 21 الخام الآن ${raw(21)} درهم. كل عرض تسمعه يبدأ من هنا ثم ينقص.`, `A raw gram of 22K is worth ${raw(22)} dirhams right now. Every offer you hear starts there and goes down.`),
      parts: [
        [t('قبل أن تخرج من البيت', 'Before you leave home'), list(t(['افرز القطع حسب الختم، وزنها إن كان عندك ميزان دقيق.', 'احسب القيمة الخام لكل عيار، واكتب الرقم على ورقة.', 'خذ الفواتير الأصلية وبطاقة هويتك.'], ['Sort the pieces by stamp and weigh them if you have a precise scale.', 'Work out the raw value of each karat and write it down.', 'Take the original invoices and your ID.'])) + `<p>${a('used-gold-price', t('حاسبة صافي البيع', 'Sale calculator'))}</p>`],
        [t('داخل المحل', 'In the shop'), list(t(['اطلب أن يكون الوزن والفحص أمامك.', 'اسأل: بأي سعر غرام تحسب؟ وكم الخصم؟ رقمان منفصلان.', 'اخرج وخذ عرضاً ثانياً وثالثاً. العرض لا يضيع في نصف ساعة.'], ['Ask for the weighing and testing to happen in front of you.', 'Ask which gram price they use and what they deduct. Two separate numbers.', 'Leave and get a second and third offer. A fair offer will still be there in half an hour.']), 'ol')],
        [t('نقداً أم استبدال؟', 'Cash or exchange?'), `<p>${t('بعض المحلات تقلل الخصم إذا استبدلت بقطعة من عندها. هذا مفيد إن كنت ستشتري فعلاً، بشرط ألا ترتفع مصنعية القطعة الجديدة لتعوّض الخصم. احسب الاثنين معاً.', 'Some shops deduct less if you exchange for one of their pieces. That helps if you were going to buy anyway, as long as the new piece’s making charge has not gone up to make up for it. Work out both together.')}</p>`]],
      faq: [[t('أين أبيع الذهب في دبي؟', 'Where can I sell gold in Dubai?'), t('المحل الذي اشتريت منه أولاً، ثم محلان آخران في سوق الذهب بديرة للمقارنة.', 'Start with the shop you bought from, then compare two others in the Deira Gold Souk.')], [t('هل يخصم المحل الفصوص؟', 'Do shops deduct stones?'), t('نعم، يُحسب وزن الذهب وحده. اسأل عن الأحجار الثمينة وقيّمها منفصلة.', 'Yes, only the gold is weighed. Have valuable stones priced separately.')]]
    });

    add(L, tax, {
      slug: 'articles/gold-vat-uae', published: '2026-11-28', teaser: t('متى 5% ومتى صفر', 'When it is 5% and when zero'),
      title: t('ضريبة الذهب في الإمارات: متى 5% ومتى صفر؟', 'VAT on Gold in the UAE: When Is It 5% and When 0%?'),
      desc: t('ضريبة القيمة المضافة على الذهب في الإمارات كما تنص عليها الهيئة الاتحادية للضرائب: صفر على المعادن الاستثمارية بنقاء 99%، و5% على المشغولات.', 'VAT on gold in the UAE as set out by the Federal Tax Authority: 0% on investment metal of 99% purity, 5% on jewellery, and what to check on the invoice.'),
      h1: t('ضريبة القيمة المضافة على الذهب في الإمارات', 'VAT on gold in the UAE'),
      lead: t('الجواب القصير: سبيكة عيار 24 المتداولة عالمياً صفر، والمشغولات 5%.', 'The short answer: a 24K bar of the kind traded worldwide is zero-rated, and jewellery carries 5%.'),
      parts: [
        [t('الذهب الاستثماري: نسبة صفر', 'Investment gold: zero rate'), `<p>${t('تنص المادة 45 من المرسوم بقانون اتحادي رقم 8 لسنة 2017 على نسبة صفر للمعادن الثمينة الاستثمارية. ويعرّفها دليل الهيئة بأنها الذهب والفضة والبلاتين بنقاء 99% فأكثر وبشكل قابل للتداول في أسواق السبائك العالمية. الشرطان معاً مطلوبان.', 'Article 45 of Federal Decree-Law No. 8 of 2017 zero-rates investment precious metals. The tax authority’s guide defines them as gold, silver and platinum of 99% purity or more, in a form tradeable on global bullion markets. Both conditions must be met.')}</p>`],
        [t('المشغولات والعملات عيار 21 و22: ‏5%', 'Jewellery and 21K or 22K coins: 5%'), `<p>${t('نقاؤها أقل من 99%، فتخضع للنسبة الأساسية 5%، وتُحسب على إجمالي الفاتورة.', 'They are below 99% purity, so the standard 5% applies, on the invoice total.')}</p>`],
        [t('ما تتحقق منه في الفاتورة', 'What to check on the invoice'), list(t(['سطر مستقل للضريبة بنسبتها.', 'الرقم الضريبي للمحل (TRN).', 'نقاء السبيكة مكتوباً 999 أو 999.9 إن كانت بنسبة صفر.'], ['A separate VAT line with the rate.', 'The shop’s tax registration number (TRN).', 'The bar’s purity written as 999 or 999.9 if it is zero-rated.']))],
        [t('هل تعود الضريبة؟', 'Can you get it back?'), `<p>${t(`للسائح غير المقيم نعم، بشروط. ${a('vat-refund-on-gold-dubai-airport', 'خطوات الاسترداد في المطار')}. أما المقيم فلا يستردها، ولا تُحسب له عند البيع.`, `A non-resident tourist can, on conditions: ${a('vat-refund-on-gold-dubai-airport', 'how the airport refund works')}. A resident cannot, and it is not counted when you sell.`)}</p>`]],
      day: '2026-12-06', src: [[FTA_LAW, t('الهيئة الاتحادية للضرائب: المرسوم بقانون اتحادي رقم 8 لسنة 2017 وتعديلاته', 'Federal Tax Authority: Federal Decree-Law No. 8 of 2017, as amended')], [FTA_FAQ, t('الهيئة الاتحادية للضرائب: القطاعات الخاضعة لنسبة الصفر', 'Federal Tax Authority: zero-rated sectors')], [FTA_FIN, t('الهيئة الاتحادية للضرائب: دليل الخدمات المالية', 'Federal Tax Authority: Financial Services VAT Guide')]],
      faq: [[t('هل على سبائك الذهب ضريبة في الإمارات؟', 'Do you pay VAT on gold bars in Dubai?'), t('السبيكة بنقاء 99% فأكثر والمتداولة في أسواق السبائك بنسبة صفر.', 'A bar of 99% purity or more, in a form traded on bullion markets, is zero-rated.')], [t('هل ضريبة الذهب على المصنعية فقط؟', 'Is VAT only on the making charge?'), t('في المشغولات تُحسب على إجمالي ما تدفعه، أي الذهب والمصنعية.', 'On jewellery it applies to what you pay in total, gold and making charge.')]]
    });

    add(L, tax, {
      slug: 'vat-refund-on-gold-dubai-airport', published: '2026-11-24', teaser: t('للسياح: الشروط والخطوات والرسوم', 'For tourists: rules, steps and fees'),
      title: t('استرداد ضريبة الذهب في مطار دبي للسياح: الشروط والخطوات', 'VAT Refund on Gold at Dubai Airport: How It Works'),
      desc: t('كيف يسترد السائح ضريبة 5% على الذهب في الإمارات: حد 250 درهماً، ومهلة 90 يوماً، والرسوم المخصومة، والخطوات قبل تسليم الحقائب.', 'How tourists reclaim the 5% VAT on gold in the UAE: the AED 250 minimum, the 90-day limit, the fees deducted, and the steps before check-in.'),
      h1: t('استرداد ضريبة الذهب في مطار دبي', 'VAT refund on gold at Dubai Airport'),
      lead: t('للسائح غير المقيم فقط، ومن محل مسجل في النظام. اطلب نموذج الاسترداد قبل أن تدفع.', 'Only for non-resident tourists, and only from a shop registered in the scheme. Ask for the tax-free form before you pay.'),
      parts: [
        [t('الشروط', 'The rules'), table(['', t('الشرط', 'Rule')], [[t('من يستحق', 'Who qualifies'), t('سائح غير مقيم عمره 18 سنة فأكثر', 'A non-resident tourist aged 18 or over')], [t('الحد الأدنى', 'Minimum'), t('250 درهماً للعملية قبل الضريبة', 'AED 250 per purchase, before VAT')], [t('المهلة', 'Deadline'), t('90 يوماً من تاريخ الفاتورة', '90 days from the invoice date')], [t('بعد التصديق', 'After validation'), t('تغادر الدولة خلال 6 ساعات', 'Leave the UAE within 6 hours')], [t('النقد', 'Cash'), t('حتى 35,000 درهم، والبطاقة بلا حد', 'Up to AED 35,000; no limit by card')]]).replace('class="tbl ', 'class="tbl words ')],
        [t('الخطوات', 'The steps'), list(t(['اشترِ من محل مسجل وأعطه جواز سفرك ليصدر النموذج الإلكتروني.', 'احتفظ بالذهب والفاتورة في حقيبة اليد، ولا تستخدم القطعة قبل السفر.', 'في المطار اذهب إلى مكتب أو جهاز Planet قبل تسليم الحقائب، فقد يطلبون رؤية الذهب.', 'استلم المبلغ نقداً أو على بطاقتك.'], ['Buy from a registered shop and give your passport so it can issue the digital form.', 'Keep the gold and the invoice in your hand luggage, and do not use the piece before you fly.', 'At the airport go to the Planet desk or kiosk before you check in your bags; staff may ask to see the gold.', 'Take the refund in cash or on your card.']), 'ol')],
        [t('كم يصلك فعلاً؟', 'How much you actually receive'), `<p>${t('ليس كل الضريبة. صفحة الهيئة تذكر خصم 13% من قيمة الضريبة و3.60 درهم عن كل عملية، والبوابة الرسمية u.ae تذكر أنك تستلم 85% بعد رسم 4.80 درهم. اسأل عن الرقم الحالي عند الشراء.', 'Not all of the VAT. The tax authority’s page gives a deduction of 13% of the VAT plus AED 3.60 per transaction; the u.ae portal says you receive 85% after a fee of AED 4.80. Ask for the current figure when you buy.')}</p>`],
        [t('والسبائك؟', 'What about bars?'), `<p>${t('السبيكة بنسبة صفر لا ضريبة عليها لتستردها. الاسترداد يخص ما دفعت عليه 5%.', 'A zero-rated bar has no VAT to reclaim. The refund is for purchases that carried 5%.')} ${a('articles/gold-vat-uae', t('ضريبة الذهب بالتفصيل', 'VAT on gold in detail'))}.</p>`]],
      day: '2026-11-24', src: [[FTA_TOUR, t('الهيئة الاتحادية للضرائب: استرداد الضريبة للسياح', 'Federal Tax Authority: VAT refund for tourists')], [UAE_TOUR, t('u.ae: رد الضريبة للسياح', 'u.ae: tax refund for tourists')], [PLANET, t('Planet: قواعد التسوق المعفى في الإمارات', 'Planet: UAE tax-free shopping rules')]],
      faq: [[t('هل المقيم في الإمارات يسترد ضريبة الذهب؟', 'Can UAE residents claim the refund?'), t('لا، النظام للسائح غير المقيم.', 'No, the scheme is for non-resident tourists.')], [t('أين مكتب استرداد الضريبة في مطار دبي؟', 'Where is the VAT refund desk at Dubai Airport?'), t('قبل منطقة تسليم الحقائب في صالات المغادرة. ابحث عن شعار Planet، وصل مبكراً.', 'In departures, before baggage check-in. Look for the Planet sign and arrive early.')]]
    });

    add(L, tax, {
      slug: 'traveling-to-dubai-with-gold-customs', published: '2026-11-24', teaser: t('حد الإفصاح 60,000 درهم', 'The AED 60,000 declaration line'),
      title: t('السفر بالذهب من وإلى الإمارات: حد الإفصاح 60,000 درهم', 'Carrying Gold Into or Out of the UAE: AED 60,000 Rule'),
      desc: t('هل يوجد حد للذهب المسموح به في مطارات الإمارات؟ متى يجب الإفصاح، وكيف تفصح إلكترونياً، وما حكم المجوهرات الشخصية والسبائك.', 'Is there a limit on gold at UAE airports? When you must declare, how to do it online, and how jewellery and bars are treated.'),
      h1: t('السفر بالذهب من وإلى الإمارات', 'Carrying gold into or out of the UAE'),
      lead: t('لا يوجد في الصفحات الرسمية حد أقصى للوزن، بل قيمة يجب الإفصاح إذا تجاوزتها: 60,000 درهم.', 'The official pages set no maximum weight. They set a value above which you must declare: AED 60,000.'),
      parts: [
        [t('القاعدة', 'The rule'), `<p>${t('من يدخل الدولة أو يغادرها ومعه أكثر من 60,000 درهم نقداً أو ما يعادلها من أدوات مالية أو معادن ثمينة أو أحجار كريمة يجب أن يفصح. ذهبك يُجمع مع النقد الذي تحمله.', 'Anyone entering or leaving with more than AED 60,000 in cash, or its equivalent in financial instruments, precious metals or precious stones, must declare. Your gold is counted together with your cash.')}</p><p class="fact">${t(`بسعر الذهب الخام الآن، 60,000 درهم تعادل نحو <b>${ctx.g24 ? Math.round(60000 / (ctx.g24 * 0.875)) : '—'} غراماً</b> من عيار 21.`, `At the raw price now, AED 60,000 is about <b>${ctx.g24 ? Math.round(60000 / (ctx.g24 * 22 / 24)) : '—'} grams</b> of 22K.`)}</p>`],
        [t('المجوهرات الشخصية', 'Personal jewellery'), `<p>${t('مذكورة ضمن الأمتعة المعفاة من الرسوم. لكن قيمتها تدخل في حساب 60,000 درهم، فإن اقتربت من الحد فأفصح.', 'It is on the list of items admitted without duty. Its value still counts towards the AED 60,000, so declare if you are close to the line.')}</p>`],
        [t('كيف تفصح؟', 'How to declare'), list(t(['نموذج الإفصاح الجمركي في المطار.', 'تطبيق iDeclare من جمارك دبي قبل الوصول أو بعده.', 'تطبيق «أفصح» (Afseh) أو موقعه.'], ['The customs declaration form at the airport.', 'Dubai Customs’ iDeclare app, before or after you land.', 'The Afseh app or website.'])) + `<p>${t('من عمره أقل من 18 سنة يُضاف ما يحمله إلى حد ولي أمره. وتعتبر جمارك دبي عدم الإفصاح تهريباً.', 'What a traveller under 18 carries is added to a parent’s or guardian’s limit. Dubai Customs treats failing to declare as smuggling.')}</p>`],
        [t('ماذا تحمل معك؟', 'What to carry'), `<p>${t('الفاتورة والوزن والعيار في حقيبة اليد، وصورة للقطعة. وراجع قواعد البلد الذي تصل إليه، فهي التي تحدد الرسوم هناك.', 'The invoice, weight and karat in your hand luggage, with a photo of the piece. Check the rules of the country you land in, since those decide the duty there.')} ${L === 'en' ? a('how-much-gold-from-dubai-to-india', 'Dubai to India') + ' · ' + a('bringing-gold-from-dubai-to-usa', 'Dubai to the USA') : a('articles/gold-travel-egypt-customs', 'السفر بالذهب إلى مصر')}</p>`]],
      day: '2026-11-24', src: [[UAE_CUST, t('u.ae: التخليص الجمركي', 'u.ae: customs clearance')], [DXB_MONEY, t('جمارك دبي: الإفصاح عن الأموال', 'Dubai Customs: declaring money')], [DXB_CUST, t('جمارك دبي: دليل المسافرين', 'Dubai Customs: passenger guide')]],
      faq: [[t('كم غرام ذهب مسموح بالخروج به من الإمارات؟', 'How much gold can I carry out of Dubai?'), t('لا يوجد وزن محدد. أفصح إذا تجاوزت قيمة ما تحمله من ذهب ونقد 60,000 درهم.', 'No weight is set. Declare if your gold and cash together are worth more than AED 60,000.')], [t('هل أدفع رسوماً إذا أفصحت؟', 'Do I pay a fee when I declare?'), t('الإفصاح نفسه إجراء تسجيل. الرسوم، إن وجدت، تعتمد على نوع ما تحمله والغرض منه، فاسأل موظف الجمارك.', 'Declaring is a record, not a charge. Any duty depends on what you carry and why, so ask the customs officer.')]]
    });
  }

  // ── Guides for one group of readers ──
  add('ar', 'الضريبة والسفر', {
    slug: 'articles/gold-travel-egypt-customs', pair: false, published: '2026-11-28', teaser: 'للعائدين من الإمارات إلى مصر',
    title: 'السفر بالذهب من الإمارات إلى مصر: ما تقوله الجمارك المصرية', desc: 'هل يوجد حد بالجرامات للذهب عند دخول مصر؟ ما تنشره مصلحة الجمارك المصرية عن المجوهرات الشخصية، وحد الإفصاح عند مغادرة الإمارات.',
    h1: 'السفر بالذهب من الإمارات إلى مصر', lead: 'صفحة الجمارك المصرية لا تذكر حداً بالجرامات. المعيار عندها هو الاستعمال الشخصي.',
    parts: [
      ['عند مغادرة الإمارات', '<p>إذا تجاوزت قيمة ما تحمله من ذهب ونقد 60,000 درهم فأفصح قبل السفر. <a href="/traveling-to-dubai-with-gold-customs/">طريقة الإفصاح</a>.</p>'],
      ['عند دخول مصر', list(['المجوهرات الشخصية من الأمتعة الشخصية لغير المقيمين، بشرط ألا تكون بكمية توحي بالتجارة.', 'المشغولات الذهبية في قائمة السلع المقيدة: ما يزيد عن الاستعمال الشخصي يُعرض على مصلحة دمغ المصوغات والموازين.', 'تقدير الاستعمال الشخصي لموظف الجمارك، ويراعي مرات سفرك.'])],
      ['نصيحة عملية', '<p>البس قطعك المعتادة، واحمل فواتير الجديد، ولا تحمل ذهباً لغيرك. ستقرأ في مواقع كثيرة أرقاماً بالجرامات، ولم نجدها على الموقع الرسمي، فاسأل مصلحة الجمارك إن كانت كميتك كبيرة.</p>']],
    day: '2026-12-06', src: [['https://www.customs.gov.eg/Legislations/TravelAndTourism?travelAndTourismId=1', 'مصلحة الجمارك المصرية: الركاب'], [UAE_CUST, 'u.ae: التخليص الجمركي']],
    faq: [['كم جرام ذهب مسموح بدخوله مصر؟', 'الصفحة الرسمية لا تحدد وزناً. المعيار أن يكون للاستعمال الشخصي بكمية معقولة.'], ['هل أدفع جمارك على ذهبي الشخصي في مصر؟', 'المجوهرات الشخصية من الأمتعة الشخصية لغير المقيمين. ما زاد على ذلك يُعرض على الجهة الرقابية.']]
  });
  add('en', 'Tax and travel', {
    slug: 'how-much-gold-from-dubai-to-india', pair: false, published: NOW, teaser: 'The 40 g and 20 g rule, and the duty above it',
    title: 'How Much Gold Can I Carry From Dubai to India? 2026 Rules', desc: 'India’s 2026 baggage rules for gold jewellery from Dubai: 40 grams duty-free for women, 20 grams for others, who qualifies, and what happens above the limit.',
    h1: 'How much gold can you carry from Dubai to India?', lead: 'If you have lived abroad for more than a year: 40 grams of jewellery duty-free for a woman, 20 grams for anyone else. The old rupee caps are gone.',
    parts: [
      ['The duty-free limit', table(['Passenger', 'Jewellery, duty-free'], [['Women', '40 g'], ['Everyone else', '20 g']]) + '<p>The limit comes from India’s Baggage Rules, 2026, in force since 2 February 2026. It applies to residents returning to India and tourists of Indian origin who have lived abroad for over a year, and to jewellery in genuine baggage. It is a limit by weight; the earlier value caps of ₹100,000 and ₹50,000 no longer apply.</p>'],
      ['What it is worth today', `<p>40 grams of 22K is ${retail(22, 40)} dirhams at the Dubai shop rate, and 20 grams is ${retail(22, 20)}, before making charges and VAT.</p>`],
      ['Above the limit', '<p>Extra jewellery is not banned, but you must declare it and pay duty on the excess. India raised its gold import duty in 2026, and Business Today reported a rate of 15% in November. Duty at that level can wipe out the Dubai saving, so check the current rate before you buy more than your allowance.</p>'],
      ['Bars and coins are different', '<p>The allowance is for jewellery. Bars, coins and biscuits are not covered by it and follow separate duty and declaration rules.</p>'],
      ['Leaving the UAE', `<p>If your gold and cash together are worth more than AED 60,000, declare them when you leave. <a href="/en/traveling-to-dubai-with-gold-customs/">How to declare</a>. Keep the Dubai invoice with the weight and karat: Indian customs will want to see it.</p>`]],
    src: [['https://pib.gov.in/PressReleasePage.aspx?PRID=2222384', 'Government of India, Press Information Bureau: Baggage Rules, 2026'], ['https://www.khaleejtimes.com/uae/how-much-gold-jewellery-can-nris-uae-take-to-india', 'Khaleej Times: gold jewellery NRIs can take to India'], ['https://www.businesstoday.in/latest/trends/photo/how-much-gold-can-you-bring-from-dubai-40g-for-women-20g-for-others-566265-2026-11-07', 'Business Today, 7 November 2026: gold from Dubai']],
    faq: [['Can a man carry 40 grams of gold from Dubai to India?', 'Duty-free, no. The allowance for passengers other than women is 20 grams of jewellery.'], ['Can I carry a gold bar from Dubai to India?', 'Bars are outside the jewellery allowance. Declare the bar and expect to pay duty.'], ['Do children get a gold allowance?', 'The rule separates female passengers (40 g) from others (20 g) and requires more than a year abroad. Ask Indian customs before relying on a child’s allowance.']]
  });
  add('en', 'Tax and travel', {
    slug: 'bringing-gold-from-dubai-to-usa', pair: false, published: '2026-11-24', teaser: 'What to declare at both ends',
    title: 'Bringing Gold From Dubai to the USA: Customs Guide', desc: 'Bringing gold from Dubai to the USA: the AED 60,000 declaration when you leave, CBP Form 6059B when you land, exemptions, and cash over $10,000.',
    h1: 'Bringing gold from Dubai to the USA', lead: 'There is no weight limit on the pages we read. There are two declarations: one leaving the UAE and one landing in the US.',
    parts: [
      ['Leaving the UAE', '<p>Declare if your cash, precious metals and stones together are worth more than AED 60,000. <a href="/en/traveling-to-dubai-with-gold-customs/">How to declare</a>.</p>'],
      ['Landing in the US', list(['List everything you bought abroad on CBP Form 6059B, with prices.', 'Gold coins, medals and bullion may be brought in, except items tied to sanctioned countries.', 'The personal exemption is $200, $800 or $1,600 depending on where you have been. Check which applies to your trip.', 'More than $10,000 in currency also needs FinCEN Form 105.'])],
      ['Duty', '<p>The 2026 US tariff schedule lists gold bullion (heading 7108.12.10) as free of duty. Jewellery has its own rates, so look yours up or ask CBP before you buy an expensive piece. An item you do not declare can be forfeited.</p>'],
      ['Before you buy', `<p>Work out the full Dubai cost first: gram price, making charge and VAT, less any tourist refund. <a href="/en/gold-calculator/">Calculator</a> · <a href="/en/vat-refund-on-gold-dubai-airport/">VAT refund</a> · <a href="/en/is-gold-cheaper-in-dubai-than-usa/">Is gold cheaper in Dubai?</a></p>`]],
    day: '2026-11-24', src: [[UAE_CUST, 'u.ae: customs clearance'], [DXB_CUST, 'Dubai Customs: passenger guide'], ['https://www.cbp.gov/travel/us-citizens/know-before-you-go/prohibited-and-restricted-items', 'CBP: prohibited and restricted items'], ['https://www.cbp.gov/travel/us-citizens/know-before-you-go/what-expect-when-you-return', 'CBP: what to expect when you return'], ['https://www.cbp.gov/travel/international-visitors/money-monetary-instruments', 'CBP: money and monetary instruments'], ['https://hts.usitc.gov/reststop/file?filename=Chapter+71&release=2026HTSRev14', 'USITC: tariff schedule 2026, chapter 71']],
    faq: [['How much gold can I bring from Dubai to the USA?', 'The CBP pages we read set no quantity limit. Everything you bought must be declared on Form 6059B.'], ['Is there duty on gold bars entering the US?', 'The 2026 tariff schedule lists gold bullion as duty-free. You still have to declare it.']]
  });
  add('en', 'Before you buy', {
    slug: 'is-gold-cheaper-in-dubai-than-usa', pair: false, published: '2026-11-24', teaser: 'Where the saving comes from',
    title: 'Is Gold Cheaper in Dubai? What the Saving Really Is', desc: 'The metal costs the same everywhere. What makes gold cheaper or dearer in Dubai is VAT, making charges and customs at home. How to compare properly.',
    h1: 'Is gold cheaper in Dubai?', lead: 'The metal itself is priced in one world market. The difference is in what gets added to it.',
    parts: [
      ['Start from the same gram', `<p>A raw 22K gram is ${raw(22)} dirhams, or ${raw(22, 1, { cur: 'usd' })} dollars, right now. The Dubai shop rate is ${retail(22)} dirhams. Put your home jeweller’s gram price beside these two.</p>`],
      ['What can make Dubai cheaper', list(['Low making charges, because hundreds of shops compete and bargaining is normal.', '0% VAT on bullion of 99% purity or more, and 5% on jewellery, which tourists can partly reclaim.', 'No import duty built into the shop price, unlike in countries that tax gold imports.'])],
      ['What can eat the saving', list(['Customs duty when you land. <a href="/en/how-much-gold-from-dubai-to-india/">India</a> and the <a href="/en/bringing-gold-from-dubai-to-usa/">USA</a> have their own rules.', 'Your card’s exchange rate and foreign transaction fee.', 'A shop back home that pays less for a brand it does not know.'])],
      ['How to compare in two minutes', `<p>Same karat, same weight, same day. Take the total on each side after making charge and tax, and divide by the grams of pure gold. <a href="/en/gold-shop-comparison/">The comparison tool</a> does it for you.</p>`]],
    day: '2026-11-24', src: [[FTA_FIN, 'Federal Tax Authority: Financial Services VAT Guide'], [FTA_TOUR, 'Federal Tax Authority: VAT refund for tourists'], [PLANET, 'Planet: UAE tax-free shopping rules']],
    faq: [['Is 22K gold cheaper in Dubai than in India?', 'It often is before duty, because India taxes gold imports. Within the duty-free jewellery allowance the saving can be real; above it, duty can cancel it.'], ['Is there tax on gold in Dubai?', '5% VAT on jewellery and 0% on investment-grade bullion.']]
  });

  // ── Index ──
  for (const L of ['ar', 'en']) {
    const groups = [...new Set(index[L].map(x => x[0]))];
    out.push({
      lang: L, slug: 'articles', title: T(L, 'أدلة الذهب في الإمارات: الشراء والبيع والضريبة والسفر', 'UAE Gold Guides: Buying, Selling, VAT and Travel'),
      desc: T(L, 'أدلة قصيرة لمن يشتري أو يبيع الذهب في الإمارات: المصنعية والعيارات والأختام والسبائك والضريبة واسترداد السياح والسفر بالذهب.', 'Short guides for buying and selling gold in the UAE: making charges, karats, stamps, bars, VAT, tourist refunds and travelling with gold.'),
      h1: T(L, 'أدلة الذهب في الإمارات', 'UAE gold guides'), crumbs: [[T(L, 'الأدلة', 'Guides'), url(L, 'articles')]],
      hero: `<p class="lead">${T(L, 'كل ما تحتاجه قبل أن تدخل محل ذهب، مكتوب لمن يعيش في الإمارات أو يزورها.', 'What you need before you walk into a gold shop, written for people who live in or visit the UAE.')}</p>`,
      body: groups.map(g => sec(g, tiles(index[L].filter(x => x[0] === g).map(x => x.slice(1))))).join('')
    });
  }
  return out;
}
