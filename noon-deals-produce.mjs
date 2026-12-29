// noon-deals-produce.mjs — turns one noon product page's own structured data into one deal card.
//
// Why this exists: the KSA deals channel had no producer. ksa-deals-daily.mjs rotates evergreen tips
// from a fixed library, and every store card in the queue came from the November White Friday campaign
// or from hand work. The channel's last real deal was 10 December. A deals channel with no deals is a
// tip channel wearing the wrong name (Main, 19 Dec 2026: build the producer, one store, one card a day).
//
// THE RULE THIS SCRIPT ENFORCES, in code rather than in judgement: a card may only say what the store's
// own page says. noon publishes schema.org Product JSON-LD on every product page carrying the selling
// price, a StrikethroughPrice specification when the page shows a crossed-out price, the seller, the
// stock state and the offer's own priceValidUntil. Every number on the card comes from that block. If
// there is no StrikethroughPrice, there is no card. Nothing here computes a "usual price", infers a
// campaign, or fills a missing field with a guess.
//
// Expiry is the store's own priceValidUntil, not our idea of when an offer probably ends. If the page
// does not state one, there is no card: a card that outlives its offer is a wrong price on the channel.
//
// Whose number is the percentage. Main, 28 Dec 2026: the card reports the store's claim, it does not
// certify it, so the discount is attributed to the page in the card text. And the corroboration the
// page actually shows is carried with it: noon's own "Lowest price in 90 days" badge, when the page
// shows one. Where the page also displays a lower with-offers price beside the plain price, the card
// says the number it quotes is before those offers, so a reader who clicks and sees the smaller
// figure does not feel the card misled them. The quoted price itself stays the JSON-LD price.
//
// Which deal wins. Main, 29 Dec 2026: @uaejobsss is a Saudi prices channel — a reader there watches
// prices for the things they buy, so a 65-inch TV and a washing machine belong on it and a game
// controller is a good discount on something most of them were not shopping for. Highest percentage
// alone cannot tell those apart, so the percentage is weighted by what the item is: phones, laptops,
// tablets, TVs, large appliances and headphones at full weight, gaming and small accessories at 0.8,
// anything unrecognised at 0.9. It is a weight, never a gate: a genuine 70% on a controller still
// beats 20% on a fridge, while a 49% controller loses to a 41% washing machine. The card still prints
// the store's own percentage; the weight only decides which card is made.
//
// The reading happens in the browser (noon refuses plain HTTP clients: Akamai answers a 59KB head with
// no body), and the browser hands this script a JSON array of candidates. This script is the part that
// decides and writes; the fetch is the part that cannot live in a cron.
//
// Usage: node noon-deals-produce.mjs --candidates /tmp/noon-candidates.json [--slot 17:00] [--dry]
//        [--status draft|queued]
//
// Output: one card appended to data/ksa-deals-queue.json, or nothing with a printed reason.

import fs from 'node:fs';

const FILE = 'data/ksa-deals-queue.json';
const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const DRY = argv.includes('--dry');
const CAND = arg('candidates', '/tmp/noon-candidates.json');
const SLOT = arg('slot', '17:00');
const STATUS = arg('status', 'draft');
const MIN_PCT = Number(arg('min-pct', '10'));   // below this a "discount" is noise, not a deal
const RIYADH = '+03:00';

const cands = JSON.parse(fs.readFileSync(CAND, 'utf8'));
const list = Array.isArray(cands) ? cands : cands.candidates || [];

// Repeat window. Main, 20 Dec 2026: a reader who sees the same phone twice in a month learns the
// channel has nothing new, so the check is against the last seven days of cards, not just yesterday's.
// Matching is on the product URL (the same page) and on the store's own title, because noon lists the
// same phone under several variant URLs. A repeat is skipped like any other rejected candidate.
const REPEAT_DAYS = 7;
let history = [];
try {
  history = JSON.parse(fs.readFileSync(FILE, 'utf8'))
    .filter((x) => x.store === 'noon' && x.template === 'T6')
    .filter((x) => Date.parse(x.send_at) > Date.now() - REPEAT_DAYS * 864e5)
    .map((x) => ({ url: String(x.link || '').trim(), name: String((x.facts && x.facts.name) || '').trim().toLowerCase() }));
} catch {}
const isRepeat = (c) => history.some((h) => (h.url && h.url === String(c.url).trim()) || (h.name && h.name === String(c.name).trim().toLowerCase()));

// Fit weight by category. The keywords are deliberately few and the fallback is mild: this is a
// thumb on the scale, not a taxonomy, and an unrecognised item must still be able to win.
const FIT = { full: 1, other: 0.9, accessory: 0.8 };
const FULL_KIND = /\b(iphone|smartphone|phone|laptop|macbook|notebook|tablet|ipad|tv|television|qned|oled|monitor|washing machine|washer|refrigerator|fridge|freezer|dishwasher|air conditioner|split ac|microwave|oven|cooker|dryer|vacuum|water heater|headphone|headphones|earbuds|airpods|headset|speaker|soundbar)\b/i;
const ACCESSORY_KIND = /\b(controller|dualsense|gamepad|joystick|gaming chair|charging station|cable|charger|adapter|power bank|case|cover|protector|mouse|keyboard|hub|stand|tripod|memory card|flash drive|usb flash|dock|holder|mount)\b/i;
const fitOf = (name) => {
  const n = String(name || '');
  if (FULL_KIND.test(n)) return { weight: FIT.full, kind: 'full' };
  if (ACCESSORY_KIND.test(n)) return { weight: FIT.accessory, kind: 'accessory' };
  return { weight: FIT.other, kind: 'other' };
};

const now = Date.now();
const reasons = { no_strike: 0, not_cheaper: 0, out_of_stock: 0, no_validity: 0, expired_validity: 0, small_discount: 0, incomplete: 0, repeat: 0 };
const passed = [];
for (const c of list) {
  if (!c || !c.url || !c.name || !(c.price > 0)) { reasons.incomplete++; continue; }
  if (!(c.strike > 0)) { reasons.no_strike++; continue; }
  if (!(c.price < c.strike)) { reasons.not_cheaper++; continue; }
  if (c.avail && !/InStock/i.test(String(c.avail))) { reasons.out_of_stock++; continue; }
  if (!c.valid) { reasons.no_validity++; continue; }
  const validMs = Date.parse(c.valid);
  if (!Number.isFinite(validMs) || validMs <= now) { reasons.expired_validity++; continue; }
  const pct = Math.round((1 - c.price / c.strike) * 100);
  if (pct < MIN_PCT) { reasons.small_discount++; continue; }
  if (isRepeat(c)) { reasons.repeat++; continue; }
  passed.push({ ...c, pct, validMs, fit: fitOf(c.name) });
}

if (!passed.length) {
  console.log(JSON.stringify({ produced: 0, read: list.length, rejected: reasons }, null, 1));
  console.log('No card: nothing on the page states a crossed-out price that is still valid.');
  process.exit(0);
}

// Best genuine discount wins, weighted by what the item is. Ties go to the cheaper item, which is the
// order the search pages listed after that.
passed.sort((a, b) => b.pct * b.fit.weight - a.pct * a.fit.weight || a.price - b.price);
const pick = passed[0];

// A price that ends in a zero still shows two decimals: "484.4 ر.س" reads as a typo to anyone
// looking at a price, and the second number a deal card shows is the one it is trusted on.
// Whole prices stay whole (1,899 not 1,899.00).
const money = (n) => Number(n).toLocaleString('en-US', {
  minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2,
  maximumFractionDigits: 2,
});
// The card's percentage is arithmetic on two prices the page states, so it is never allowed to be
// larger than the store's own figure: noon rounds its badge down (599/888 shows "خصم 32%"), so a
// rounded-up 33% on the card would contradict the page it links to. Floor, never round up.
// Main, 20 Dec 2026: permanent rule, not a one-off fix. A card may never claim more discount than
// the store's own page does.
const pct = Math.floor((1 - pick.price / pick.strike) * 100);
// The store's title, cut for reading only: noon appends campaign strings ("مع هدايا حصرية…",
// "- نسخة الشرق الأوسط"), and a card that ends mid-parenthesis reads like a broken scrape. The model
// name survives; nothing else is touched, and every number on the card comes from the JSON-LD.
let name = String(pick.name).replace(/\s+/g, ' ').trim();
const paren = name.indexOf(' (');
if (paren >= 25) name = name.slice(0, paren).trim();
name = name.replace(/\s+-\s+نسخة الشرق الأوسط.*$/, '').trim();
name = name.replace(/\s+-\s+Middle East Version\b/i, '').trim();
if (name.length > 78) name = name.slice(0, 75).replace(/[\s،,-]+\S*$/, '') + '…';

// Riyadh wall clock for the card, and the store's own validity limit for the queue.
const fmtRiyadh = (ms, withTime) => new Intl.DateTimeFormat('ar-EG', withTime
  ? { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', numberingSystem: 'latn' }
  : { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', numberingSystem: 'latn' }).format(new Date(ms));
const validText = fmtRiyadh(pick.validMs, true);
const readText = fmtRiyadh(now, true);

const lines = [];
lines.push(`🟡 نون السعودية | ${name}`);
const offersNote = pick.offersPrice > 0 && pick.offersPrice < pick.price ? ' (قبل عروض الخصم)' : '';
lines.push(`السعر على صفحة نون: ${money(pick.price)} ر.س${offersNote} بدل ${money(pick.strike)} ر.س — خصم ${pct}% (نسبة نون على الصفحة)`);
if (pick.lowest90) lines.push('📉 أقل سعر في 90 يوم (شارة نون على الصفحة)');
if (pick.seller && !/^نون$|^noon$/i.test(String(pick.seller).trim())) {
  lines.push(`البائع: ${String(pick.seller).trim()} (بيع عبر نون، وليس نون نفسها)`);
}
lines.push(`🔗 ${pick.url}`);
lines.push(`⏳ قرأناه من صفحة نون في ${readText}، وصلاحيته المعلنة في بيانات الصفحة حتى ${validText}.`);
lines.push('ℹ️ الأسعار والعروض بتتغير، تأكد من صفحة المتجر.');
const text = lines.join('\n');

// Send slot: today at SLOT Riyadh, or the next poster run if that slot has passed. noon sets
// priceValidUntil to the end of the current day, so a card produced late can only go out late: it is
// sent at the next hourly poster run, never held for tomorrow, because tomorrow it would be a dead
// offer. And if what is left of the store's own validity is under MIN_VALID_H, there is no card at
// all: a price that dies an hour after it posts is worse than a quiet day.
const MIN_VALID_H = 3;
const todayRiyadh = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const slotMs = Date.parse(`${todayRiyadh}T${SLOT}:00${RIYADH}`);
let sendMs = slotMs > now ? slotMs : now + 10 * 60000;
if (pick.validMs - sendMs < MIN_VALID_H * 3600e3) {
  console.log(JSON.stringify({ produced: 0, read: list.length, rejected: reasons, reason: `the store's validity ends ${new Date(pick.validMs).toISOString()}, under ${MIN_VALID_H}h after the send time` }, null, 1));
  console.log('No card: too little of the store\'s own validity left to post a price that will not outlive its offer.');
  process.exit(0);
}
const sendDay = new Date(sendMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const sendAt = new Date(sendMs).toISOString();
const expireAt = new Date(pick.validMs).toISOString();

const card = {
  id: `noon-deal-${sendDay}`,
  store: 'noon',
  template: 'T6',
  status: STATUS,
  text,
  link: pick.url,
  send_at: sendAt,
  expire_at: expireAt,
  produced_by: 'noon-deals-produce',
  facts: {
    source: 'noon product page schema.org Product JSON-LD',
    price: pick.price,
    strikethrough: pick.strike,
    discount_pct: pct,
    name: String(pick.name || '').trim(),
    seller: pick.seller || null,
    availability: pick.avail || null,
    price_valid_until: pick.valid,
    lowest_90_days: !!pick.lowest90,
    offers_price: pick.offersPrice > 0 ? pick.offersPrice : null,
    fit_kind: pick.fit.kind,
    fit_weight: pick.fit.weight,
    read_at: new Date().toISOString(),
  },
};

if (DRY) {
  console.log(JSON.stringify({ produced: 1, dry: true, card, rejected: reasons, considered: passed.length }, null, 1));
  process.exit(0);
}

const q = JSON.parse(fs.readFileSync(FILE, 'utf8'));
if (q.some((x) => x.id === card.id)) {
  console.log(`already produced ${card.id}: nothing to add`);
  process.exit(0);
}
// Never let a second deal card share a day: one a day is the design, not a rate to optimise.
const sameDay = q.filter((x) => x.store === 'noon' && x.template === 'T6' && new Date(x.send_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }) === sendDay);
if (sameDay.length) {
  console.log(`a noon deal card already exists for ${sendDay}: ${sameDay[0].id}`);
  process.exit(0);
}
q.push(card);
q.sort((a, b) => Date.parse(a.send_at) - Date.parse(b.send_at));
fs.writeFileSync(FILE, JSON.stringify(q, null, 1) + '\n');
console.log(`wrote ${card.id} (${STATUS}) for ${sendAt}, expires ${expireAt}`);
console.log(text);
console.log(JSON.stringify({ rejected: reasons, considered: passed.length }));
