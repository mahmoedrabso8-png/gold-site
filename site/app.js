// The browser half of the site. build.mjs puts edge-core, dgjg-move, price-state, wording, piece and chart in front of
// this file, so a price is worded and calculated here exactly as in the built page.
(function () {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const L = document.documentElement.lang === 'en' ? 'en' : 'ar', T = (a, e) => (L === 'en' ? e : a);
  const f = (v, d = 2) => (Number.isFinite(v) ? num(v, d) : '—');
  // Arabic digits and a comma or Arabic decimal separator are accepted in every number field.
  const read = el => { const s = String(el && el.value || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g, '.').trim(); return s === '' ? NaN : Number(s); };
  const set = (el, t) => { if (el && t != null && el.textContent !== t) { el.textContent = t; return true; } return false; };
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } } };

  let Q = window.__QUOTE || {}, shop = window.__SHOP || null, silver = window.__AG || null;
  const FX = window.__FX || {}, days = dgjgUnpack(document.body.dataset.dgjgDays), box = $('[data-retail]');
  let readAt = box ? Date.parse(box.dataset.readAt) : NaN, shopState = box ? box.dataset.state : 'stale';
  try { const s = $('#uae-quick-calc') && $('#uae-quick-calc').dataset.dgjg; if (s) shop = JSON.parse(s); } catch { shop = window.__SHOP || null; }

  const gram = k => (shop && shop[k] > 0 ? Number(shop[k]) : Q.g24 ? Q.g24 * k / 24 : NaN);
  const rawGram = k => (Q.g24 ? Q.g24 * k / 24 : NaN);

  // ── Prices on the page ──
  function paint(flash) {
    const attr = el => n => el.getAttribute(n), put = (el, t) => { if (set(el, t) && flash) { const c = el.closest('td') || el; c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); } };
    const status = priceState(Q);
    if (Q.g24 && status.usable) $$('[data-p]:not([data-m])').forEach(el => {
      const c = el.dataset.cur;
      put(el, c === 'inr' || c === 'pkr' ? (FX[c.toUpperCase()] ? f(Q.g24 / AED * FX[c.toUpperCase()] * (el.dataset.k || 24) / 24 * (el.dataset.w || 1), 0) : null) : cellText(attr(el), Q.g24));
    });
    if (silver) $$('[data-m=ag]').forEach(el => put(el, f(silver * (el.dataset.f || 1) * (el.dataset.w || 1) / (el.dataset.cur === 'usd' ? AED : 1))));
    if (shop) {
      const prev = dgjgPrev(days, Date.now()), slotTable = $('table[data-slot-day]');
      $$('[data-retail-cell]').forEach(el => put(el, dgjgCell(attr(el), shop)));
      $$('[data-fxr]').forEach(el => { const r = FX[el.dataset.cur]; if (r) put(el, f(shop[el.dataset.fxr] * (el.dataset.w || 1) * r / AED, 0)); });
      $$('[data-k-chg]').forEach(el => { const c = dgjgChange(shop, prev, el.dataset.kChg); if (c) { el.className = 'k-chg ' + c.dir; set(el, c.text); } });
      $$('[data-day-move]').forEach(el => set(el, dgjgSentence(L, shop, prev, Date.now(), Number(el.dataset.dayMove))));
      if (slotTable && slotTable.dataset.slotDay === dgjgDay(readAt)) $$('[data-slot]').forEach(el => { if (el.dataset.slot === dgjgSlotOf(readAt)) put(el, Number(shop[el.dataset.slotK]).toFixed(2)); });
    }
    set($('[data-retail-state]'), box && shopNote(L, shopState, readAt));
    set($('[data-price-state]'), rawNote(L, status.state, Q.sourceAt));
    [invoice, sell, zakat, compare, portfolio, alerts].forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });
  }

  async function json(u) { const r = await fetch(u, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
  async function refresh(flash = true) {
    const jobs = [
      json('/api/gold').then(d => { if (d.price > 500) Q = { g24: d.price * AED / TROY, usd: d.price, sourceAt: d.updatedAt, fetchedAt: d.fetchedAt }; }),
      box && json('/api/retail').then(d => { if (d.karats && d.karats[24] > 0) { shop = d.karats; readAt = Date.parse(d.readAt); shopState = d.stale ? 'stale' : 'live'; } }),
      $('[data-m=ag]') && json('/api/silver').then(d => { if (d.price > 5) silver = d.price * AED / TROY; })];
    await Promise.allSettled(jobs.filter(Boolean));
    paint(flash);
  }
  let lastRefresh = 0;
  const tick = () => { if (!document.hidden && Date.now() - lastRefresh > 290000) { lastRefresh = Date.now(); refresh(); } };
  const button = $('#refresh');
  if (button) button.addEventListener('click', async () => { const t = button.textContent; button.disabled = true; button.textContent = T('جارٍ التحديث', 'Refreshing'); lastRefresh = Date.now(); await refresh(); button.disabled = false; button.textContent = T('تم التحديث', 'Updated'); setTimeout(() => { button.textContent = t; }, 2500); });

  // ── The board's unit ──
  $$('input[name=unit]').forEach(r => r.addEventListener('change', () => { $('.board').dataset.unit = r.value; }));

  // ── Invoice and the drawn bar ──
  const q = $('#uae-quick-calc') && { g: $('#q-g'), r: $('#q-r'), m: $('#q-m'), mr: $('#q-mr'), k: () => Number($('input[name=q-k]:checked').value), v: () => Number($('input[name=q-v]:checked').value) };
  let drawn = '';
  function invoice() {
    if (!q) return;
    for (const r of [q.r, q.mr]) r.style.setProperty('--v', r.value / r.max * 100 + '%');
    const g = Math.min(read(q.g), 100000), m = Math.max(0, read(q.m) || 0), k = q.k(), v = q.v(), p = gram(k), ok = g > 0 && p > 0;
    const gold = p * g, make = m * g, vat = (gold + make) * v / 100;
    const n = $('#q-gold-n'); if (ok && n) n.textContent = `${f(g, g % 1 ? 2 : 0)} ${T('غرام', 'g')} × ${f(p)}`;
    set($('#q-gold'), ok ? f(gold) : '—'); set($('#q-make'), ok ? f(make) : '—'); set($('#q-vat'), ok ? f(vat) : '—');
    set($('#q-total'), ok ? f(gold + make + vat) : '—'); set($('#q-per'), ok ? f((gold + make + vat) / g) : '—');
    if (ok && drawn !== g + '/' + k) { drawn = g + '/' + k; $('#q-piece').innerHTML = pieceSvg(g, k, T(`سبيكة ${f(g, g % 1 ? 2 : 0)} غرام عيار ${k} بجانب عملة درهم`, `A ${f(g, g % 1 ? 2 : 0)} gram ${k}K bar beside a one-dirham coin`)); }
  }
  if (q) {
    q.r.addEventListener('input', () => { const x = 10 ** (q.r.value / 100 * 3); q.g.value = x < 10 ? Math.round(x * 2) / 2 : x < 100 ? Math.round(x) : Math.round(x / 10) * 10; invoice(); });
    q.g.addEventListener('input', () => { const g = read(q.g); if (g > 0) q.r.value = Math.round(Math.log10(Math.min(Math.max(g, 1), 1000)) / 3 * 100); invoice(); });
    q.mr.addEventListener('input', () => { q.m.value = q.mr.value; invoice(); });
    q.m.addEventListener('input', () => { q.mr.value = Math.min(60, read(q.m) || 0); invoice(); });
    // The zero rate only fits 24K bullion, so the two choices move together.
    $$('input[name=q-v]').forEach(x => x.addEventListener('change', () => { if (q.v() === 0) $('input[name=q-k][value="24"]').checked = true; invoice(); }));
    $$('input[name=q-k]').forEach(x => x.addEventListener('change', () => { if (q.k() !== 24) $('input[name=q-v][value="5"]').checked = true; invoice(); }));
  }

  // ── Chart ──
  const chartEl = $('#chart'), data = $('#series');
  if (chartEl && data) {
    const { s, v } = JSON.parse(data.textContent), t0 = Date.parse(s), all = v.map((x, i) => [new Date(t0 + i * 864e5).toISOString().slice(0, 10), x]).filter(p => p[1] > 0);
    const pressed = sel => Number($(sel + ' [aria-pressed=true]').dataset[sel.includes('range') ? 'd' : 'k']);
    const dayName = (d, y) => new Intl.DateTimeFormat(L === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(y ? { year: 'numeric' } : {}) }).format(new Date(d + 'T00:00:00Z'));
    let pts = [], geo = null, W = 0; const H = 220;
    const say = i => { const p = pts[i], today = i === pts.length - 1; $('#c-read').innerHTML = `${today ? T('اليوم', 'Today') : dayName(p[0], true)}: <b>${f(p[1])}</b> ${T('درهم للغرام الخام', 'dirhams a gram, raw')}`; };
    const draw = () => {
      const k = pressed('[data-karat]'), n = pressed('[data-range]'), live = all.slice(); if (Q.g24 && live.length) live[live.length - 1] = [live[live.length - 1][0], Q.g24];
      const from = new Date(Date.parse(live[live.length - 1][0]) - n * 864e5).toISOString().slice(0, 10);
      pts = live.filter(p => p[0] >= from).map(p => [p[0], p[1] * k / 24]); W = Math.max(280, Math.round(chartEl.clientWidth)); geo = chartGeo(pts, W, H);
      chartEl.innerHTML = chartSvg(pts, { W, H, label: T(`حركة سعر عيار ${k} الخام`, `Raw ${k}K gold`), day: d => dayName(d, n > 200) });
      say(pts.length - 1);
      const st = chartStats(pts), r = $('#range'); if (r) { r.querySelector('i').style.insetInlineStart = Math.round((st.last[1] - st.lo) / (st.hi - st.lo || 1) * 100) + '%'; const b = r.querySelectorAll('b'); b[0].textContent = f(st.lo); b[1].textContent = f(st.hi); b[0].nextSibling.textContent = dayName(st.loDay); b[1].nextSibling.textContent = dayName(st.hiDay); }
    };
    $$('.c-pick button').forEach(b => b.addEventListener('click', () => { b.parentNode.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b)); draw(); }));
    const point = e => {
      if (!geo) draw();
      const r = chartEl.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; let i = 0; geo.xy.forEach((p, j) => { if (Math.abs(p[0] - x) < Math.abs(geo.xy[i][0] - x)) i = j; });
      const c = chartEl.querySelector('.c-cur'); c.removeAttribute('hidden'); const l = c.querySelector('line'), o = c.querySelector('circle'); l.setAttribute('x1', geo.xy[i][0]); l.setAttribute('x2', geo.xy[i][0]); o.setAttribute('cx', geo.xy[i][0]); o.setAttribute('cy', geo.xy[i][1]); say(i);
    };
    chartEl.addEventListener('pointermove', point); chartEl.addEventListener('pointerdown', point);
    chartEl.addEventListener('pointerleave', () => { if (!geo) return; const c = chartEl.querySelector('.c-cur'); if (c) c.setAttribute('hidden', ''); say(pts.length - 1); });
    if ('IntersectionObserver' in window) new IntersectionObserver((en, io) => { if (en.some(x => x.isIntersecting)) { io.disconnect(); draw(); } }, { rootMargin: '200px' }).observe(chartEl);
    let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; draw(); } });
  }

  const on = (form, fn) => { if ($(form)) { $(form).addEventListener('input', fn); $(form).addEventListener('change', fn); $(form).addEventListener('submit', e => e.preventDefault()); } };

  // ── Selling used gold ──
  function sell() {
    if (!$('#sell')) return;
    const g = read($('#s-g')), c = read($('#s-c')) || 0, p = read($('#s-p')), v = rawGram(Number($('#s-k').value)) * g, n = v * (1 - c / 100), ok = g > 0 && c >= 0 && c < 100;
    set($('#s-v'), ok ? f(v) : '—'); set($('#s-n'), ok ? f(n) : '—');
    const d = n - p * g; set($('#s-d'), ok && p > 0 ? (d >= 0 ? '+' : '−') + f(Math.abs(d)) : '—');
  }
  on('#sell', sell);

  // ── Zakat ──
  function zakat() {
    if (!$('#zakat')) return;
    let fine = 0; $$('#zakat [data-zk]').forEach(i => { const g = read(i); if (g > 0) fine += g * i.dataset.zk / 24; });
    const p = rawGram(24), due = fine >= 85;
    set($('#z-f'), f(fine)); set($('#z-n'), f(85 * p, 0)); set($('#z-v'), f(fine * p)); set($('#z-d'), due ? f(fine * p * 0.025) : f(0));
    set($('#z-s'), !fine ? T('أدخل وزن ذهبك لكل عيار.', 'Enter the weight you own of each karat.') : due ? T('بلغ ذهبك النصاب. تجب الزكاة إذا مرّ عليه عام هجري كامل.', 'Your gold reaches the nisab. Zakat is due once a full lunar year has passed.') : T(`أقل من النصاب بـ${f(85 - fine)} غرام ذهب خالص، فلا زكاة عليه وحده.`, `${f(85 - fine)} g of pure gold below the nisab, so none is due on it alone.`));
  }
  on('#zakat', zakat);

  // ── Two quotes ──
  function compare() {
    if (!$('#cmp')) return;
    const one = s => { const v = id => read($(`#${s}-${id}`)), k = Number($(`#${s}-k`).value), g = v('g'), p = v('p') || gram(k), m = v('m') || 0, d = v('d') || 0, t = v('t'); const sum = ((p + m) * g - d) * (1 + (Number.isFinite(t) ? t : 5) / 100); return g > 0 && sum > 0 ? { sum, fine: sum / (g * k / 24) } : null; };
    const a = one('a'), b = one('b');
    set($('#c-a'), a ? f(a.sum) : '—'); set($('#c-b'), b ? f(b.sum) : '—'); set($('#c-af'), a ? f(a.fine) : '—'); set($('#c-bf'), b ? f(b.fine) : '—');
    set($('#c-s'), a && b ? (Math.abs(a.fine - b.fine) < 0.01 ? T('العرضان متساويان للغرام الخالص.', 'The two quotes cost the same per pure gram.') : T(`العرض ${a.fine < b.fine ? 'الأول' : 'الثاني'} أوفر: يقل ${f(Math.abs(a.fine - b.fine))} درهم لكل غرام ذهب خالص.`, `Quote ${a.fine < b.fine ? 'one' : 'two'} is cheaper, by ${f(Math.abs(a.fine - b.fine))} dirhams per gram of pure gold.`)) : T('أدخل الوزن في العرضين.', 'Enter a weight in both quotes.'));
  }
  on('#cmp', compare);

  // ── My gold: kept on this device, in the format of the earlier version ──
  const PF = 'mael-gold-portfolio-v1';
  const holdings = () => { try { const d = JSON.parse(store.get(PF) || '{}'); return Array.isArray(d.holdings) ? d.holdings.filter(h => h && h.weight > 0 && h.karat > 0) : []; } catch { return []; } };
  function portfolio() {
    if (!$('#pf')) return;
    const rows = holdings().filter(h => h.currency === 'AED'), body = $('#pf-rows'); body.replaceChildren(); let cost = 0, value = 0;
    for (const h of rows) {
      const c = h.weight * h.rate + (h.making || 0) + (h.fees || 0), v = rawGram(h.karat) * h.weight; cost += c; value += v;
      const tr = document.createElement('tr'); [h.note || h.date, h.weight + ' × ' + h.karat, f(c, 0), f(v, 0)].forEach((t, i) => { const td = document.createElement(i ? 'td' : 'th'); td.textContent = t; tr.append(td); });
      const td = document.createElement('td'), x = document.createElement('button'); x.type = 'button'; x.className = 'link-btn'; x.textContent = T('احذف', 'Delete'); x.onclick = () => { store.set(PF, JSON.stringify({ version: 1, holdings: holdings().filter(o => o.id !== h.id) })); portfolio(); }; td.className = 'txt'; td.append(x); tr.append(td); body.append(tr);
    }
    $('#pf-table').hidden = !rows.length; $('#pf-empty').hidden = !!rows.length;
    set($('#pf-c'), f(cost)); set($('#pf-v'), f(value)); set($('#pf-g'), rows.length ? (value >= cost ? '+' : '−') + f(Math.abs(value - cost)) : '—');
  }
  if ($('#pf')) $('#pf').addEventListener('submit', e => {
    e.preventDefault(); const w = read($('#p-g')), r = read($('#p-r')); if (!(w > 0) || !(r >= 0)) { set($('#pf-msg'), T('أدخل الوزن وسعر الغرام الذي دفعته.', 'Enter the weight and the price per gram you paid.')); return; }
    const list = holdings(); list.push({ id: 'h-' + Date.now().toString(36), note: $('#p-n').value.slice(0, 80), date: $('#p-d').value || new Date().toISOString().slice(0, 10), currency: 'AED', weight: w, karat: Number($('#p-k').value), rate: r, making: Math.max(0, read($('#p-m')) || 0), fees: 0 });
    set($('#pf-msg'), store.set(PF, JSON.stringify({ version: 1, holdings: list })) ? T('حُفظ على هذا الجهاز.', 'Saved on this device.') : T('المتصفح لا يسمح بالحفظ.', 'This browser does not allow saving.')); $('#p-g').value = ''; $('#p-n').value = ''; portfolio();
  });

  // ── Price alerts: checked while the site is open ──
  const AL = 'mael-gold-alerts-v1';
  const alertList = () => { try { const a = JSON.parse(store.get(AL) || '[]'); return Array.isArray(a) ? a.filter(x => x && x.cur === 'AED' && x.target > 0 && [24, 22, 21, 18].includes(x.k)) : []; } catch { return []; } };
  function alerts() {
    const rows = alertList(); let changed = false;
    if (priceState(Q).usable) for (const x of rows) if (!x.firedAt) {
      const v = x.basis === 'shop' ? gram(x.k) : rawGram(x.k); if (!(v > 0) || !(x.direction === 'below' ? v <= x.target : v >= x.target)) continue;
      x.firedAt = Date.now(); changed = true; const text = T(`عيار ${x.k} وصل ${f(v)} درهم. هدفك كان ${f(x.target)}.`, `${x.k}K reached ${f(v)} dirhams. Your target was ${f(x.target)}.`);
      const n = document.createElement('p'); n.className = 'fact'; n.setAttribute('role', 'status'); n.textContent = text; $('.body').prepend(n);
      if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.showNotification(T('وصل الذهب إلى سعرك', 'Gold reached your price'), { body: text, tag: 'gold-target-' + x.id, icon: '/icons/icon-192x192.png', data: { url: T('/price-alerts/', '/en/price-alerts/') } })).catch(() => {});
    }
    if (changed) store.set(AL, JSON.stringify(rows));
    if (!$('#al')) return;
    set($('#al-now'), f($('#al-b').value === 'shop' ? gram(Number($('#al-k').value)) : rawGram(Number($('#al-k').value))));
    const ul = $('#al-list'); ul.replaceChildren(); $('#al-empty').hidden = !!rows.length;
    for (const x of rows) { const li = document.createElement('li'), b = document.createElement('button'); li.textContent = T(`عيار ${x.k} ${x.basis === 'shop' ? '(محلات دبي)' : '(خام)'} ${x.direction === 'below' ? 'عند أو أقل من' : 'عند أو أعلى من'} ${f(x.target)} درهم${x.firedAt ? '، وصل' : ''} `, `${x.k}K ${x.basis === 'shop' ? '(Dubai shops)' : '(raw)'} at or ${x.direction} ${f(x.target)} dirhams${x.firedAt ? ', reached' : ''} `); b.type = 'button'; b.className = 'link-btn'; b.textContent = T('احذف', 'Delete'); b.onclick = () => { store.set(AL, JSON.stringify(alertList().filter(o => o.id !== x.id))); alerts(); }; li.append(b); ul.append(li); }
  }
  if ($('#al')) {
    $('#al').addEventListener('change', alerts);
    $('#al').addEventListener('submit', async e => {
      e.preventDefault(); const t = read($('#al-t')); if (!(t > 0)) { set($('#al-msg'), T('اكتب السعر الذي تنتظره.', 'Type the price you are waiting for.')); return; }
      const rows = alertList(); if (rows.length >= 10) { set($('#al-msg'), T('الحد 10 تنبيهات. احذف واحداً أولاً.', 'The limit is 10 alerts. Delete one first.')); return; }
      rows.push({ id: Date.now().toString(36), cur: 'AED', k: Number($('#al-k').value), basis: $('#al-b').value, direction: $('#al-d').value, target: t, lang: L, firedAt: 0 });
      set($('#al-msg'), store.set(AL, JSON.stringify(rows)) ? T('حُفظ التنبيه على هذا الجهاز.', 'Alert saved on this device.') : T('المتصفح لا يسمح بالحفظ.', 'This browser does not allow saving.')); $('#al-t').value = '';
      if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { } } alerts();
    });
  }

  // ── Weights ──
  function convert() { const to = { g: 1, tola: 11.6638, oz: 31.1034768, kg: 1000, pavan: 8, ct: 0.2 }, g = read($('#w-v')) * to[$('#w-u').value], k = Number($('#w-k').value); $$('[data-wu]').forEach(el => set(el, g > 0 ? f(g / to[el.dataset.wu], el.dataset.wu === 'kg' || el.dataset.wu === 'oz' ? 4 : 2) : '—')); set($('#w-f'), g > 0 ? f(g * k / 24) : '—'); set($('#w-p'), g > 0 ? f(g * rawGram(k)) : '—'); }
  on('#conv', convert);

  // ── Share and copy ──
  $$('[data-share]').forEach(b => b.addEventListener('click', async () => {
    const text = T('سعر الذهب اليوم في الإمارات', 'Gold price in the UAE today') + '\n' + [24, 22, 21, 18].map(k => T(`عيار ${k}: ${f(gram(k))} درهم`, `${k}K: AED ${f(gram(k))}`)).join('\n'), url = location.origin + T('/', '/en/');
    try { if (navigator.share) { await navigator.share({ text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank', 'noopener');
  }));
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => { const t = $(b.dataset.copy), label = b.textContent; try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); } b.textContent = T('نُسخ', 'Copied'); setTimeout(() => { b.textContent = label; }, 2000); }));

  paint(false); if ($('#conv')) convert();
  lastRefresh = Date.now(); refresh(); setInterval(tick, 30000); document.addEventListener('visibilitychange', tick);
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
})();
