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
// Read once at noon, then read again before the post. Main, 29 Dec 2026: the noon card was being
// read at 12:16 and posted at 17:21, five hours later, and a deals channel exists so a reader can
// catch a price that is still there. So --verify <card-id> runs minutes before the slot with a fresh
// read of the same page and does exactly one of three things: restate the card from that read when the
// numbers hold, rebuild it when they moved, or mark the row dropped when the offer is gone or its
// validity has passed. It never posts, and it never edits a card into something no one approved: the
// text it writes is the same builder on the page as it stands.
//
// The reading happens in the browser (noon refuses plain HTTP clients: Akamai answers a 59KB head with
// no body), and the browser hands this script a JSON array of candidates. This script is the part that
// decides and writes; the fetch is the part that cannot live in a cron.
//
// Usage: node noon-deals-produce.mjs --candidates /tmp/noon-candidates.json [--slot 17:00] [--dry]
//        [--status draft|queued] [--verify <card-id>] [--send-at-now] [--file <queue path>]
//
// Output: one card appended to data/ksa-deals-queue.json, or nothing with a printed reason.

import fs from 'node:fs';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const FILE = arg('file', 'data/ksa-deals-queue.json');
const DRY = argv.includes('--dry');
const VERIFY = arg('verify', '');
const SEND_AT_NOW = argv.includes('--send-at-now');
const CAND = arg('candidates', '/tmp/noon-candidates.json');
const SLOT = arg('slot', '17:00');
// Main, 2 Jan 2027: an approved card is written queued, in the same call that produces it. Setting the
// status by hand between producing and posting is the step where a card goes missing, and the person
// setting it is a wake at four in the afternoon. The default stays draft: a producer run that has not
// been approved must never queue anything.
const APPROVED = argv.includes('--approved');
const STATUS = arg('status', APPROVED ? 'queued' : 'draft');
const MIN_PCT = Number(arg('min-pct', '10'));   // below this a "discount" is noise, not a deal
// Candidate floor, set by Main on 23 December 2026 after a 14-riyal water pump at 71% outranked a
// 1,099-riyal tablet at 45%: a big percentage off a trivial item is not a deal, whatever the number
// says. Candidates below this are rejected before ranking, so the percentage still decides among the
// rest. It lives here, in code, because a floor an agent has to remember is a floor that disappears on
// the morning it matters - which is what happened between 23 December and 1 January, when this rule
// existed only in one uncommitted working copy. Do not move it back into a checklist.
const MIN_PRICE = Number(arg('min-price', '150'));
const RIYADH = '+03:00';

// Test-only clock. Main, 1 Jan 2027: a test whose colour depends on the wall clock is a bug class, so
// the code under test takes the instant instead of reading one. Absent --now, nothing changes: every
// call below falls back to Date.now(). The flag exists so a fixture can pin a Dubai day boundary.
const NOW_MS = (() => { const v = arg('now', ''); const ms = Date.parse(v); return Number.isFinite(ms) ? ms : null; })();
const clockMs = () => (NOW_MS === null ? Date.now() : NOW_MS);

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
    .filter((x) => Date.parse(x.send_at) > clockMs() - REPEAT_DAYS * 864e5)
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

const now = clockMs();
const reasons = { below_floor: 0, no_strike: 0, not_cheaper: 0, out_of_stock: 0, no_validity: 0, expired_validity: 0, small_discount: 0, incomplete: 0, repeat: 0 };
const passed = [];
for (const c of list) {
  if (!c || !c.url || !c.name || !(c.price > 0)) { reasons.incomplete++; continue; }
  if (Number(c.price) < MIN_PRICE) { reasons.below_floor++; continue; }
  if (!(c.strike > 0)) { reasons.no_strike++; continue; }
  if (!(c.price < c.strike)) { reasons.not_cheaper++; continue; }
  if (c.avail && !/InStock/i.test(String(c.avail))) { reasons.out_of_stock++; continue; }
  if (!c.valid) { reasons.no_validity++; continue; }
  const validMs = Date.parse(c.valid);
  if (!Number.isFinite(validMs) || validMs <= now) { reasons.expired_validity++; continue; }
  const pct = Math.round((1 - c.price / c.strike) * 100);
  if (pct < MIN_PCT) { reasons.small_discount++; continue; }
  if (isRepeat(c)) { reasons.repeat++; continue; }
  passed.push({ ...c, listPrice: !!(c.listPrice || c.list_price), pct, validMs, fit: fitOf(c.name) });
}

if (!VERIFY && !passed.length) {
  console.log(JSON.stringify({ produced: 0, read: list.length, rejected: reasons }, null, 1));
  console.log('No card: nothing on the page states a crossed-out price that is still valid.');
  process.exit(0);
}

// Best genuine discount wins, weighted by what the item is. Ties go to the cheaper item, which is the
// order the search pages listed after that.
// Main, 2 Jan 2027: a candidate whose only "before" is a list price ranks below one where the price
// actually fell, even at a smaller percentage. The reader who checks must not find that our figure was
// arithmetic against a number nobody charges.
if (!VERIFY) passed.sort((a, b) => (a.listPrice ? 1 : 0) - (b.listPrice ? 1 : 0) || b.pct * b.fit.weight - a.pct * a.fit.weight || a.price - b.price);
const pick = VERIFY ? null : passed[0];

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
const pct = pick ? Math.floor((1 - pick.price / pick.strike) * 100) : 0;
// The store's title, cut for reading only: noon appends campaign strings ("مع هدايا حصرية…",
// "- نسخة الشرق الأوسط"), and a card that ends mid-parenthesis reads like a broken scrape. The model
// name survives; nothing else is touched, and every number on the card comes from the JSON-LD.
const cardName = (raw, shortName) => {
  // Main, 2 Jan 2027: a name cut mid-phrase reads as something we did not finish. When the producer
  // knows a short name that is a name - the maker's own model line plus the category - the card uses
  // it. Otherwise the cut drops trailing connectors so the line never ends on "and".
  if (shortName && String(shortName).trim()) return String(shortName).replace(/\s+/g, ' ').trim();
  let name = String(raw).replace(/\s+/g, ' ').trim();
  const paren = name.indexOf(' (');
  if (paren >= 25) name = name.slice(0, paren).trim();
  name = name.replace(/\s+-\s+نسخة الشرق الأوسط.*$/, '').trim();
  name = name.replace(/\s+-\s+Middle East Version\b/i, '').trim();
  if (name.length > 78) {
    name = name.slice(0, 75).replace(/[\s،,-]+\S*$/, '');
    name = name.replace(/[\s،,-]+(and|with|for|plus|و|مع|من|في|على|إلى|عن|أو)$/i, '');
    name += '…';
  }
  return name;
};

// Riyadh wall clock for the card, and the store's own validity limit for the queue.
const fmtRiyadh = (ms, withTime) => new Intl.DateTimeFormat('ar-EG', withTime
  ? { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', numberingSystem: 'latn' }
  : { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', numberingSystem: 'latn' }).format(new Date(ms));

// One builder, used when the card is produced and again when the page is re-read just before posting.
// Main, 29 Dec 2026: a card read at 12:16 and posted at 17:21 is five hours old, and a reader who acts
// on it may find the price gone. The re-read must restate every number rather than append to the old
// ones, which means the text is a function of one read, not of two.
// The identity Main approves (1 Jan 2026): the row id plus a short hash of the exact text. Two
// artefacts - a message quoting the card and a row in the queue - drifted apart on 1 Jan by a
// two-minute read-time line, and nothing tied them together. A hash makes 'same numbers' a check
// instead of an argument: the approval names the hash, and the poster must refuse to send when the
// text no longer hashes to it. sha() is exported so the poster and the tests hash the same way.
export const sha = (t) => crypto.createHash('sha256').update(String(t), 'utf8').digest('hex').slice(0, 16);

const buildCardText = (pick, pct, readMs) => {
  const validText = fmtRiyadh(pick.validMs, true);
  const readText = fmtRiyadh(readMs, true);
  const lines = [];
  lines.push(`🟡 نون السعودية | ${cardName(pick.name, pick.shortName || pick.short_name)}`);
  const offersNote = pick.offersPrice > 0 && pick.offersPrice < pick.price ? ' (قبل عروض الخصم)' : '';
  if (pick.listPrice) {
    // Main, 2 Jan 2027: when the struck-through number is the maker's list price - the same number
    // another marketplace or the vendor itself shows as a list price - the card names it as a list
    // price and does not present the percentage as a saving. A reader who checks finds the same
    // "before" everywhere, so calling it a price that fell would be arithmetic dressed as news.
    lines.push(`السعر على صفحة نون: ${money(pick.price)} ر.س${offersNote}`);
    lines.push(`سعر القائمة: ${money(pick.strike)} ر.س — خصم ${pct}% من القائمة، مش من آخر سعر بيع`);
  } else {
    lines.push(`السعر على صفحة نون: ${money(pick.price)} ر.س${offersNote} بدل ${money(pick.strike)} ر.س — خصم ${pct}% (نسبة نون على الصفحة)`);
  }
  if (pick.lowest90) lines.push('📉 أقل سعر في 90 يوم (شارة نون على الصفحة)');
  if (pick.seller && !/^نون$|^noon$/i.test(String(pick.seller).trim())) {
    lines.push(`البائع: ${String(pick.seller).trim()} (بيع عبر نون، وليس نون نفسها)`);
  }
  lines.push(`🔗 ${pick.url}`);
  lines.push(`⏳ قرأناه من صفحة نون في ${readText}، وصلاحيته المعلنة في بيانات الصفحة حتى ${validText}.`);
  lines.push('ℹ️ الأسعار والعروض بتتغير، تأكد من صفحة المتجر.');
  return lines.join('\n');
};

const text = pick ? buildCardText(pick, pct, now) : '';

// RE-READ BEFORE POSTING. Main, 29 Dec 2026: a card read at 12:16 and posted at 17:21 is five hours
// old, and a deals channel exists so a reader can catch a price that is still there. The queue row is
// written at noon; this mode runs minutes before the slot with a fresh read of the same page and does
// one of three things: restate the card from that read when the numbers hold, rebuild it when they
// moved, or drop the row when the offer is gone or its validity has passed. It never posts.
if (VERIFY) {
  const out = (o) => { console.log(JSON.stringify(o, null, 1)); process.exit(0); };
  const q = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const row = q.find((x) => x.id === VERIFY);
  if (!row) out({ verified: false, reason: `no row ${VERIFY}` });
  const fresh = list.find((c) => String(c.url || '').trim() === String(row.link || '').trim());
  const nowMs = clockMs();
  const drop = (why) => {
    row.status = 'dropped';
    row.drop_reason = why;
    row.dropped_at = new Date(nowMs).toISOString();
    fs.writeFileSync(FILE, JSON.stringify(q, null, 1) + '\n');
    out({ verified: false, dropped: true, reason: why });
  };
  if (!fresh) drop('the product page no longer states the offer');
  const bad = [];
  if (!(fresh.strike > 0)) bad.push('no struck price on the page');
  if (!(fresh.price < fresh.strike)) bad.push('price is no longer below the struck price');
  if (fresh.avail && !/InStock/i.test(String(fresh.avail))) bad.push('out of stock');
  const validMs = Date.parse(fresh.valid || '');
  if (!Number.isFinite(validMs) || validMs <= nowMs) bad.push('the page validity has passed');
  const pctNow = Math.floor((1 - fresh.price / fresh.strike) * 100);
  if (pctNow < MIN_PCT) bad.push(`discount now ${pctNow}%, under ${MIN_PCT}%`);
  if (bad.length) drop(bad.join('; '));
  const before = {
    price: row.facts ? row.facts.price : null,
    strikethrough: row.facts ? row.facts.strikethrough : null,
    discount_pct: row.facts ? row.facts.discount_pct : null,
  };
  const changed = Number(before.price) !== Number(fresh.price) || Number(before.strikethrough) !== Number(fresh.strike);
  row.text = buildCardText({ ...fresh, validMs }, pctNow, nowMs);
  row.text_sha256 = sha(row.text);
  row.expire_at = new Date(validMs).toISOString();
  // Option two (Main, 29 Dec 2026): the re-read is the last thing before the send, so the row's send
  // time becomes the moment of this read and the poster is dispatched right after it. The dispatch
  // itself is not done here — this records that it is being requested, with the read it is based on,
  // so a card that looks early or late can be traced to the read that produced it.
  if (SEND_AT_NOW) {
    row.send_at = new Date(nowMs).toISOString();
    row.dispatch = { requested_at: new Date(nowMs).toISOString(), read_at: new Date(nowMs).toISOString(), based_on: 'verify re-read' };
  }
  row.facts = {
    ...(row.facts || {}),
    price: fresh.price,
    strikethrough: fresh.strike,
    discount_pct: pctNow,
    availability: fresh.avail || null,
    seller: fresh.seller || null,
    price_valid_until: fresh.valid,
    read_at: new Date(nowMs).toISOString(),
    verified_at: new Date(nowMs).toISOString(),
    ...(changed ? { price_changed_from: before } : {}),
  };
  fs.writeFileSync(FILE, JSON.stringify(q, null, 1) + '\n');
  out({ verified: true, changed, before, after: { price: fresh.price, strikethrough: fresh.strike, discount_pct: pctNow }, text: row.text });
}

// Send slot: today at SLOT Riyadh, or the next poster run if that slot has passed. noon sets
// priceValidUntil to the end of the current day, so a card produced late can only go out late: it is
// sent at the next hourly poster run, never held for tomorrow, because tomorrow it would be a dead
// offer. And if what is left of the store's own validity is under MIN_VALID_H, there is no card at
// all: a price that dies an hour after it posts is worse than a quiet day.
const MIN_VALID_H = 3;
const todayRiyadh = new Date(clockMs()).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const slotMs = Date.parse(`${todayRiyadh}T${SLOT}:00${RIYADH}`);
const slotPassed = !(slotMs > now);
let sendMs = slotPassed ? now + 10 * 60000 : slotMs;
// Main, 1 Jan 2027: the passed-slot path stays as it is - the harm is one early card and one blocked
// slot - but it must be visible rather than inferred from a gap in the queue. One line when it is
// taken, naming whether it crosses into the next Riyadh day, because that is the part that moves the
// card's key and the day the same-day guard will then see as taken.
if (slotPassed) {
  const rolledDay = new Date(sendMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
  console.log(`slot ${SLOT} Riyadh has already passed (${new Date(slotMs).toISOString()}); this card goes at the next poster run, ${new Date(sendMs).toISOString()}${rolledDay !== todayRiyadh ? ` - which crosses into ${rolledDay}, so the card is keyed to that day` : ''}`);
}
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
  text_sha256: sha(text),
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
    list_price: !!pick.listPrice,
    offers_price: pick.offersPrice > 0 ? pick.offersPrice : null,
    fit_kind: pick.fit.kind,
    fit_weight: pick.fit.weight,
    read_at: new Date(clockMs()).toISOString(),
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
