// Saudi gold price card for the KSA channel.
// Reads the numbers from our own published Saudi page, so the card and the site can never disagree.
// Every figure is stamped with the source time the page itself reports. No estimates, no ranges.
// Dry run: prints the card. Posting is wired separately once the first card is approved.

const SITE = process.env.MAELUMATII_SITE || 'https://www.maelumatii.com';
const KARATS = [24, 21, 18];

const arNum = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function firstPerKarat(html) {
  const out = {};
  const re = /data-p data-k="(\d+)"[^>]*>([\d,.]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const k = Number(m[1]);
    if (out[k] === undefined && KARATS.includes(k)) out[k] = Number(m[2].replace(/,/g, ''));
  }
  return out;
}

function sourceTime(html) {
  const m = html.match(/data-provenance="sourceAt">([^<]*)</);
  return m ? m[1].trim() : '';
}

function riyadh(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const date = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' }).format(d);
  return `${date}، ${time} بتوقيت السعودية`;
}

async function fetchPage(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'maelumatii-ksa-card/1.0' } });
  if (!res.ok) throw new Error(`fetch ${url} -> ${res.status}`);
  return res.text();
}

export async function buildCard() {
  const html = await fetchPage(`${SITE}/saudi/`);
  const p = firstPerKarat(html);
  const at = sourceTime(html);
  for (const k of KARATS) if (!Number.isFinite(p[k])) throw new Error(`missing ${k}K price on the Saudi page`);
  if (!at) throw new Error('missing source time on the Saudi page');

  // Gold pound: 8 grams of 21K, the weight our own gold-pound article publishes.
  // This line is our own arithmetic on the 21K price above, not a quoted product price.
  const pound = p[21] * 8;

  const lines = [
    '🥇 أسعار الذهب في السعودية اليوم',
    `عيار 24: ${arNum(p[24])} ريال للغرام`,
    `عيار 21: ${arNum(p[21])} ريال للغرام`,
    `عيار 18: ${arNum(p[18])} ريال للغرام`,
    `جنيه الذهب (8 جرام عيار 21): ${arNum(pound)} ريال`,
    '',
    `🕒 وقت المصدر: ${riyadh(at)}`,
    'ℹ️ أسعار الذهب الخام بالريال للغرام، بدون مصنعية ولا ضريبة. المصدر: Gold-API عبر معلوماتي.'
  ];
  return { text: lines.join('\n'), prices: p, pound, sourceAt: at };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildCard().then(c => {
    console.log(c.text);
    console.error('\n--- raw:', JSON.stringify({ prices: c.prices, pound: c.pound, sourceAt: c.sourceAt }));
  }).catch(e => { console.error('FAILED:', e.message); process.exit(1); });
}
