// Where gold is sold: all emirates, the Dubai Gold Souk, Sharjah and Abu Dhabi. Place facts carry the day we checked
// them and the page they come from.
import { KS, T, kName, list, url } from './core.mjs';

const CHECKED = '2026-12-27';
const SRC = {
  metro: ['https://www.propertyfinder.ae/blog/how-to-go-to-gold-souk-dubai-by-metro/', 'Property Finder: Gold Souk by metro'],
  souk: ['https://gulfnews.com/magical-dubai/culture-and-history/dubais-gold-souk-everything-you-need-to-know-before-you-visit-1.1989733', 'Gulf News: Dubai’s Gold Souk'],
  emirates: ['https://www.emirates.com/au/english/dubai-experience/activities/2149/gold-and-spice-sou/', 'Emirates: Gold and Spice Souks'],
  blue: ['https://www.bayut.com/mybayut/blue-souk-sharjah', 'Bayut: Sharjah Central Souk'],
  blueGn: ['https://gulfnews.com/uae/why-gold-jewellery-shoppers-throng-sharjah-central-souq-1.103455310', 'Gulf News: Sharjah Central Souq'],
  wam: ['https://www.wam.ae/en/article/b42pk2g-sharjah-gold-souqs-chart-journey-through-time-and', 'WAM: Sharjah gold souqs'],
  zayed: ['https://www.bayut.com/mybayut/madinat-zayed-shopping-centre', 'Bayut: Madinat Zayed Shopping Centre & Gold Centre'],
  zayedGn: ['https://gulfnews.com/amp/story/uae%2Fmadinat-zayed-an-area-of-abu-dhabi-literally-awash-with-colour-1.626476', 'Gulf News: Madinat Zayed'],
  ajman: ['https://visit-ajman.ae/en/destinations/shopping/gold-souq', 'Visit Ajman: Gold Souq'],
  rak: ['https://visitrasalkhaimah.com/blog/guide-to-buying-gold-in-the-uae/', 'Visit Ras Al Khaimah: buying gold']
};

export function marketPages(ctx, ui, bl) {
  const { retail, move, notes, board, table, sec, faq, tiles, sources, liveDesc } = ui;
  const out = [];
  const add = (L, slug, name, p) => out.push({ lang: L, slug, ...p, crumbs: [...(slug === 'uae-gold-markets' ? [] : [[T(L, 'أسواق الذهب', 'Gold souks'), url(L, 'uae-gold-markets')]]), [name, url(L, slug)]], body: p.body + faq(L, p.faq) });

  for (const L of ['ar', 'en']) {
    const t = (a, e) => T(L, a, e), u = s => url(L, s), a = (s, x) => `<a href="${u(s)}">${x}</a>`;
    const src = keys => sources(L, CHECKED, keys.map(k => SRC[k]));
    const hours = t('المواعيد معتادة وليست مضمونة، وتتغير في رمضان والعطلات. اتصل بالمحل إن كان مشوارك طويلاً.', 'These are usual hours, not guaranteed, and they change in Ramadan and on holidays. Call the shop first if you are coming far.');
    const before = sec(t('قبل أن تدفع', 'Before you pay'), list(t([
      'افتح سعر اليوم على هاتفك واسأل المحل عن سعر الغرام للعيار نفسه. يجب أن يتطابقا أو يتقاربا جداً.',
      'اطلب المصنعية رقماً منفصلاً للغرام أو للقطعة، وقارنها في محلين أو ثلاثة. هنا يكون التفاوض.',
      'ابحث عن الختم: 999 لعيار 24، و916 لعيار 22، و875 لعيار 21، و750 لعيار 18.',
      `خذ فاتورة فيها العيار والوزن الصافي والمصنعية والضريبة، واحسب الإجمالي قبلها في ${a('gold-calculator', 'الحاسبة')}.`], [
      'Open today’s rate on your phone and ask the shop for its gram price in the same karat. They should match or be very close.',
      'Ask for the making charge as a separate number, per gram or per piece, and compare two or three shops. That is where you bargain.',
      'Look for the stamp: 999 for 24K, 916 for 22K, 875 for 21K, 750 for 18K.',
      `Get an invoice with the karat, net weight, making charge and VAT, and work out the total first in the ${a('gold-calculator', 'calculator')}.`])), { cls: 'prose' });
    const others = skip => sec(t('أسواق أخرى', 'Other souks'), tiles([
      ['dubai-gold-souk', t('سوق الذهب في ديرة، دبي', 'Gold Souk, Deira, Dubai'), t('المترو والمواعيد', 'Metro and hours')],
      ['gold-price-sharjah', t('الذهب في الشارقة', 'Gold in Sharjah'), t('السوق الأزرق والرولة', 'Blue Souk and Rolla')],
      ['gold-price-abu-dhabi', t('الذهب في أبوظبي', 'Gold in Abu Dhabi'), t('مركز الذهب بمدينة زايد', 'Madinat Zayed Gold Centre')],
      ['uae-gold-markets', t('كل الإمارات', 'All emirates'), t('عجمان ورأس الخيمة وغيرها', 'Ajman, Ras Al Khaimah and more')]].filter(x => x[0] !== skip).map(([s, n, d]) => [u(s), n, d])));
    const live = (ar, en) => liveDesc(L, t(ar, en), t(ar, en).replace(/\{s/g, '{r'), t(ar, en).replace(/\{d\}/g, t('اليوم', 'today')).replace(/ ?(بـ|AED )?\{[^}]+\}/g, ''));
    const priceNote = `<p class="note">${t('سعر الغرام المعلن من مجموعة دبي للذهب، وهو مرجع المحلات في كل الإمارات. قبل المصنعية والضريبة.', 'The gram rate published by the Dubai Jewellery Group, which shops across the emirates use as their reference. Before making charges and VAT.')}</p>`;

    // ── Sharjah ──
    add(L, 'gold-price-sharjah', t('الشارقة', 'Sharjah'), {
      title: t('سعر الذهب اليوم في الشارقة: عيار 21 و22 و24 و18 بالدرهم', 'Gold Rate in Sharjah Today: 22K, 24K, 21K & Gold Souks'),
      ...live('سعر الذهب اليوم في الشارقة {d}: عيار 21 بـ {s21} درهم، عيار 22 بـ {s22}، عيار 24 بـ {s24}. وأين تشتري: السوق الأزرق وسوق الرولة ومركز الذهب.', 'Gold rate in Sharjah, {d}: 22K AED {s22}, 24K AED {s24}, 21K AED {s21} per gram. Plus where to buy: the Blue Souk, Rolla and the Gold Centre.'),
      h1: t('سعر الذهب اليوم في الشارقة', 'Gold Rate in Sharjah Today'),
      hero: move(L, t(21, 22)) + board(L) + notes(L),
      body: `${sec(t('هل الذهب في الشارقة أرخص من دبي؟', 'Is gold cheaper in Sharjah than in Dubai?'), `<p>${t('سعر الغرام نفسه، لأن محلات الشارقة تعمل على السعر اليومي ذاته. ما قد تجده أقل هو المصنعية، خصوصاً في المحلات الصغيرة. فرق 5 دراهم للغرام يوفر لك 105 دراهم على قطعة وزنها 20 غراماً بعد حساب الضريبة.', 'The gram costs the same, because Sharjah shops work from the same daily rate. What can be lower is the making charge, especially in smaller shops. A difference of 5 dirhams a gram saves you 105 dirhams on a 20 gram piece, VAT included.')}</p>${bl.making(L)}`)}
${sec(t('أين تشتري الذهب في الشارقة؟', 'Where to buy gold in Sharjah'), `<h3>${t('السوق المركزي (السوق الأزرق)', 'Central Souq (Blue Souk)')}</h3><p>${t('على شارع الملك فيصل في المجاز بجوار بحيرة خالد. افتُتح عام 1978 وتعرفه من البلاط الأزرق على واجهته. محلات الذهب في الطابق الأرضي، وبعضها يصنع التصميم الذي تحضره معك.', 'On King Faisal Street in Al Majaz, beside Khalid Lagoon. It opened in 1978 and you will know it by the blue tiles. The gold shops are on the ground floor, and some will make a piece from your own sketch.')}</p><p>${t('يفتح يومياً من 10 صباحاً إلى 10:30 مساءً تقريباً، ويوم الجمعة من 4 عصراً. كثير من المحلات تغلق ساعات بعد الظهر.', 'It is usually open daily from 10:00 to 22:30, and from 16:00 on Fridays. Many shops close for a few hours in the afternoon.')}</p>
<h3>${t('سوق الذهب في الرولة ومركز الذهب', 'Rolla gold market and the Gold Centre')}</h3><p>${t('سوق الرولة قريب من ساحة الرولة، ومحلاته متلاصقة فتسهل المقارنة. ومركز الذهب يجمع فروع العلامات الكبيرة. الاثنان خيار جيد إن كنت تبحث عن عيار 22 والأطقم الهندية.', 'The Rolla market sits by Rolla Square with shops side by side, so comparing is quick. The Gold Centre gathers branches of the big chains. Both are good places for 22K and Indian bridal sets.')}</p><p class="note">${hours}</p>`, { cls: 'prose' })}
${before}${bl.chart(L, t(21, 22))}${others('gold-price-sharjah')}${src(['blue', 'blueGn', 'wam'])}${bl.share(L)}`,
      faq: [
        [t('كم سعر الذهب عيار 21 اليوم في الشارقة؟', 'What is the 22K gold rate in Sharjah today?'), t('هو السعر الظاهر في اللوحة أعلى الصفحة: السعر اليومي المعلن نفسه المستخدم في دبي وباقي الإمارات، قبل المصنعية والضريبة.', 'It is on the board at the top of the page: the same published daily rate used in Dubai and the rest of the UAE, before making charges and VAT.')],
        [t('أين يقع سوق الذهب في الشارقة؟', 'Where is the gold souk in Sharjah?'), t('أشهرها السوق المركزي (الأزرق) على شارع الملك فيصل في المجاز، ثم سوق الذهب في الرولة ومركز الذهب.', 'The best known is the Central Souq (Blue Souk) on King Faisal Street in Al Majaz. Rolla gold market and the Gold Centre are the other two.')],
        [t('متى تفتح محلات الذهب في الشارقة يوم الجمعة؟', 'When do Sharjah gold shops open on Friday?'), t('السوق المركزي يفتح يوم الجمعة نحو 4 عصراً حتى 10:30 مساءً.', 'The Central Souq opens around 16:00 on Fridays and closes around 22:30.')]]
    });

    // ── Abu Dhabi ──
    add(L, 'gold-price-abu-dhabi', t('أبوظبي', 'Abu Dhabi'), {
      title: t('سعر الذهب اليوم في أبوظبي: عيار 21 و22 و24 و18 بالدرهم', 'Gold Rate in Abu Dhabi Today: 22K, 24K, 21K & Gold Souk'),
      ...live('سعر الذهب اليوم في أبوظبي {d}: عيار 21 بـ {s21} درهم، عيار 22 بـ {s22}، عيار 24 بـ {s24}. ومواعيد مركز الذهب في مدينة زايد وكيف تصل إليه.', 'Gold rate in Abu Dhabi, {d}: 22K AED {s22}, 24K AED {s24}, 21K AED {s21} per gram, with the Madinat Zayed Gold Centre’s hours and location.'),
      h1: t('سعر الذهب اليوم في أبوظبي', 'Gold Rate in Abu Dhabi Today'),
      hero: move(L, t(21, 22)) + board(L) + notes(L),
      body: `${sec(t('أين سوق الذهب في أبوظبي؟', 'Where is the gold souk in Abu Dhabi?'), `<p>${t('داخل مركز مدينة زايد للتسوق والذهب، في شارع سلطان بن زايد الأول بمنطقة الدانة، بين شارعي المطار والمرور. فيه أكثر من 70 محل ذهب تحت سقف واحد مكيّف، فالمقارنة فيه أسهل من التنقل بين المولات.', 'Inside the Madinat Zayed Shopping and Gold Centre on Sultan bin Zayed the First Street in Al Danah, between Airport Road and Murour Road. It has more than 70 gold shops under one air-conditioned roof, which makes comparing easier than driving between malls.')}</p>${table([t('مركز الذهب بمدينة زايد', 'Madinat Zayed Gold Centre'), t('يفتح', 'Opens'), t('يغلق', 'Closes')], [[t('الاثنين إلى الخميس', 'Monday to Thursday'), '9:00', '22:30'], [t('الجمعة إلى الأحد', 'Friday to Sunday'), '9:00', '24:00']])}<p class="note">${hours}</p>`, { cls: 'prose' })}
${sec(t('كم يصبح الغرام في أبوظبي بعد المصنعية؟', 'What a gram costs in Abu Dhabi with the making charge'), bl.making(L) + `<p>${t('محلات المولات الكبيرة تدفع إيجاراً أعلى، وقد يظهر ذلك في المصنعية. جرّب التصميم نفسه في مركز الذهب قبل أن تقرر.', 'Shops in the large malls pay higher rent, and it can show in the making charge. Price the same design at the Gold Centre before you decide.')}</p>`)}
${before}${bl.chart(L, t(21, 22))}${others('gold-price-abu-dhabi')}${src(['zayed', 'zayedGn'])}${bl.share(L)}`,
      faq: [
        [t('كم سعر الذهب اليوم في أبوظبي عيار 21؟', 'What is the gold rate in Abu Dhabi today?'), t('في اللوحة أعلى الصفحة. تعمل محلات أبوظبي على السعر المعلن نفسه في دبي، ثم تضيف مصنعيتها والضريبة.', 'It is on the board at the top. Abu Dhabi shops work from the same published rate as Dubai, then add their making charge and VAT.')],
        [t('هل الذهب في أبوظبي أغلى من دبي؟', 'Is gold more expensive in Abu Dhabi than in Dubai?'), t('سعر الغرام واحد. الذي قد يختلف هو المصنعية، والفرق بين محل وآخر داخل المدينة أكبر عادةً من الفرق بين المدينتين.', 'The gram costs the same. Making charges can differ, and usually more between two shops in one city than between the two cities.')],
        [t('هل مركز الذهب في مدينة زايد مفتوح يوم الجمعة؟', 'Is the Madinat Zayed Gold Centre open on Fridays?'), t('نعم، من 9 صباحاً حتى منتصف الليل تقريباً من الجمعة إلى الأحد.', 'Yes, usually from 9:00 until about midnight from Friday to Sunday.')]]
    });

    // ── Dubai Gold Souk ──
    add(L, 'dubai-gold-souk', t('سوق الذهب في دبي', 'Dubai Gold Souk'), {
      title: t('سوق الذهب في دبي (ديرة): المواعيد والمترو وكيف تشتري', 'Dubai Gold Souk: Timings, Metro and How to Buy (Deira)'),
      desc: t('مواعيد سوق الذهب في ديرة بدبي وأقرب محطة مترو، وكيف تقارن المصنعية بين أكثر من 300 محل، مع سعر الذهب المعلن اليوم.', 'Dubai Gold Souk opening hours, the nearest metro stations, how to compare making charges across 300+ shops, and today’s published gold rate.'),
      h1: t('سوق الذهب في دبي: المواعيد والوصول والشراء', 'Dubai Gold Souk: hours, getting there and buying'),
      hero: `<p class="lead">${t(`السعر الذي ستسمعه في السوق اليوم: غرام عيار 21 بـ${retail(21)} درهم وعيار 22 بـ${retail(22)} درهم، قبل المصنعية والضريبة.`, `The rate you will hear in the souk today: ${retail(22)} dirhams a gram for 22K and ${retail(24)} for 24K, before making charges and VAT.`)}</p>${notes(L)}`,
      body: `${sec(t('المواعيد', 'Opening hours'), `<p>${t('تفتح معظم المحلات نحو 10 صباحاً وتغلق نحو 10 مساءً. بعضها يغلق في أول العصر، وكثير منها لا يبدأ يوم الجمعة إلا بعد الظهر.', 'Most shops open around 10:00 and close around 22:00. Some close in the early afternoon, and many start only after midday on Fridays.')}</p><p>${t('المساء أبرد وأجمل للزيارة، وأول المساء في منتصف الأسبوع أهدأ للمساومة من ليالي العطلة.', 'Evenings are cooler and prettier, and early evening in midweek is quieter for bargaining than a weekend night.')}</p><p class="note">${hours}</p>`, { cls: 'prose' })}
${sec(t('كيف تصل؟', 'Getting there'), list(t(['<b>المترو:</b> الخط الأخضر. محطة سوق الذهب (المخرج 1) أو محطة الراس (المخرج 2)، ثم دقائق مشياً.', '<b>العبرة:</b> من بر دبي عبر الخور إلى ديرة، ثم مشياً مروراً بسوق التوابل.', '<b>السيارة:</b> المواقف قليلة وقت الذروة، فالمترو أو التاكسي أسهل.'], ['<b>Metro:</b> Green Line. Gold Souq station (Exit 1) or Al Ras station (Exit 2), then a few minutes on foot.', '<b>Abra:</b> cross the Creek from Bur Dubai to Deira and walk through the Spice Souk.', '<b>Car:</b> parking is scarce at busy hours, so the metro or a taxi is easier.'])), { cls: 'prose' })}
${sec(t('ماذا ستدفع فعلاً؟', 'What you will actually pay'), bl.making(L) + `<p>${t('السوق يضم أكثر من 300 محل، وهذه ميزته: التصميم نفسه في ثلاثة محلات خلال ربع ساعة. ابدأ بسؤال واحد، «كم المصنعية للغرام؟»، ولا تساوم على السعر الإجمالي قبل أن تعرفه.', 'The souk has more than 300 shops, and that is its advantage: the same design in three shops within fifteen minutes. Start with one question, “what is the making charge per gram?”, and do not bargain over the total until you know it.')}</p>`)}
${before}
${sec(t('إن كنت سائحاً', 'If you are a tourist'), `<p>${t(`يمكنك استرداد جزء من ضريبة 5% إذا اشتريت من محل مسجل في نظام الاسترداد وبحد أدنى 250 درهماً للعملية. اطلب نموذج الاسترداد قبل الدفع. ${a('vat-refund-on-gold-dubai-airport', 'خطوات استرداد الضريبة في المطار')}.`, `You can get part of the 5% VAT back if you buy from a shop registered in the refund scheme, with a minimum of 250 dirhams per purchase. Ask for the tax-free form before you pay. ${a('vat-refund-on-gold-dubai-airport', 'How the airport VAT refund works')}.`)}</p>`, { cls: 'prose' })}
${others('dubai-gold-souk')}${src(['metro', 'souk', 'emirates'])}`,
      faq: [
        [t('ما أقرب محطة مترو لسوق الذهب في دبي؟', 'Which metro station is closest to the Dubai Gold Souk?'), t('محطة سوق الذهب ومحطة الراس، وكلتاهما على الخط الأخضر في ديرة.', 'Gold Souq and Al Ras, both on the Green Line in Deira.')],
        [t('هل الذهب في سوق ديرة أرخص من المولات؟', 'Is gold cheaper in the Gold Souk than in malls?'), t('سعر الغرام واحد. المصنعية هي التي قد تقل في السوق لكثرة المحلات وقابلية التفاوض.', 'The gram price is the same. Making charges are often lower in the souk, because there are many shops and bargaining is normal.')],
        [t('هل سوق الذهب مفتوح يوم الأحد؟', 'Is the Dubai Gold Souk open on Sunday?'), t('نعم، تعمل المحلات أيام الأسبوع كلها، ويوم الجمعة تبدأ متأخرة.', 'Yes. Shops trade all week; Friday is the day with a late start.')]]
    });

    // ── All emirates ──
    add(L, 'uae-gold-markets', t('أسواق الذهب', 'Gold souks'), {
      title: t('سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان وأسواقها', 'Gold Souks in the UAE: Dubai, Abu Dhabi, Sharjah & Ajman'),
      ...live('سعر الذهب اليوم في أبوظبي والشارقة ودبي وعجمان {d}: عيار 24 بـ {s24} درهم، عيار 22 بـ {s22}، عيار 21 بـ {s21}، وأشهر سوق ذهب في كل إمارة.', 'Gold souks in Dubai, Abu Dhabi, Sharjah, Ajman and Ras Al Khaimah, with the rate on {d}: 24K AED {s24}, 22K {s22}, 21K {s21} per gram.'),
      h1: t('سعر الذهب وأسواقه في كل إمارة', 'Gold souks and prices across the emirates'),
      hero: move(L, t(21, 22)) + board(L) + notes(L),
      body: `${sec(t('أشهر سوق ذهب في كل إمارة', 'The gold souk in each emirate'), table([t('الإمارة', 'Emirate'), t('السوق', 'Where'), t('ما يميزه', 'Worth knowing')], [
        [a('dubai-gold-souk', t('دبي', 'Dubai')), t('سوق الذهب في ديرة', 'Gold Souk, Deira'), t('أكثر من 300 محل، ومترو قريب', '300+ shops, metro nearby')],
        [a('gold-price-abu-dhabi', t('أبوظبي', 'Abu Dhabi')), t('مركز الذهب بمدينة زايد', 'Madinat Zayed Gold Centre'), t('أكثر من 70 محلاً داخل مبنى مكيّف', '70+ shops indoors')],
        [a('gold-price-sharjah', t('الشارقة', 'Sharjah')), t('السوق الأزرق، والرولة', 'Blue Souk, and Rolla'), t('مبنى معروف منذ 1978 على بحيرة خالد', 'A 1978 landmark on Khalid Lagoon')],
        [t('عجمان', 'Ajman'), t('سوق الذهب، شارع الشيخ حميد بن راشد', 'Gold Souq, Sheikh Humaid bin Rashid St'), t('سوق حديث في النخيل', 'A modern souq in Al Nakheel')],
        [t('رأس الخيمة', 'Ras Al Khaimah'), t('السوق القديم والسوق الكويتي', 'Old market and Kuwaiti Souq'), t('محلات ذهب أيضاً في المولات', 'Gold shops in the malls too')]]).replace('class="tbl ', 'class="tbl words ') + `<p class="note">${hours}</p>`)}
${sec(t('أي إمارة أرخص؟', 'Which emirate is cheapest?'), `<p>${t('ولا واحدة، فسعر الغرام مرجعي وموحّد. أرخص شراء هو صاحب المصنعية الأقل، أياً كانت المدينة. لو كان مشوارك طويلاً فاحسب: توفير 5 دراهم في الغرام على 20 غراماً يساوي 105 دراهم بعد الضريبة.', 'None of them: the gram follows one reference rate. The cheapest purchase is the one with the lowest making charge, whichever city it is in. Before a long drive, do the sum: 5 dirhams a gram saved on 20 grams is 105 dirhams after VAT.')}</p>${priceNote}`, { cls: 'prose' })}
${before}${bl.slots(L)}${src(['souk', 'zayed', 'blue', 'wam', 'ajman', 'rak'])}${bl.share(L)}`,
      faq: [
        [t('كم سعر الذهب اليوم في عجمان؟', 'What is the gold rate in Ajman today?'), t('السعر المعروض أعلى الصفحة نفسه، ثم تضيف محلات عجمان مصنعيتها.', 'The same rate as on the board above; Ajman shops then add their making charge.')],
        [t('أي إمارة أرخص لشراء الذهب؟', 'Which emirate is best for buying gold?'), t('دبي تعطيك أكبر عدد من المحلات للمقارنة، لكن سعر الغرام واحد في كل الإمارات.', 'Dubai gives you the most shops to compare, but the gram costs the same everywhere in the UAE.')]]
    });
  }
  return out;
}
