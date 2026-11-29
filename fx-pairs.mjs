// Arabic currency pair pages built from our own dated daily FX archive (same snapshots as the gold history tables).
const CUR = {
  USD: { n: 'الدولار الأمريكي', s: 'دولار' }, SAR: { n: 'الريال السعودي', s: 'ريال سعودي' }, AED: { n: 'الدرهم الإماراتي', s: 'درهم' },
  KWD: { n: 'الدينار الكويتي', s: 'دينار كويتي' }, EUR: { n: 'اليورو', s: 'يورو' }, EGP: { n: 'الجنيه المصري', s: 'جنيه مصري' }, QAR: { n: 'الريال القطري', s: 'ريال قطري' },
};
export const FX_PAIRS = [['USD', 'SAR'], ['SAR', 'USD'], ['USD', 'AED'], ['AED', 'USD'], ['USD', 'KWD'], ['KWD', 'USD'], ['EUR', 'SAR'], ['SAR', 'EUR'], ['EUR', 'AED'], ['AED', 'EUR'], ['EUR', 'USD'], ['USD', 'EUR'],
  ['KWD', 'SAR'], ['SAR', 'KWD'], ['SAR', 'AED'], ['AED', 'SAR'], ['EGP', 'SAR'], ['EGP', 'AED'], ['EGP', 'KWD'], ['EGP', 'USD'], ['USD', 'QAR'], ['QAR', 'USD']];
export const HUB = 'currency-converter';
const slugOf = (a, b) => `${a.toLowerCase()}-to-${b.toLowerCase()}`;
const R = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const dec = r => (r >= 100 ? 2 : r >= 10 ? 3 : 4);
const F = (x, d) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = v => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
export function fxPairPages(ctx) {
  const rows = (ctx.countryHistory?.rows || []).filter(r => r.fx && r.day <= ctx.TODAY).sort((a, b) => a.day.localeCompare(b.day));
  if (rows.length < 8) return [];
  const last = rows.at(-1), from30 = new Date(Date.parse(last.day) - 29 * 864e5).toISOString().slice(0, 10);
  const series = (a, b) => rows.filter(r => r.day >= from30 && r.fx[a] > 0 && r.fx[b] > 0).map(r => ({ day: r.day, v: r.fx[b] / r.fx[a] }));
  const hubLinks = `<div class="links-grid">${FX_PAIRS.map(([a, b]) => `<a class="link-card" href="/${slugOf(a, b)}/">${CUR[a].s} إلى ${CUR[b].s}<span>سعر ${CUR[a].n} مقابل ${CUR[b].n}</span></a>`).join('')}<a class="link-card" href="/dollar-egypt/">الدولار مقابل الجنيه<span>سعر الدولار في مصر</span></a><a class="link-card" href="/sar-to-egp/">الريال مقابل الجنيه<span>الريال السعودي إلى الجنيه</span></a><a class="link-card" href="/aed-to-egp/">الدرهم مقابل الجنيه<span>الدرهم الإماراتي إلى الجنيه</span></a><a class="link-card" href="/kwd-to-egp/">الدينار مقابل الجنيه<span>الدينار الكويتي إلى الجنيه</span></a><a class="link-card" href="/eur-to-egp/">اليورو مقابل الجنيه<span>اليورو إلى الجنيه</span></a></div>`;
  const method = `<p>المصدر: لقطات يومية لأسعار الصرف (سعر صرف واحد لكل تاريخ، من مصدر مفتوح للأسعار المرجعية) نجمعها في أرشيفنا. هي أسعار مرجعية يومية مؤرخة، وليست أسعار بنك أو شركة صرافة أو سوق نقدي ولا أسعاراً لحظية. لا نعرض أسعار بنك بعينه (مثل البنك الأهلي أو بنك مصر) ولا سعر السوق الموازية، لأننا لا نملك مصدراً موثقاً لها. اسأل جهة التحويل عن سعرها النهائي ورسومها قبل التنفيذ.</p>`;
  const converter = (a, b, r) => `<section class="card-section" id="converter"><h2>تحويل ${CUR[a].s} إلى ${CUR[b].s} (حاسبة بسيطة)</h2><div class="form-grid"><div class="field"><label for="cv-amt">المبلغ</label><input id="cv-amt" type="number" inputmode="decimal" min="0" step="any" value="100"></div><div class="field"><label for="cv-dir">الاتجاه</label><select id="cv-dir"><option value="f">من ${CUR[a].s} إلى ${CUR[b].s}</option><option value="r">من ${CUR[b].s} إلى ${CUR[a].s}</option></select></div></div><p class="result-line" id="cv-out" aria-live="polite" data-rate="${r}"></p><p class="note">تستخدم الحاسبة السعر المرجعي المؤرخ بتاريخ ${last.day} المعروض في هذه الصفحة. لا تشمل رسوماً أو هامشاً. الأرقام لا تُحفظ ولا تُرسل.</p><script>(function(){var r=+document.getElementById('cv-out').dataset.rate,i=document.getElementById('cv-amt'),d=document.getElementById('cv-dir'),o=document.getElementById('cv-out'),A=${JSON.stringify(CUR[a].s)},B=${JSON.stringify(CUR[b].s)};function f(x){return x.toLocaleString('en-US',{maximumFractionDigits:x>=100?2:4})}function u(){var v=parseFloat(i.value);if(!(v>=0)){o.textContent='';return}var fw=d.value==='f';o.textContent=f(v)+' '+(fw?A:B)+' = '+f(fw?v*r:v/r)+' '+(fw?B:A)}i.addEventListener('input',u);d.addEventListener('change',u);u()})();</script></section>`;
  const pages = FX_PAIRS.map(([a, b]) => {
    const s = series(a, b); if (s.length < 8) return null;
    const lastV = s.at(-1).v, r = R(lastV, 6), A = CUR[a], B = CUR[b], dp = dec(r), inv = 1 / r, dq = dec(inv);
    const base = s.filter(x => x.day <= new Date(Date.parse(s.at(-1).day) - 7 * 864e5).toISOString().slice(0, 10)).at(-1);
    const hi = s.reduce((x, y) => (y.v >= x.v ? y : x)), lo = s.reduce((x, y) => (y.v <= x.v ? y : x)), first = s[0];
    const w7 = base ? `مقارنة بيوم ${base.day} (قبل 7 أيام): ${pc((lastV / base.v - 1) * 100)}. ` : '';
    const reading = `<div class="history-commentary"><p><strong>قراءة الأرشيف، ${s.at(-1).day}.</strong> في لقطاتنا اليومية كان 1 ${A.s} = ${F(lastV, dp)} ${B.s} يوم ${s.at(-1).day}. ${w7}منذ ${first.day} (${s.length} لقطة) التغير ${pc((lastV / first.v - 1) * 100)}. أعلى سعر في الفترة ${F(hi.v, dp)} يوم ${hi.day} وأدنى سعر ${F(lo.v, dp)} يوم ${lo.day}.</p><p class="note">حساب آلي من الجدول أدناه عند كل تحديث للموقع، وهو حسابنا نحن على أسعار مرجعية، وليس توقعاً ولا نصيحة.</p></div>`;
    const table = `<div class="table-wrap"><table class="data-table"><caption>سعر ${A.n} مقابل ${B.n}: آخر ${s.length} لقطة يومية</caption><thead><tr><th scope="col">التاريخ</th><th scope="col">1 ${A.s} بال${B.s}</th></tr></thead><tbody>${s.slice().reverse().map(x => `<tr><td dir="ltr">${x.day}</td><td class="n" dir="ltr">${F(x.v, dp)}</td></tr>`).join('')}</tbody></table></div>`;
    const conv = [1, 10, 100, 1000, 5000].map(w => `<tr><td class="n" dir="ltr">${F(w, 0)} ${A.s}</td><td class="n" dir="ltr">${F(R(w * r, 2), 2)} ${B.s}</td><td class="n" dir="ltr">${F(w, 0)} ${B.s}</td><td class="n" dir="ltr">${F(R(w * inv, 2), 2)} ${A.s}</td></tr>`).join('');
    const rel = FX_PAIRS.filter(([x, y]) => (x === a || y === a || x === b || y === b) && !(x === a && y === b)).slice(0, 8).map(([x, y]) => `<a href="/${slugOf(x, y)}/">${CUR[x].s} إلى ${CUR[y].s}</a>`).join(' · ');
    const title = `سعر ${A.n} مقابل ${B.n} اليوم | تحويل ${A.s} إلى ${B.s}`;
    return {
      lang: 'ar', fixed: true, slug: slugOf(a, b), lastmod: last.day, title,
      desc: `سعر ${A.n} مقابل ${B.n} اليوم كسعر مرجعي يومي مؤرخ بتاريخ ${last.day}، مع جدول تحويل وحاسبة وجدول آخر ${s.length} يوماً. ليس سعر بنك أو صرافة.`,
      crumbs: [['تحويل العملات', `/${HUB}/`], [`${A.s} إلى ${B.s}`, `/${slugOf(a, b)}/`]],
      body: `<div class="hero"><h1>سعر ${A.n} مقابل ${B.n} اليوم: تحويل ${A.s} إلى ${B.s}</h1><p class="hero-sub">سعر مرجعي يومي بتاريخ ${last.day}، وليس سعر بنك أو صرافة.</p><p class="rate-line">1 ${A.s} = <strong dir="ltr">${F(r, dp)}</strong> ${B.s} · 1 ${B.s} = <strong dir="ltr">${F(inv, dq)}</strong> ${A.s}</p></div>
<section class="card-section"><h2>جدول تحويل ${A.s} إلى ${B.s}</h2><div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">${A.s}</th><th scope="col">بال${B.s}</th><th scope="col">${B.s}</th><th scope="col">بال${A.s}</th></tr></thead><tbody>${conv}</tbody></table></div><p class="note">محسوب من السعر المرجعي أعلاه ومقرّب لمنزلتين، وحسابنا نحن.</p></section>${ctx.AD}${converter(a, b, r)}
<section class="card-section" id="fx-history"><h2>آخر ${s.length} يوماً: سعر ${A.s} مقابل ${B.s}</h2>${reading}${table}</section>
<section class="card-section"><h2>قبل أن تحوّل</h2><div class="prose">${method}<p>تحويلات أخرى: ${rel}. <a href="/${HUB}/">كل أزواج العملات</a> · <a href="/dollar/">سعر الدولار اليوم</a> · <a href="/egp-exchange-rates/">أسعار العملات مقابل الجنيه</a></p></div></section>`,
      faq: [[`كم يساوي 1 ${A.s} بال${B.s}؟`, `بحسب لقطتنا اليومية بتاريخ ${last.day}: 1 ${A.s} = ${F(r, dp)} ${B.s}. هذا سعر مرجعي وليس سعر بنك أو صرافة.`], [`هل هذا سعر ${B.s} في البنك؟`, 'لا. نعرض سعراً مرجعياً يومياً. أسعار البنوك وشركات التحويل تختلف وقد تتضمن هامشاً أو رسوماً.'], ['هل تعرضون سعر السوق السوداء؟', 'لا، لا ننشر سعر سوق موازية ولا نملك مصدراً موثقاً له.']],
    };
  }).filter(Boolean);
  const hub = {
    lang: 'ar', fixed: true, slug: HUB, lastmod: last.day,
    title: 'تحويل العملات وصرف العملات اليوم | محول عملات بالأسعار المرجعية',
    desc: `محول عملات وتحويل العملات بين الدولار والريال والدرهم والدينار واليورو والجنيه المصري بأسعار مرجعية يومية مؤرخة بتاريخ ${last.day}. ليست أسعار بنك أو صرافة.`,
    crumbs: [['تحويل العملات', `/${HUB}/`]],
    body: `<div class="hero"><h1>تحويل العملات: محول عملات بأسعار الصرف المرجعية اليوم</h1><p class="hero-sub">صرف العملات بين الدولار والريال والدرهم والدينار واليورو والجنيه، بأسعار مرجعية يومية مؤرخة بتاريخ ${last.day}</p></div>
<section class="card-section" id="converter"><h2>محول العملات</h2><div class="form-grid"><div class="field"><label for="hv-amt">المبلغ</label><input id="hv-amt" type="number" inputmode="decimal" min="0" step="any" value="100"></div><div class="field"><label for="hv-from">من عملة</label><select id="hv-from">${Object.keys(CUR).map(c => `<option value="${c}">${CUR[c].s} (${c})</option>`).join('')}</select></div><div class="field"><label for="hv-to">إلى عملة</label><select id="hv-to">${Object.keys(CUR).map(c => `<option value="${c}"${c === 'SAR' ? ' selected' : ''}>${CUR[c].s} (${c})</option>`).join('')}</select></div></div><p class="result-line" id="hv-out" aria-live="polite"></p><p class="note">يستخدم المحول الأسعار المرجعية اليومية المؤرخة بتاريخ ${last.day}، بلا رسوم أو هامش. الأرقام لا تُحفظ ولا تُرسل.</p><script>(function(){var X=${JSON.stringify(Object.fromEntries(Object.keys(CUR).map(c => [c, last.fx[c]])))},i=document.getElementById('hv-amt'),a=document.getElementById('hv-from'),b=document.getElementById('hv-to'),o=document.getElementById('hv-out');function f(x){return x.toLocaleString('en-US',{maximumFractionDigits:x>=100?2:4})}function u(){var v=parseFloat(i.value);if(!(v>=0)||!X[a.value]||!X[b.value]){o.textContent='';return}o.textContent=f(v)+' '+a.value+' = '+f(v/X[a.value]*X[b.value])+' '+b.value}i.addEventListener('input',u);a.addEventListener('change',u);b.addEventListener('change',u);u()})();</script></section>${ctx.AD}
<section class="card-section"><h2>أسعار الصرف حسب الزوج</h2>${hubLinks}</section>
<section class="card-section"><h2>عن أسعار العملات وصرف العملات</h2><div class="prose">${method}<p>كل صفحة زوج تعرض جدول تحويل وحاسبة وجدول آخر 30 يوماً من أرشيفنا وقراءة محسوبة منه. للدولار مقابل عملات أخرى افتح <a href="/dollar/">سعر الدولار اليوم</a>. وللفرق بين السعر المرجعي وسعر البنك راجع <a href="/articles/currency-exchange-rates-today-explained/">شرح أسعار العملات</a>.</p></div></section>`,
    faq: [['من أين تأتي أسعار الصرف؟', 'من لقطات يومية لأسعار مرجعية نجمعها في أرشيفنا، مع كتابة التاريخ في كل صفحة. ليست أسعار بنك أو صرافة.'], ['هل المحول يشمل رسوم التحويل؟', 'لا، يعطي نتيجة بالسعر المرجعي فقط. الرسوم والهامش تختلف حسب جهة التحويل.']],
  };
  return [hub, ...pages];
}
