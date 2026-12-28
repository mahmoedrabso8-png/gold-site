// The DGJG archive is the only record of past Dubai Jewellery Group prices: the source answers every
// date with today's price, so a reading this site read and did not commit is gone for good. The step
// that keeps it was `continue-on-error: true`, which is the one kind of step that cannot be silent -
// the loss is permanent and a green run hides it (Main, 28 Dec 2026).
//
// What counts as today's reading: a slot whose Dubai day is today. A read before 09:00 Dubai belongs
// to the previous evening's price and is recorded under no day at all (dgjg-history.mjs, dubaiSlot),
// so before 11:00 Dubai this check asks only that the archive has not stalled.
import fs from 'node:fs';

const FILE = 'data/dgjg-history.json';
const DUBAI = 4 * 3600e3;                     // the UAE has no daylight saving
const nowDubai = new Date(Date.now() + DUBAI);
const today = nowDubai.toISOString().slice(0, 10);
const hourDubai = nowDubai.getUTCHours();

let hist = null;
try { hist = JSON.parse(fs.readFileSync(FILE, 'utf8')); }
catch (e) { console.log(`DGJG archive unreadable: ${e.message}`); process.exit(1); }

const days = Array.isArray(hist.days) ? hist.days : [];
const ats = days.flatMap(d => Object.values(d.slots || {}).map(s => Date.parse(s.at) || 0)).filter(Boolean);
const newest = ats.length ? Math.max(...ats) : 0;
const ageH = newest ? (Date.now() - newest) / 36e5 : null;
const todaySlots = days.find(d => d.day === today);
const slotsToday = todaySlots ? Object.keys(todaySlots.slots || {}).length : 0;

const line = `DGJG archive: ${days.length} days, newest reading ${newest ? new Date(newest).toISOString() : 'none'} (${ageH === null ? 'none' : ageH.toFixed(1) + 'h'}), today ${today} Dubai has ${slotsToday} reading(s)`;
console.log(line);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);

if (hourDubai >= 11) {
  if (!slotsToday) {
    console.log(`::error title=DGJG archive missing today::no reading for ${today} in data/dgjg-history.json, and it is ${hourDubai}:00 Dubai. The source has no history, so that price is lost.`);
    process.exit(1);
  }
} else if (ageH === null || ageH > 30) {
  console.log(`::error title=DGJG archive stalled::the newest reading is ${ageH === null ? 'missing' : ageH.toFixed(1) + 'h old'}, so no reading has landed for over a day.`);
  process.exit(1);
}
console.log('DGJG archive carries a reading for today');
