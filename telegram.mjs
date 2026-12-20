// ══════════════════════════════════════════════════════════════
//  نشر أسعار الذهب في قناة تيليجرام — maelumatii.com
//  كل مرة يشتغل: منشور واحد مجمّع لكل الدول (الخليج + مصر)
//  بيشتغل من GitHub Actions (ملف .github/workflows/telegram.yml)
//  محتاج: TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID (اسم القناة زي @mychannel)
// ══════════════════════════════════════════════════════════════
import { telegramFetch } from './telegram-send.mjs';
import fs from 'node:fs';
import { fetchXAU } from './price-source.mjs';
import { epoch, marketClosed, priceState, PRICE_WINDOWS, closedDayCard } from './price-state.mjs';
import { recentGoldCard, confirmGoldVisibility } from './telegram-channel.mjs';
import { tag } from './utm.mjs';
import { CARD_ZONE } from './card-zone.mjs';
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID;
const SITE = 'https://www.maelumatii.com';
const TROY = 31.1035;
const SB_URL = 'https://kmvadxkjehxfxpeveekg.supabase.co';
const SB_KEY = 'sb_publishable_kWJE1YujD-0VdmAOET0dVw_xOUNu2d1';

// الدول بالترتيب: الاسم، العملة، سعر الدولار (null = من سعر الصرف اليومي)، الكسور، المنطقة الزمنية، صفحة الموقع
const COUNTRIES = [
  { flag: '🇦🇪', name: 'الإمارات', code: 'AED', cur: 'درهم', usd: 3.6725, d: 2 },
  { flag: '🇸🇦', name: 'السعودية', code: 'SAR', cur: 'ريال', usd: 3.75, d: 2 },
  { flag: '🇰🇼', name: 'الكويت', code: 'KWD', cur: 'دينار', usd: null, d: 3 },
  { flag: '🇶🇦', name: 'قطر', code: 'QAR', cur: 'ريال', usd: 3.64, d: 2 },
  { flag: '🇴🇲', name: 'عُمان', code: 'OMR', cur: 'ريال', usd: 0.3845, d: 3 },
  { flag: '🇧🇭', name: 'البحرين', code: 'BHD', cur: 'دينار', usd: 0.376, d: 3 },
  { flag: '🇪🇬', name: 'مصر', code: 'EGP', cur: 'جنيه', usd: null, d: 0 }
];
// احتياطي لو خدمة سعر الصرف وقعت: آخر قيم تقريبية (تتجاوزها القيمة الحية عند توفرها)
const FX_FALLBACK = { KWD: 0.307, EGP: 50 };

const getJSON = async (u, o = {}) => { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const f = (v, d = 2) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

async function send(text) {
  if (process.env.DRY_RUN) { console.log(text + '\n────────────'); return; }
  const r = await telegramFetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT, text, parse_mode: 'HTML', disable_web_page_preview: true })
  });
  const out = await r.json();
  if (!out.ok) throw new Error('Telegram: ' + out.description);
  return out.result;
}

// ── منع التكرار: لكل فتحة يوم منشور واحد ──────────────────────────────
// المواعيد المجدولة 04:03 و10:03 و16:03 UTC. أي تشغيل (مجدول متأخر أو تشغيل يدوي)
// يُنسب إلى آخر فتحة مرّت، فتشغيلان لنفس الفتحة لا ينشران مرتين مهما كان التوقيت.
// السجل في data/telegram-price-state.json ويُرفع مع كل نشر.
const STATE_FILE = 'data/telegram-price-state.json';
const SLOTS = ['04:03', '10:03', '16:03'];
// التشغيل يسبق الفتحة دقائق حتى تصل البطاقة مع افتتاحها لا بعد عشر دقائق.
// نافذة السماح تحدد أي فتحة يخدمها التشغيل، ولا تغيّر موعد الفتحة نفسها.
const SLOT_LEAD_MIN = 8;
function dueSlot(now) {
  const y = now.getUTCFullYear(), m = now.getUTCMonth(), d = now.getUTCDate();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const lead = now.getTime() + SLOT_LEAD_MIN * 60000;
  let picked = null;
  for (const slot of SLOTS) {
    const [h, mi] = slot.split(':').map(Number);
    const at = new Date(Date.UTC(y, m, d, h, mi));
    if (at.getTime() <= lead) picked = { slot, at };
  }
  if (!picked) {
    const [h, mi] = SLOTS[SLOTS.length - 1].split(':').map(Number);
    picked = { slot: SLOTS[SLOTS.length - 1], at: new Date(Date.UTC(y, m, d - 1, h, mi)) };
  }
  const dayKey = picked.at.toLocaleDateString('en-CA', { timeZone: CARD_ZONE.id });
  return { key: dayKey + ':' + picked.slot, dayKey, slot: picked.slot, at: picked.at };
}

// ختم المنشور يحمل وقت النشر الفعلي: منشور فتحة 10:03 يصل السادسة مساءً لا يصح أن يقول «تحديث الظهر».
function sendStamp(now) {
  return {
    timeAr: now.toLocaleString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: CARD_ZONE.id }),
    dayAr: now.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: CARD_ZONE.id }),
  };
}
const slotMins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const GAP_MS = 2 * 3600 * 1000;   // لا منشورين أقرب من ساعتين، حتى لو وصلت فتحة متأخرة بعد تشغيل يدوي
const MAX_PRICE_AGE_MIN = 240;    // أقصى عمر مقبول لردّ مصدر السعر

// عمر السعر من بيانات المصدر نفسها: responseMin من ترويسة الرد، quoteMin من ختم الاقتباس إن وُجد.
function priceAge(quote, now) {
  const mins = at => {
    if (!at) return null;
    const t = new Date(at);
    if (isNaN(t)) return null;
    return Math.round((now - t) / 60000);
  };
  return { responseMin: mins(quote.responseAt), quoteMin: mins(quote.quoteAt) };
}

// HTTP Date is evidence about the response only; it cannot date the quote.
function quoteCaption(quote, now) {
  const at = epoch(quote.quoteAt);
  const closed = marketClosed(now);
  const closure = 'السوق العالمي مغلق في عطلة الأسبوع';
  const responseAt = epoch(quote.responseAt);
  const responseKnown = responseAt > 0 && responseAt <= now + PRICE_WINDOWS.futureToleranceMs;
  if (!at || at > now + PRICE_WINDOWS.futureToleranceMs) {
    return { label: `${closed ? closure + ' · ' : ''}وقت السعر غير متاح، ولا يمكن تأكيد حداثته`, time: null };
  }
  const state = priceState({ g24: quote.usd, sourceAt: at }, now).state;
  const label = state === 'CLOSED' ? 'آخر إغلاق · ' + closure
    : closed ? closure + ' · سعر مرجعي سابق، ليس مباشراً'
    : !responseKnown ? 'لا يمكن تأكيد حداثة السعر: وقت استجابة المصدر غير متاح'
    : state === 'LIVE' ? 'سعر مرجعي حديث'
    : state === 'DELAYED' ? 'سعر مرجعي متأخر' : 'سعر مرجعي سابق، ليس مباشراً';
  const time = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: CARD_ZONE.id, dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(at));
  return { label, time: 'وقت السعر لدى المصدر: ' + time + ' بتوقيت ' + CARD_ZONE.ar };
}

// كل قرار يُكتب في السجل: نشر، أو تجاوز بسبب فتحة أحدث، أو تأجيل بسبب الفاصل الزمني.
function recordDecision(state, entry) {
  state.posts = (state.posts || []).filter(x => !(x.key === entry.key && x.status));
  state.posts.push(entry);
  state.posts = state.posts.slice(-80);
}
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { posts: [] }; }
}
function saveState(state) {
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1) + '\n');
}

// يوم مغلق: السوق العالمي في عطلة الأسبوع، والسعر المعروض هو آخر إغلاق نفسه في كل الفتحات.
// ثلاث بطاقات بسعر واحد في يوم واحد تُقرأ كأنها ثلاث تحديثات، فبطاقة واحدة في اليوم المغلق
// مهما كان عدد الفتحات. الحارس هنا في الكود لا في التشغيل، لأن أي تشغيل — مجدول متأخر أو يدوي —
// يمر من هنا، بينما حارس في نص التشغيل يحمي مساراً واحداً فقط.
// The rule itself lives in price-state.mjs, because the guard that watches for a missing card has to
// read the same one. Duplicating it here is how the guard ended up dispatching a slot the poster had
// correctly skipped on a closed day (19 Dec 2026).

// القرار كله في دالة نقية: ماذا نفعل الآن، وأي فتحة تُسجَّل متجاوَزة، ولماذا.
function plan(state, now) {
  const slot = dueSlot(now);
  const stamp = sendStamp(now);
  const posts = state.posts || [];
  const superseded = [];
  const cur = slotMins(slot.slot);
  for (const s of SLOTS) {
    if (slotMins(s) >= cur) break;
    const key = slot.dayKey + ':' + s;
    if (posts.some(x => x.key === key)) continue;
    superseded.push({
      key, day: slot.dayKey,
      slot: new Date(slot.at.getTime() - (cur - slotMins(s)) * 60000).toISOString(),
      status: 'skipped', reason: 'superseded by ' + slot.slot,
    });
  }
  const already = posts.find(x => x.key === slot.key && !x.status);
  if (already) return { action: 'posted-already', slot, stamp, superseded, already };
  const closedCard = closedDayCard(state.posts, slot.dayKey, now);
  if (closedCard) return { action: 'closed-day', slot, stamp, superseded, closedCard };
  // فاصل ساعتين بين أي منشورين. التأجيل ليس إلغاءً: التشغيل التالي بعد انقضاء الفاصل ينشر الفتحة نفسها
  const lastPost = posts.filter(x => !x.status).sort((a, b) => new Date(b.at) - new Date(a.at))[0];
  if (lastPost && (now - new Date(lastPost.at)) < GAP_MS) {
    const mins = Math.round((now - new Date(lastPost.at)) / 60000);
    return { action: 'deferred', slot, stamp, superseded, reason: 'gap: card ' + lastPost.key + ' posted ' + mins + 'm ago' };
  }
  return { action: 'post', slot, stamp, superseded };
}

async function main() {
  if (!TOKEN || !CHAT) throw new Error('TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing');
  const fake = process.env.FAKE_USD;
  const quote = fake
    ? { usd: +fake, source: 'fake', sourceAt: new Date().toISOString(), responseAt: new Date().toISOString(), quoteAt: null }
    : await fetchXAU();
  const ounceUSD = quote.usd;
  if (!(ounceUSD > 500)) throw new Error('bad gold price');

  // حارس عمر السعر: العمر يُقاس على ساعة المصدر في ترويسة رده، لا على ساعة بناء المنشور.
  const age = priceAge(quote, new Date());
  console.log('price source=' + quote.source + ' response=' + (age.responseMin === null ? 'n/a' : age.responseMin + 'm ago') + ' quote=' +
    (age.quoteMin === null ? 'n/a' : age.quoteMin + 'm ago'));
  if (age.responseMin !== null && age.responseMin >= MAX_PRICE_AGE_MIN) {
    const refusedAt = new Date();
    const s0 = dueSlot(refusedAt);
    const state0 = loadState();
    recordDecision(state0, {
      key: s0.key, day: s0.dayKey, slot: s0.at.toISOString(), at: refusedAt.toISOString(),
      status: 'refused', reason: 'price response ' + age.responseMin + 'm old (limit ' + MAX_PRICE_AGE_MIN + 'm), source ' + quote.source,
    });
    if (!process.env.DRY_RUN) saveState(state0);
    console.log('refused ' + s0.key + ': price response is ' + age.responseMin + ' minutes old, limit is ' + MAX_PRICE_AGE_MIN);
    return;
  }
  // عملات غير مربوطة بالدولار (الدينار الكويتي والجنيه المصري) من سعر الصرف اليومي
  const fx = { ...FX_FALLBACK };
  try {
    const rates = (await getJSON('https://open.er-api.com/v6/latest/USD')).rates;
    for (const c of Object.keys(fx)) if (rates[c]) fx[c] = rates[c];
  } catch {}

  // التغيّر عن إغلاق أمس (نفس النسبة لكل الدول تقريباً لأن السعر العالمي واحد)
  // في عطلة الأسبوع لا يوجد تداول: السعر المعروض هو آخر إغلاق، فلا ننسب إليه حركة.
  let chg = '';
  if (marketClosed()) {
    chg = '➖ بدون تغيير عن آخر إغلاق';
  } else try {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
    const rows = await getJSON(`${SB_URL}/rest/v1/gold_daily?day=lt.${today}&order=day.desc&limit=1&select=close_24k`,
      { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } });
    if (rows[0]) {
      const p = (ounceUSD * 3.6725 / TROY - rows[0].close_24k) / rows[0].close_24k * 100;
      chg = Math.abs(p) < 0.01 ? '➖ بدون تغيير يُذكر عن أمس' : p > 0 ? `🔺 ارتفاع ${f(p)}% عن إغلاق أمس` : `🔻 انخفاض ${f(Math.abs(p))}% عن إغلاق أمس`;
    }
  } catch {}

  const only = process.env.ONLY;   // للتجربة: ONLY=EGP ينشر مصر بس
  const list = COUNTRIES.filter(c => !only || only === c.code);
  const now = new Date();
  const state = loadState();
  const step = plan(state, now);

  // كل فتحة أقدم من الفتحة المستحقة ولم تُنشر تُسجَّل «متجاوَزة» بسببها، بدل أن تبقى صامتة
  for (const rec of step.superseded) {
    recordDecision(state, { ...rec, at: now.toISOString() });
    console.log('skipped ' + rec.key + ': ' + rec.reason);
  }

  if (step.action === 'posted-already') {
    // An API-accepted send is never retried just because the preview still cannot show it.
    let changed = step.superseded.length > 0;
    if (!process.env.DRY_RUN && step.already.visibility?.status === 'unconfirmed') {
      const visibility = await confirmGoldVisibility({ id: step.already.message_id, at: Date.parse(step.already.at), budgetMs: 12000 });
      if (visibility.status === 'confirmed') {
        step.already.visibility = visibility;
        changed = true;
        console.log(`preview confirmed message ${step.already.message_id} on follow-up`);
      }
    }
    console.log('already posted for ' + step.slot.key + ' (message ' + (step.already.message_id || 'unknown') + ' at ' + step.already.at + '), nothing to do');
    if (changed && !process.env.DRY_RUN) saveState(state);
    return;
  }
  if (step.action === 'closed-day') {
    // فتحة لم تُنشر، لكن اليوم المغلق له بطاقة بالفعل: تُسجَّل متجاوَزة، ولا تُركَّب بطاقة أصلاً
    recordDecision(state, { key: step.slot.key, day: step.slot.dayKey, slot: step.slot.at.toISOString(), at: now.toISOString(),
      status: 'skipped', reason: 'closed day: ' + step.closedCard.key + ' already posted (message ' + (step.closedCard.message_id || 'unknown') + '), one card per closed day' });
    if (!process.env.DRY_RUN) saveState(state);
    console.log('skipped ' + step.slot.key + ': closed day, ' + step.closedCard.key + ' already posted as message ' + (step.closedCard.message_id || 'unknown') + ', one card per closed day');
    return;
  }
  if (step.action === 'deferred') {
    recordDecision(state, { key: step.slot.key, day: step.slot.dayKey, slot: step.slot.at.toISOString(), at: now.toISOString(), status: 'deferred', reason: step.reason });
    if (!process.env.DRY_RUN) saveState(state);
    console.log('deferred ' + step.slot.key + ': ' + step.reason + ', minimum gap is 120 minutes');
    return;
  }
  const slot = step.slot;
  let publicCard;
  try {
    // A configured numeric chat ID is allowed only if Telegram maps it to the verified public channel.
    let chat = CHAT;
    if (/^-\d+$/.test(chat)) {
      if (process.env.DRY_RUN) throw Error('use the public handle for a dry run');
      const response = await telegramFetch(`https://api.telegram.org/bot${TOKEN}/getChat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chat }), signal: AbortSignal.timeout(10000),
      });
      const info = await response.json();
      if (!response.ok || !info.ok || info.result?.type !== 'channel' || String(info.result.id) !== chat) {
        throw Error('send destination could not be verified');
      }
      chat = '@' + (info.result.username || '');
    }
    publicCard = await recentGoldCard({ chat, now: Date.now(), cutoff: Math.min(+slot.at, Date.now() - GAP_MS) });
  } catch (error) {
    const reason = 'channel check: ' + String(error.message).replaceAll(TOKEN, '[redacted]');
    const heldAt = new Date().toISOString();
    const existing = (state.channelHolds || []).find(x => x.key === slot.key);
    if (!existing) {
      state.channelHolds = [...(state.channelHolds || []), { key: slot.key, at: heldAt, reason }].slice(-80);
    }
    recordDecision(state, { key: slot.key, day: slot.dayKey, slot: slot.at.toISOString(), at: heldAt, status: 'held', reason });
    if (!process.env.DRY_RUN) saveState(state);
    console.log(`${existing ? 'still held' : 'held'} ${slot.key}: ${reason}`);
    return;
  }
  const sendAt = new Date();
  if (dueSlot(sendAt).key !== slot.key) {
    console.log('Slot changed during the channel check; the next run will decide the new slot.');
    return;
  }
  if (publicCard && publicCard.at >= +slot.at) {
    // Reconcile a visible card whose original state commit may have failed.
    state.posts = (state.posts || []).filter(x => x.key !== slot.key);
    state.posts.push({ key: slot.key, day: slot.dayKey, slot: slot.at.toISOString(),
      at: new Date(publicCard.at).toISOString(), message_id: publicCard.id, note: 'verified in public channel' });
    state.posts = state.posts.slice(-80);
    if (!process.env.DRY_RUN) saveState(state);
    console.log(`already posted for ${slot.key} (public channel message ${publicCard.id}), nothing to do`);
    return;
  }
  if (publicCard && +sendAt - publicCard.at < GAP_MS) {
    const reason = `two-hour gap: public channel message ${publicCard.id}`;
    recordDecision(state, { key: slot.key, day: slot.dayKey, slot: slot.at.toISOString(), at: sendAt.toISOString(), status: 'deferred', reason });
    if (!process.env.DRY_RUN) saveState(state);
    console.log(`deferred ${slot.key}: ${reason}`);
    return;
  }
  const stamp = sendStamp(sendAt);
  const caption = quoteCaption(quote, +sendAt);

  // Item 2 format test: the 10:03Z card carries the tagged site link as its first line, the
  // 04:03Z and 16:03Z cards keep it at the bottom as the same-day control. Words and price rows
  // are identical in both arms; only the link block's position changes.
  const variant = slot.at.getUTCHours() === 10;
  const linkBlock = [`📊 كل العيارات لحظة بلحظة + حاسبة الذهب:`, `${tag(SITE + '/', { source: 'telegram', campaign: 'gold-card' })}`, ``];
  const lines = [
    ...(variant ? linkBlock : []),
    `🟡 <b>أسعار الذهب اليوم — ${stamp.dayAr}</b>`,
    `<i>وقت النشر: ${stamp.timeAr} بتوقيت ${CARD_ZONE.ar}</i>`,
    caption.label,
    ...(caption.time ? [caption.time] : []),
    ...(chg ? [chg] : []),
    ``
  ];
  for (const c of list) {
    const usd = c.usd ?? fx[c.code];
    const gram = k => ounceUSD / TROY * k / 24 * usd;
    lines.push(`${c.flag} <b>${c.name}</b> · عيار 21: <b>${f(gram(21), c.d)}</b> · عيار 24: <b>${f(gram(24), c.d)}</b> ${c.cur}`);
  }
  lines.push(
    ``,
    `🌍 الأونصة العالمية: <b>$${f(ounceUSD)}</b>`,
    ...(variant ? [] : [``, `📊 كل العيارات لحظة بلحظة + حاسبة الذهب:`,
      `${tag(SITE + '/', { source: 'telegram', campaign: 'gold-card' })}`]),
    ``,
    `<i>الأسعار للذهب الخام بدون مصنعية أو ضريبة.</i>`
  );
  const sent = await send(lines.join('\n'));
  if (process.env.DRY_RUN) return;
  const messageId = sent?.message_id ?? null;
  const sentAt = Number.isSafeInteger(sent?.date) ? new Date(sent.date * 1000) : new Date();
  const entry = { key: slot.key, day: slot.dayKey, slot: slot.at.toISOString(), at: sentAt.toISOString(),
    message_id: messageId, label: 'وقت النشر: ' + stamp.timeAr,
    quote_at: epoch(quote.quoteAt) && epoch(quote.quoteAt) <= +sendAt + PRICE_WINDOWS.futureToleranceMs ? new Date(epoch(quote.quoteAt)).toISOString() : null,
    quote_label: caption.label,
    visibility: { status: 'unconfirmed', reason: 'accepted by Telegram, public preview not yet checked' } };
  state.posts = (state.posts || []).filter(x => x.key !== slot.key);
  state.posts.push(entry);
  state.posts = state.posts.slice(-80);
  saveState(state);
  // Main, 20 Dec: a state row that says "posted" without saying what posted is the same shape as a
  // green run that published nothing - it cannot be attributed later. On 19 Dec the 16:03 card went
  // out at 18:40 with no id in its row. If the send response carries no message id, ask the channel
  // itself before leaving the row unattributed, and say so in the row if the channel cannot tell us.
  if (!messageId) {
    let recovered = null;
    try {
      const pc = await recentGoldCard({ chat, now: Date.now(), cutoff: +slot.at });
      if (pc && pc.id) recovered = pc.id;
    } catch {}
    entry.message_id = recovered;
    entry.note = recovered
      ? 'message id recovered from the public channel'
      : 'posted but the send response carried no message id; reconcile on a later pass';
    saveState(state);
    console.log(recovered ? `recovered message ${recovered} for ${slot.key}` : `posted ${slot.key} with no message id returned; flagged for reconcile`);
  }
  entry.visibility = await confirmGoldVisibility({ id: messageId, at: +sentAt });
  saveState(state);
  console.log(`preview ${entry.visibility.status} for message ${messageId ?? 'unknown'}${entry.visibility.reason ? ': ' + entry.visibility.reason : ''}`);
  console.log('posted ' + slot.key + ' as message ' + (messageId || 'unknown') + ' to ' + CHAT);
}
if (!process.env.TG_LIB) main().catch(e => { console.error(e.message); process.exit(1); });
export { plan, dueSlot, sendStamp, priceAge, quoteCaption, closedDayCard, CARD_ZONE, GAP_MS, MAX_PRICE_AGE_MIN };
