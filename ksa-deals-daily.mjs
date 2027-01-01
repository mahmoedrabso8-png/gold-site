// ksa-deals-daily.mjs — the daily tap for the KSA deals channel (@uaejobsss).
//
// Why this exists: the channel's queue was filled by two one-off scripts from the November White
// Friday campaign (ksa-deals-build-queue.mjs rewrites the whole file, ksa-deals-extra.mjs re-slots
// 21 campaign cards into November). Neither is a producer, nothing ran either of them, and the queue
// only drained: 55 sent, 10 expired, 2 left, as of 13 Dec 2026. A channel with no tap goes quiet and
// looks exactly like a broken one.
//
// What it does: appends two evergreen tip cards per day at 13:00 and 19:00 Riyadh, from the tip
// library that is already in the queue (so no new claims are invented here), and stamps each one with
// an expiry of the NEXT day's last slot. A missed slot therefore costs a delay, not the card.
// Idempotent by id: running it twice in a day appends nothing the second time.
//
// Store deal cards stay manual and seasonal on purpose. They carry prices and campaign dates, so they
// must not be generated; the tips are what keep the channel alive between campaigns.
//
// Usage: node ksa-deals-daily.mjs [--dry]

import fs from 'node:fs';
import { pin } from './ksa-deal-refusal.mjs';

const FILE = 'data/ksa-deals-queue.json';
const DRY = process.argv.includes('--dry');
const NOTE = 'ℹ️ الأسعار والعروض بتتغير، تأكد من صفحة المتجر.';
// 13:00 Riyadh belongs to the gold price card (telegram.mjs posts it to the same channel at that
// slot), and a tip queued for 13:00 collided with it: the 50-minute anti-flood gap then blocked the
// tip, which is how six tips expired unposted between 7 and 12 December. Tips take 11:00 and 19:00.
const SLOTS = ['11:00', '19:00'];
const RIYADH = '+03:00';

const q = JSON.parse(fs.readFileSync(FILE, 'utf8'));

// The tip library: every distinct tip body already in the queue, oldest first. Reusing approved
// content rather than writing new claims each day.
const seen = new Set();
const library = [];
for (const item of q) {
  if (item.store !== 'tip' || !item.text) continue;
  const key = item.text.split('\n')[0].trim();
  if (seen.has(key)) continue;
  seen.add(key);
  library.push(item.text);
}
if (!library.length) {
  console.error('no tip bodies in the queue to rotate; refusing to invent content');
  process.exit(1);
}

// The day we are filling: tomorrow, unless it is still before the first slot today.
const now = new Date();
// Riyadh wall clock, read explicitly: the sandbox may run in any zone and a parsed locale string is
// not a reliable hour.
const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
const riyadhHour = Number(parts.find((p) => p.type === 'hour').value);
const dayOffset = riyadhHour < 13 ? 0 : 1;
const riyadhDate = new Date(Date.UTC(Number(parts.find((p) => p.type === 'year').value), Number(parts.find((p) => p.type === 'month').value) - 1, Number(parts.find((p) => p.type === 'day').value)));
const target = new Date(riyadhDate.getTime() + dayOffset * 86400000);
const yyyy = target.getFullYear();
const mm = String(target.getMonth() + 1).padStart(2, '0');
const dd = String(target.getDate()).padStart(2, '0');
const day = `${yyyy}-${mm}-${dd}`;

// Expiry: the last slot of the FOLLOWING day, so a delayed card is still valid tomorrow.
const nextDay = new Date(target.getTime() + 86400000);
const expire = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}T23:59:00${RIYADH}`;

const have = new Set(q.map((p) => p.id));
const added = [];
SLOTS.forEach((time, i) => {
  const id = `tip-${day}-${time.slice(0, 2)}`;
  if (have.has(id)) return;
  // Do not double-book a slot: a hand-written card already within 40 minutes of this one (f11-tip at
  // 19:00 on 13 Dec was exactly this) means the slot is taken, and two cards an hour apart on a quiet
  // channel is worse than one.
  const slotMs = Date.parse(`${day}T${time}:00${RIYADH}`);
  if (q.some((p) => p.status === 'queued' && Math.abs(Date.parse(p.send_at) - slotMs) < 40 * 60000)) return;
  const body = library[(q.length + i) % library.length];
  // Pin the words here, at the moment the row is queued (Main, 1 Jan 2027). The poster refuses the row
  // if the text it is about to send does not hash to this.
  added.push(pin({
    id,
    store: 'tip',
    template: 'T4',
    link: null,
    text: body.includes(NOTE) ? body : `${body}\n${NOTE}`,
    send_at: `${day}T${time}:00${RIYADH}`,
    expire_at: expire,
    status: 'queued',
    produced_by: 'ksa-deals-daily',
  }));
});

if (!added.length) {
  console.log(`already produced for ${day}: nothing to add`);
  process.exit(0);
}

const out = [...q, ...added].sort((a, b) => Date.parse(a.send_at) - Date.parse(b.send_at));
if (DRY) {
  console.log(`DRY RUN — would append ${added.length} card(s) for ${day}, expiry ${expire}`);
  for (const a of added) console.log(` ${a.send_at}  ${a.id}  ${a.text.split('\n')[0].slice(0, 60)}`);
  process.exit(0);
}
fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n');
console.log(`appended ${added.length} card(s) for ${day}, expiry ${expire}`);
for (const a of added) console.log(` ${a.send_at}  ${a.id}`);

// Prove the tap worked rather than assume it: every slot for the target day must now hold a card,
// whether this script wrote it or a hand-written card already occupied the slot.
const after = JSON.parse(fs.readFileSync(FILE, 'utf8')).filter((p) => p.send_at && p.status !== 'expired');
const covered = SLOTS.filter((time) => {
  const slotMs = Date.parse(`${day}T${time}:00${RIYADH}`);
  return after.some((p) => Math.abs(Date.parse(p.send_at) - slotMs) < 40 * 60000);
});
if (covered.length < SLOTS.length) {
  console.error(`FAILED: ${day} has ${covered.length} of ${SLOTS.length} slots covered after writing`);
  process.exit(1);
}
console.log(`verified: ${covered.length} of ${SLOTS.length} slots covered for ${day}`);
