// Saudi gold price card for the KSA channel.
// Reads the numbers from the snapshot that every site build publishes (assets/ksa-card.txt, written by build.mjs),
// so the card and the site can never disagree.
// Site snapshot refresh time is not the quote time. The separate XAU fetch only checks arithmetic.
// Dry run: prints the card. Posting is wired separately once the first card is approved.

const SITE = process.env.MAELUMATII_SITE || 'https://www.maelumatii.com';
import { fetchXAU } from './price-source.mjs';
import { marketClosed } from './price-state.mjs';
import { CARD_ZONE } from './card-zone.mjs';
const KARATS = [24, 22, 21, 18];

// Yesterday's 24K close, in AED per gram, from the same gold_daily table the UAE card compares
// against. Read-only: this is a comparison value, never a price the card prints.
const SB_URL = 'https://kmvadxkjehxfxpeveekg.supabase.co';
const SB_KEY = 'sb_publishable_kWJE1YujD-0VdmAOET0dVw_xOUNu2d1';

const arNum = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function firstPerKarat(html) {
  const out = {};
  // Plain per-gram cells only: a weighted cell (data-w) or one with a making charge (data-mc) is not the gram price.
  const re = /data-p data-k="(\d+)"([^>]*)>([\d,.]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const k = Number(m[1]), attrs = m[2] || '';
    if (/data-w=|data-mc=/.test(attrs)) continue;
    if (out[k] === undefined && KARATS.includes(k)) out[k] = Number(m[3].replace(/,/g, ''));
  }
  return out;
}

// Spot gold, to prove the page's 24K still tracks XAU before anything reaches the channel.
// Returns the quote with its own timestamp: a 200 response is not freshness, and the date on the
// quote is what decides whether this card may call itself today's card.
async function spotUSD() {
  const q = await fetchXAU({ timeout: 15000 });
  if (!(q.usd > 500)) throw new Error('XAU price looks wrong: ' + q.usd);
  return { usd: q.usd, quoteAt: q.quoteAt };
}

// A country's karat ladder must be 24K x k/24, and 24K must track XAU x 3.75 / 31.1035.
function reconcile(p, xau) {
  const bad = [];
  for (const k of [22, 21, 18]) {
    const exp = p[24] * k / 24;
    if (Math.abs(p[k] - exp) / exp > 0.005) bad.push(k + 'K ' + p[k] + ' vs 24K x ' + k + '/24 = ' + exp.toFixed(2));
  }
  const exp24 = xau * 3.75 / 31.1035;
  if (Math.abs(p[24] - exp24) / exp24 > 0.02) bad.push('24K ' + p[24] + ' vs XAU $' + xau + '/oz = ' + exp24.toFixed(2) + ' SAR/g');
  return bad;
}

function sourceTime(html) {
  const m = html.match(/data-provenance="sourceAt">([^<]*)</);
  return m ? m[1].trim() : '';
}

const CLOSED_LABEL = 'آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع، وهذا آخر سعر مرجعي';

// The spot gold week, in UTC: opens Sunday 23:00, closes Friday 22:00, with a daily break between
// 22:00 and 23:00. The most recent completed session is therefore the last Monday-to-Friday 22:00
// close: Friday's close all weekend, and it stops being current when Monday's session closes.
// A quote may carry the last completed session's close; it may not be older than that session.
const SESSION_MAX_MS = 26 * 3600e3; // a full session plus slack
export function lastSessionClose(now) {
  const d = new Date(now);
  for (let i = 0; i <= 5; i++) {
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - i, 22, 0, 0);
    const wd = new Date(t).getUTCDay();
    if (t <= now && wd >= 1 && wd <= 5) return t;
  }
  return null;
}

// The snapshot's own quote timestamp, published by build.mjs next to the four prices it produced.
// Empty when the snapshot predates that field, and then the card keeps saying the quote time is unknown.
const snapshotQuote = html => html.match(/data-quote-at="([^"]*)"/)?.[1].trim() || '';

function snapshotLabels(html, shut, lastClose) {
  const updatedAt = html.match(/data-provenance="fetchedAt">([^<]*)</)?.[1].trim();
  const quoteAt = snapshotQuote(html);
  const closed = /<div\b[^>]*\bdata-price-state="CLOSED"[^>]*>([^<]*)<\/div>/.exec(html)?.[1].trim().startsWith(CLOSED_LABEL);
  return [
    ...(closed ? [CLOSED_LABEL] : []),
    // The session close, as a calendar fact, only when the snapshot cannot date its own quote: with a stamp
    // the quote line below already carries that exact time, and printing both would say the same thing twice.
    ...(shut && lastClose && !Number.isFinite(Date.parse(quoteAt)) ? [`🗓 آخر جلسة مغلقة: ${riyadh(new Date(lastClose).toISOString())}`] : []),
    // Only when the timestamp belongs to this snapshot's prices; never the fetch time, never a later live quote.
    ...(Number.isFinite(Date.parse(quoteAt)) ? [`⏱ وقت السعر لدى المصدر: ${riyadh(quoteAt)}`] : []),
    ...(updatedAt && Number.isFinite(Date.parse(updatedAt)) ? [`🕒 وقت تحديث بيانات الموقع: ${riyadh(updatedAt)}`] : []),
    ...(Number.isFinite(Date.parse(quoteAt)) ? [] : ['وقت السعر لدى المصدر غير موثق لهذه اللقطة، ولا يمكن تأكيد حداثته.']),
  ];
}

// Calendar date in Riyadh, as YYYY-MM-DD. Used only to compare dates, never to print a time.
const riyadhDate = v => {
  const t = Date.parse(v);
  if (!Number.isFinite(t)) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: CARD_ZONE.id, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
};

function riyadh(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const date = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: CARD_ZONE.id, day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: CARD_ZONE.id, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${date}، ${time} بتوقيت ${CARD_ZONE.ar}`;
}

async function fetchPage(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'maelumatii-ksa-card/1.0' } });
  if (!res.ok) throw new Error(`fetch ${url} -> ${res.status}`);
  return res.text();
}

// The previous Riyadh day's snapshot value, for the change line only.
// Returns null on any problem, and the card then omits the line rather than printing a guess.
async function previousCloseAED(now) {
  try {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: CARD_ZONE.id, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    const res = await fetch(`${SB_URL}/rest/v1/gold_daily?day=lt.${day}&order=day.desc&limit=1&select=close_24k`,
      { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } });
    if (!res.ok) return null;
    const rows = await res.json();
    const v = rows?.[0]?.close_24k;
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
}

// The card's own 24K is SAR per gram; gold_daily stores AED per gram at the pegged rates.
// Percentages are FX-neutral across the two pegs, but the conversion keeps the arithmetic explicit.
const AED_SAR = 3.75 / 3.6725;
function changeLine(p24sar, prevAed) {
  if (!Number.isFinite(p24sar) || !Number.isFinite(prevAed) || prevAed <= 0) return '';
  const prevSar = prevAed * AED_SAR;
  const p = (p24sar - prevSar) / prevSar * 100;
  const f = n => n.toFixed(2);
  // Trading days only. On a shut day the caller prints the last-close line instead: the card's own
  // price IS the last close, so a percentage here would claim a movement that did not happen
  // (19 Dec 2026: a Saturday card read "up 0.09% versus yesterday" while its source time was
  // Friday's close - the 0.09% was Friday's close measured against the snapshot before it).
  return Math.abs(p) < 0.01 ? '➖ بدون تغيير يُذكر عن أمس' : p > 0 ? `🔺 ارتفاع ${f(p)}% عن أمس` : `🔻 انخفاض ${f(Math.abs(p))}% عن أمس`;
}

export async function buildCard({ now = Date.now(), previousAed = undefined } = {}) {
  const html = await fetchPage(`${SITE}/assets/ksa-card.txt`);
  const p = firstPerKarat(html);
  const at = sourceTime(html);
  for (const k of KARATS) if (!Number.isFinite(p[k])) throw new Error(`missing ${k}K price in the Saudi snapshot`);
  if (!at) throw new Error('missing source time in the Saudi snapshot');

  // Which session the card is standing on. A shut market is posted, but only as the last close and
  // only with that close's date on the card, so nobody reads a Friday number as a live one.
  const shut = marketClosed(now);
  const lastClose = lastSessionClose(now);
  const today = riyadhDate(new Date(now).toISOString());
  const pageDay = riyadhDate(at);
  if (pageDay !== today) throw new Error(`Saudi snapshot is dated ${pageDay || at} (Riyadh), not today (${today}) - refusing to post a snapshot that was not rebuilt today`);
  const quote = await spotUSD();
  // The session is decided by the timestamp of the quote behind these four numbers. When the snapshot
  // publishes its own, that is the one; the fetch we do here is only arithmetic and cannot date it.
  const linkedAt = snapshotQuote(html);
  const linkedT = Date.parse(linkedAt);
  const liveT = Date.parse(quote.quoteAt || '');
  const quoteT = Number.isFinite(linkedT) ? linkedT : liveT;
  const quoteSrc = Number.isFinite(linkedT) ? `the snapshot's quote stamp ${linkedAt}` : 'the XAU quote';
  if (!Number.isFinite(quoteT)) throw new Error('neither the snapshot nor the XAU quote carries a timestamp, so the price cannot be shown to belong to the last completed session - refusing to post');
  if (quoteT > now + 120000) throw new Error(`${quoteSrc} is in the future - refusing to post`);
  if (lastClose && quoteT < lastClose - SESSION_MAX_MS) {
    const closeDay = riyadhDate(new Date(lastClose).toISOString());
    throw new Error(`newest Saudi quote is dated ${riyadhDate(new Date(quoteT).toISOString())} (Riyadh) and is older than the last completed session, which closed ${closeDay} (Riyadh) - refusing to post a stale price`);
  }
  const bad = reconcile(p, quote.usd);
  if (bad.length) throw new Error('Saudi snapshot does not reconcile, refusing to build a card: ' + bad.join('; '));

  const prevAed = previousAed !== undefined ? previousAed : await previousCloseAED(now);
  const chg = shut ? '➖ بدون تغيير عن آخر إغلاق' : changeLine(p[24], prevAed);

  const lines = [
    shut ? '🥇 أسعار الذهب في السعودية — آخر إغلاق' : '🥇 أسعار الذهب في السعودية اليوم',
    `عيار 24: ${arNum(p[24])} ريال للغرام`,
    `عيار 22: ${arNum(p[22])} ريال للغرام`,
    `عيار 21: ${arNum(p[21])} ريال للغرام`,
    `عيار 18: ${arNum(p[18])} ريال للغرام`,
    '',
    ...snapshotLabels(html, shut, lastClose),
    ...(chg ? [chg] : []),
    'ℹ️ أسعار الذهب الخام بالريال للغرام، بدون مصنعية ولا ضريبة. المصدر: Swissquote عبر معلوماتي.'
  ];
  return { text: lines.join('\n'), prices: p, sourceAt: at };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildCard().then(c => {
    console.log(c.text);
    console.error('\n--- raw:', JSON.stringify({ prices: c.prices, sourceAt: c.sourceAt }));
  }).catch(e => { console.error('FAILED:', e.message); process.exit(1); });
}
