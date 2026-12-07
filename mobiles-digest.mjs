// Daily cross-site Mobiles & Gulf Tools Telegram digest for @emaratijob.
// Fetches https://mobiles.maelumatii.com/drops.json and posts top verified daily price drops once per day.
import fs from 'node:fs';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.MOBILES_DIGEST_CHAT || '@emaratijob';
const FEED_URL = process.env.MOBILES_DROPS_URL || 'https://mobiles.maelumatii.com/drops.json';
const DRY = process.env.DRY_RUN === '1';
const STATE = 'data/mobiles-digest-state.json';
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });

// Correction path: EDIT_MESSAGE_ID=<id> EDIT_TEXT_FILE=<repo path> edits an already posted
// message in place instead of posting a new one (7 Dec 2026, the day the drop percentages
// turned out to be built on a wrong Amazon read). Same bot token, no new post.
if (process.env.EDIT_MESSAGE_ID) {
  const file = process.env.EDIT_TEXT_FILE;
  if (!file) throw new Error('EDIT_TEXT_FILE missing');
  const text = fs.readFileSync(file, 'utf8').trim();
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/editMessageText`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT, message_id: +process.env.EDIT_MESSAGE_ID, text, disable_web_page_preview: true }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error('editMessageText: ' + JSON.stringify(j));
  console.log('edited message_id', process.env.EDIT_MESSAGE_ID, '->', j.result.message_id);
  process.exit(0);
}

if (!TOKEN && !DRY) throw new Error('TELEGRAM_BOT_TOKEN missing');

let lastDate = '';
try { lastDate = String(JSON.parse(fs.readFileSync(STATE, 'utf8')).date || ''); } catch {}
if (lastDate === today && process.env.FORCE !== '1') {
  console.log(`mobiles digest already posted for ${today}: skipping`);
  process.exit(0);
}

const r = await fetch(FEED_URL + '?t=' + Date.now(), { headers: { 'cache-control': 'no-cache' } });
if (!r.ok) {
  console.log(`drops feed unavailable (${r.status}): skipping`);
  process.exit(0);
}
const d = await r.json();
const items = (d.drops || []).slice(0, 6);
if (!items.length) {
  console.log('no price drops in feed: skipping');
  process.exit(0);
}

const lines = [
  `📱 أبرز تخفيضات الموبايلات اليوم · ${today}`,
  '',
  ...items.map((x, i) => `${i + 1}) ${x.name}\n📉 نزل ${x.pct}% (كان ${x.prev} ← الآن ${x.cur} ${x.sym} في ${x.country})\n🔗 ${x.url}`),
  '',
  '🧮 أدوات سريعة تهمّك اليوم:',
  '• موعد صرف الرواتب بالسعودية: https://tools.maelumatii.com/calc/saudi-salary-date/',
  '• نصاب الزكاة اليوم بالذهب والفضة: https://tools.maelumatii.com/calc/nisab/',
  '• مواقيت الصلاة في 100 مدينة خليجية: https://www.mawaqitak.tech/',
  '• كل تخفيضات الموبايلات: https://mobiles.maelumatii.com/',
];
const text = lines.join('\n');

if (DRY) {
  console.log(text);
  process.exit(0);
}

const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ chat_id: CHAT, text, disable_web_page_preview: true }),
});
const j = await res.json();
if (!j.ok) throw new Error('sendMessage: ' + JSON.stringify(j));
fs.writeFileSync(STATE, JSON.stringify({ date: today, posted_at: new Date().toISOString(), count: items.length }, null, 1) + '\n');
console.log('mobiles digest posted, message_id:', j.result.message_id);
