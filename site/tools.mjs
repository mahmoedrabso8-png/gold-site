// Tools. The numbers are worked out in site/app.js; every tool works on the device and sends nothing.
import { KS, T, fmt, kName, list, url } from './core.mjs';

export function toolPages(ctx, ui, bl) {
  const { raw, retail, notes, sec, faq, tiles, table } = ui;
  const out = [];
  const add = (L, slug, name, p) => out.push({ lang: L, slug, ...p, crumbs: [[name, url(L, slug)]], body: p.body + (p.faq ? faq(L, p.faq) : '') });
  const karats = (L, id, sel = 21, label = T(L, 'العيار', 'Karat')) => `<label>${label}<select id="${id}">${KS.map(k => `<option value="${k}"${k === sel ? ' selected' : ''}>${kName(L, k)}</option>`).join('')}</select></label>`;
  const field = (id, label, val = '', ph = '') => `<label>${label}<input id="${id}" inputmode="decimal" autocomplete="off" value="${val}"${ph ? ` placeholder="${ph}"` : ''}></label>`;

  for (const L of ['ar', 'en']) {
    const t = (a, e) => T(L, a, e), u = s => url(L, s), a = (s, x) => `<a href="${u(s)}">${x}</a>`;

    add(L, 'gold-calculator', t('الحاسبة', 'Calculator'), {
      title: t('حاسبة الذهب في الإمارات: السعر بالمصنعية وضريبة 5%', 'Gold Price Calculator UAE: Making Charges & 5% VAT'),
      desc: t('احسب فاتورة الذهب في الإمارات قبل الشراء: العيار والوزن ومصنعية المحل وضريبة 5%، بسعر محلات دبي اليوم.', 'Work out a UAE gold invoice before you buy: karat, weight, the shop’s making charge and 5% VAT, at today’s Dubai shop rate.'),
      h1: t('حاسبة سعر الذهب في الإمارات', 'UAE Gold Price Calculator'),
      hero: `<p class="lead">${t('اكتب وزن القطعة ومصنعية المحل لتعرف الإجمالي قبل أن تدفع.', 'Enter the weight and the shop’s making charge to see the total before you pay.')}</p>${notes(L)}`,
      body: bl.invoice(L, { h: false })
        + sec(t('كيف تستخدمها داخل المحل؟', 'Using it in the shop'), list(t(['اسأل عن الوزن الصافي بدون الفصوص، واكتبه.', 'اسأل: «كم المصنعية للغرام؟». إن كانت مبلغاً للقطعة كلها فاقسمه على الوزن.', 'قارن الإجمالي هنا بفاتورة المحل. فرق بسيط قد يأتي من تحديث السعر بين قراءتين، أما الفرق الكبير فاسأل عنه سطراً سطراً.'], ['Ask for the net weight without stones and enter it.', 'Ask “what is the making charge per gram?”. If it is one amount for the piece, divide it by the weight.', 'Compare the total here with the shop’s invoice. A small gap can come from a price update between two readings; a large one deserves a line-by-line explanation.']), 'ol') + `<p>${a('gold-shop-comparison', t('عندك عرضان؟ قارنهما هنا', 'Two quotes? Compare them here'))}</p>`, { cls: 'prose' })
        + sec(t('سعر الغرام النهائي حسب المصنعية', 'Final price per gram by making charge'), bl.making(L)),
      faq: [
        [t('كم المصنعية المعتادة في الإمارات؟', 'What is a normal making charge in the UAE?'), t('لا يوجد سعر رسمي. القطع السادة تبدأ من بضعة دراهم للغرام، والمشغولة يدوياً أو المرصعة أعلى بكثير. قارن القطعة نفسها بين محلين.', 'There is no official figure. Plain pieces start at a few dirhams a gram; handmade or set pieces cost far more. Compare the same piece in two shops.')],
        [t('على ماذا تُحسب ضريبة 5%؟', 'What is the 5% VAT charged on?'), t('على إجمالي الفاتورة: الذهب والمصنعية معاً.', 'On the invoice total: the gold and the making charge together.')],
        [t('لماذا يختلف الإجمالي عن سعر المحل؟', 'Why does the total differ from the shop’s?'), t('راجع ثلاثة أشياء: سعر الغرام المستخدم، والوزن الصافي، وهل المصنعية للغرام أم للقطعة.', 'Check three things: the gram price used, the net weight, and whether the making charge is per gram or per piece.')]]
    });

    add(L, 'zakat-calculator', t('زكاة الذهب', 'Zakat'), {
      title: t('حاسبة زكاة الذهب في الإمارات: قيمة النصاب اليوم بالدرهم', 'Zakat on Gold Calculator UAE: Nisab Today in AED'),
      desc: t('احسب زكاة الذهب بسعر اليوم: اكتب وزن كل عيار لتعرف هل بلغ النصاب (85 غرام ذهب خالص) وكم مقدار الزكاة 2.5% بالدرهم.', 'Calculate zakat on gold at today’s price: enter the weight of each karat to see whether you reach the nisab (85 g of pure gold) and the 2.5% due in dirhams.'),
      h1: t('حاسبة زكاة الذهب', 'Zakat on Gold Calculator'),
      hero: `<p class="lead">${t('نصاب الذهب 85 غراماً خالصاً، وقيمته اليوم', 'The nisab is 85 grams of pure gold, worth')} ${raw(24, 85, { d: 0 })} ${t('درهم.', 'dirhams today.')}</p>${notes(L)}`,
      body: sec(t('اكتب وزن ذهبك', 'Enter the gold you own'), `<form class="form" id="zakat">${KS.map(k => `<label>${t(`غرامات عيار ${k}`, `Grams of ${k}K`)}<input inputmode="decimal" data-zk="${k}" autocomplete="off"></label>`).join('')}</form><div class="result" aria-live="polite"><p id="z-s">${t('أدخل وزن ذهبك لكل عيار.', 'Enter the weight you own of each karat.')}</p><dl><dt>${t('الذهب الخالص بالغرام', 'Pure gold, grams')}</dt><dd id="z-f">0.00</dd><dt>${t('قيمته اليوم بالدرهم', 'Value today, AED')}</dt><dd id="z-v">0.00</dd><dt>${t('قيمة النصاب بالدرهم', 'Nisab, AED')}</dt><dd id="z-n">${fmt(ctx.g24 * 85, 0)}</dd><dt class="sum">${t('الزكاة 2.5% بالدرهم', 'Zakat, 2.5%, AED')}</dt><dd class="sum" id="z-d">0.00</dd></dl></div>`)
        + sec(t('كم يساوي النصاب من كل عيار؟', 'The nisab in each karat'), table([t('العيار', 'Karat'), t('الوزن الذي يبلغ النصاب', 'Weight that reaches it'), t('قيمته الخام بالدرهم', 'Raw value, AED')], KS.map(k => [kName(L, k), t(`${fmt(85 * 24 / k, 1)}`, `${fmt(85 * 24 / k, 1)}`), raw(k, +(85 * 24 / k).toFixed(3), { d: 0 })]), { note: t('الوزن بالغرام.', 'Weight in grams.') }))
        + sec(t('شروط الزكاة باختصار', 'The conditions in short'), list(t(['أن يبلغ الذهب الخالص 85 غراماً، بعد تحويل كل عيار إلى ما فيه من ذهب.', 'أن يمر عليه عام هجري كامل وهو في ملكك.', 'المقدار ربع العشر، أي 2.5% من قيمته يوم الإخراج.'], ['Your pure gold reaches 85 grams, after converting each karat to the gold in it.', 'You have owned it for a full lunar year.', 'The amount is 2.5% of its value on the day you pay.'])) + `<p>${t('الحلي التي تلبسها المرأة فيها خلاف بين المذاهب. اسأل دائرة الإفتاء في إمارتك أو الهيئة العامة للشؤون الإسلامية والأوقاف والزكاة إن كانت هذه حالتك.', 'Scholars differ on jewellery a woman wears. If that is your case, ask the fatwa office in your emirate or the General Authority of Islamic Affairs, Endowments and Zakat.')}</p>`, { cls: 'prose' }),
      faq: [
        [t('كم نصاب الذهب عيار 21؟', 'What is the nisab for 21K gold?'), t('97.1 غرام تقريباً، لأن فيها 85 غراماً من الذهب الخالص.', 'About 97.1 grams, because that contains 85 grams of pure gold.')],
        [t('هل أحسب المصنعية في الزكاة؟', 'Do making charges count for zakat?'), t('لا، تُحسب على قيمة الذهب نفسه.', 'No, zakat is on the value of the gold itself.')]]
    });

    const side = (s, n) => `<fieldset style="border:0;padding:0;margin:0;display:grid;gap:12px"><legend class="lab"><b>${n}</b></legend>${karats(L, `${s}-k`)}${field(`${s}-g`, t('الوزن الصافي بالغرام', 'Net weight, grams'), '20')}${field(`${s}-p`, t('سعر الغرام عند المحل', 'Shop’s gram price'), '', t('فارغ = سعر اليوم', 'empty = today’s rate'))}${field(`${s}-m`, t('المصنعية للغرام', 'Making charge per gram'), s === 'a' ? '15' : '20')}${field(`${s}-d`, t('خصم على الفاتورة بالدرهم', 'Discount, dirhams'), '0')}${field(`${s}-t`, t('الضريبة %', 'VAT %'), '5')}</fieldset>`;
    add(L, 'gold-shop-comparison', t('مقارنة عرضين', 'Compare quotes'), {
      title: t('قارن عرضين من محلات الذهب: أيهما أرخص للغرام؟', 'Compare Two Gold Shop Quotes: Which Is Cheaper?'),
      desc: t('أدخل عرضي محلين بالمصنعية والضريبة والخصم واعرف الإجمالي وتكلفة غرام الذهب الخالص في كل عرض، حتى لو اختلف العيار.', 'Enter two gold shop quotes with making charge, VAT and discount to see each total and the cost per gram of pure gold, even across karats.'),
      h1: t('قارن عرضين من محلين', 'Compare two gold shop quotes'),
      hero: `<p class="lead">${t('المقارنة هنا على تكلفة غرام الذهب الخالص، فلا يخدعك خصم كبير فوق مصنعية عالية.', 'The comparison is per gram of pure gold, so a big discount on top of a high making charge cannot mislead you.')}</p>`,
      body: sec('', `<form class="form" id="cmp">${side('a', t('العرض الأول', 'Quote one'))}${side('b', t('العرض الثاني', 'Quote two'))}</form><div class="result" aria-live="polite"><p class="fact" id="c-s">—</p><dl><dt>${t('إجمالي العرض الأول', 'Quote one, total')}</dt><dd id="c-a">—</dd><dt>${t('للغرام الخالص', 'Per pure gram')}</dt><dd id="c-af">—</dd><dt>${t('إجمالي العرض الثاني', 'Quote two, total')}</dt><dd id="c-b">—</dd><dt>${t('للغرام الخالص', 'Per pure gram')}</dt><dd id="c-bf">—</dd></dl></div>`)
        + sec(t('ما لا يظهر في الرقم', 'What the number does not show'), list(t(['سياسة الاستبدال: بعض المحلات تعيد شراء قطعها بخصم أقل.', 'هل الوزن صافٍ أم يشمل الفصوص؟', 'هل الخصم على المصنعية أم على الإجمالي؟'], ['The exchange policy: some shops buy back their own pieces at a smaller cut.', 'Whether the weight is net or includes stones.', 'Whether the discount is on the making charge or on the total.'])), { cls: 'prose' })
    });

    add(L, 'gold-portfolio', t('محفظة الذهب', 'My gold'), {
      title: t('محفظة الذهب: كم تساوي مشترياتك اليوم؟', 'Gold Portfolio: What Is Your Gold Worth Today?'),
      desc: t('سجّل ما اشتريته من ذهب واعرف قيمته الخام اليوم بالدرهم والربح أو الخسارة. البيانات تبقى على جهازك.', 'Record the gold you bought and see its raw value in dirhams today, with your gain or loss. The data stays on your device.'),
      h1: t('محفظة الذهب', 'My gold'), hero: `<p class="lead">${t('سجّل مشترياتك وتابع قيمتها الخام. كل شيء محفوظ على هذا الجهاز وحده.', 'Record what you bought and follow its raw value. Everything is stored on this device only.')}</p>${notes(L)}`,
      body: sec(t('أضف قطعة', 'Add a piece'), `<form class="form" id="pf"><label>${t('الاسم (اختياري)', 'Name (optional)')}<input id="p-n" maxlength="80" autocomplete="off"></label>${karats(L, 'p-k')}${field('p-g', t('الوزن بالغرام', 'Weight, grams'))}${field('p-r', t('سعر الغرام الذي دفعته', 'Price per gram you paid'))}${field('p-m', t('إجمالي المصنعية والضريبة', 'Making charge and VAT, total'), '0')}<label>${t('تاريخ الشراء', 'Date bought')}<input id="p-d" type="date"></label><div class="full row"><button class="btn main" type="submit">${t('أضف', 'Add')}</button><span id="pf-msg" role="status"></span></div></form>`)
        + sec(t('ذهبك الآن', 'Your gold now'), `<p id="pf-empty">${t('لم تضف شيئاً بعد. ابدأ بأول قطعة من النموذج أعلاه.', 'Nothing here yet. Start with the form above.')}</p><div class="tbl-wrap" id="pf-table" hidden><table class="tbl"><thead><tr><th scope="col">${t('القطعة', 'Piece')}</th><th scope="col">${t('غرام × عيار', 'Grams × karat')}</th><th scope="col">${t('التكلفة', 'Cost')}</th><th scope="col">${t('القيمة الخام', 'Raw value')}</th><th scope="col"></th></tr></thead><tbody id="pf-rows"></tbody></table></div><div class="result"><dl><dt>${t('ما دفعته', 'You paid')}</dt><dd id="pf-c">—</dd><dt>${t('القيمة الخام اليوم', 'Raw value today')}</dt><dd id="pf-v">—</dd><dt class="sum">${t('الربح أو الخسارة', 'Gain or loss')}</dt><dd class="sum" id="pf-g">—</dd></dl></div><p class="note">${t('القيمة هنا للمعدن قبل خصم المحل عند البيع. مسح بيانات المتصفح يحذف السجل.', 'The value is for the metal, before a shop’s cut when you sell. Clearing browser data deletes the list.')}</p>`)
    });

    add(L, 'price-alerts', t('تنبيه السعر', 'Price alert'), {
      title: t('تنبيه سعر الذهب في الإمارات: يصلك عند السعر الذي تحدده', 'Gold Price Alert UAE: Know When It Hits Your Price'),
      desc: t('حدد سعراً لعيار 24 أو 22 أو 21 أو 18 بالدرهم، ونبّهك الموقع عندما يصل إليه الذهب وأنت فاتح الصفحة. مجاناً وبدون تسجيل.', 'Set a price in dirhams for 24K, 22K, 21K or 18K and the site tells you when gold reaches it while the page is open. Free, no sign-up.'),
      h1: t('نبّهني عندما يصل الذهب إلى سعري', 'Tell me when gold reaches my price'), hero: `<p class="lead">${t('يعمل التنبيه والموقع مفتوح في متصفحك. للسعر كل يوم بدون فتح الموقع، تابع قناتنا على تيليجرام.', 'Alerts work while the site is open in your browser. For a daily price without opening it, follow our Telegram channel.')}</p>${notes(L)}`,
      body: sec(t('تنبيه جديد', 'New alert'), `<form class="form" id="al">${karats(L, 'al-k')}<label>${t('نوع السعر', 'Price')}<select id="al-b"><option value="shop">${t('محلات دبي', 'Dubai shops')}</option><option value="raw">${t('ذهب خام', 'Raw gold')}</option></select></label><label>${t('نبّهني عندما يصبح', 'Tell me when it is')}<select id="al-d"><option value="below">${t('عند هذا السعر أو أقل', 'at this price or below')}</option><option value="above">${t('عند هذا السعر أو أعلى', 'at this price or above')}</option></select></label>${field('al-t', t('السعر بالدرهم للغرام', 'Price in dirhams per gram'))}<div class="full row"><button class="btn main" type="submit">${t('احفظ التنبيه', 'Save alert')}</button><span id="al-msg" role="status"></span></div></form><p>${t('السعر الآن', 'Now')}: <b id="al-now">—</b> ${t('درهم للغرام', 'dirhams a gram')}</p>`)
        + sec(t('تنبيهاتك', 'Your alerts'), `<p id="al-empty">${t('لا توجد تنبيهات محفوظة على هذا الجهاز.', 'No alerts saved on this device.')}</p><ul id="al-list"></ul><p><a class="btn" href="https://t.me/emaratijob" rel="noopener">${t('السعر يومياً على تيليجرام', 'Daily price on Telegram')}</a></p>`)
    });

    add(L, 'gold-weight-converter', t('محوّل الوزن', 'Weight converter'), {
      title: t('محوّل وزن الذهب: غرام وتولة وأونصة وكيلو وقيراط', 'Gold Weight Converter: Gram, Tola, Ounce, Kilo, Pavan'),
      desc: t('حوّل وزن الذهب بين الغرام والتولة والأونصة والكيلو والبافان، واعرف كم فيه من ذهب خالص وكم قيمته الخام اليوم بالدرهم.', 'Convert gold weights between grams, tola, ounces, kilos and pavan, and see the pure gold content and today’s raw value in dirhams.'),
      h1: t('محوّل وزن الذهب', 'Gold weight converter'), hero: `<p class="lead">${t('التولة 11.664 غرام، وأونصة الذهب 31.1035 غرام، والبافان 8 غرام.', 'A tola is 11.664 g, a troy ounce 31.1035 g and a pavan 8 g.')}</p>`,
      body: sec('', `<form class="form" id="conv">${field('w-v', t('الوزن', 'Weight'), '1')}<label>${t('الوحدة', 'Unit')}<select id="w-u"><option value="tola">${t('تولة', 'Tola')}</option><option value="g">${t('غرام', 'Gram')}</option><option value="oz">${t('أونصة ذهب', 'Troy ounce')}</option><option value="kg">${t('كيلو', 'Kilo')}</option><option value="pavan">${t('بافان', 'Pavan')}</option></select></label>${karats(L, 'w-k', 22)}</form><div class="result" aria-live="polite"><dl>${[['g', t('غرام', 'Grams')], ['tola', t('تولة', 'Tola')], ['oz', t('أونصة ذهب', 'Troy ounces')], ['pavan', t('بافان', 'Pavan')], ['kg', t('كيلو', 'Kilos')]].map(([k, n]) => `<dt>${n}</dt><dd data-wu="${k}">—</dd>`).join('')}<dt>${t('ذهب خالص بالغرام', 'Pure gold, grams')}</dt><dd id="w-f">—</dd><dt class="sum">${t('القيمة الخام بالدرهم', 'Raw value, AED')}</dt><dd class="sum" id="w-p">—</dd></dl></div>`)
        + `<p>${a('gold-ounce-tola-price', t('أسعار الأونصة والتولة والكيلو اليوم', 'Ounce, tola and kilo prices today'))}</p>`
    });
  }
  return out;
}
