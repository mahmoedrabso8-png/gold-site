// Did the gold slot this run was meant to serve actually get handled?
//
// Runs as the last step of telegram.yml, after the poster. Main, 28 Dec 2026: guard.yml was built as a
// second dispatcher on a 15-minute cron and never fired once - 0 of 21 expected fires in 5h23m while its
// neighbours in the same repo fired five times - so the cover has to come from the workflow it guards,
// every time that workflow runs. A slot missed entirely, with no telegram.yml run at all, is the keeper's
// slot-anchored pass's job; this check covers the other half: a run happened and the card still did not.
//
// The rule it applies is the poster's own: every outcome in telegram.mjs writes a row for the slot it
// served - posted (no status), skipped, deferred, held, refused. So a MISSING row means the slot was
// never even considered, which is the only case that is unambiguously broken. A row with a status is a
// decision, and this check does not second-guess decisions.
//
// Usage: node scripts/slot-selfcheck.mjs [--state path/to/telegram-price-state.json]
import fs from 'node:fs';
import { dueSlot } from '../telegram.mjs';

const LEAD_MIN = 12; // SLOT_LEAD_MIN in telegram.mjs
const argi = process.argv.indexOf('--state');
const STATE = argi > -1 ? process.argv[argi + 1] : 'data/telegram-price-state.json';

const now = new Date();
const slots = [dueSlot(now), dueSlot(new Date(now.getTime() - LEAD_MIN * 60000 - 1000))];
const seen = new Set();
const wanted = slots.filter((s) => (seen.has(s.key) ? false : seen.add(s.key)));

let posts;
try {
  posts = JSON.parse(fs.readFileSync(STATE, 'utf8')).posts || [];
} catch (e) {
  console.error(`SLOT SELF-CHECK FAILED: cannot read ${STATE} (${e.message}). The poster ran and left no readable record, so no card can be proven.`);
  process.exit(1);
}

// Match on the slot INSTANT, not the key alone. The poster writes "superseded" placeholder rows for the
// slots before the one it served, and it labels them with the next Dubai day - so a row keyed
// "2026-12-28:14:00" can describe 27 Dec 14:00Z. Matching by key let exactly such a placeholder stand in
// for today's 14:00Z slot on 28 Dec, which is the same mistake as counting a skip row as a post. A row
// covers a slot only when the slot it names is that slot.
const covers = (p, s) => {
  if (p.key !== s.key) return false;
  const at = Date.parse(p.slot);
  return Number.isFinite(at) && Math.abs(at - s.at.getTime()) <= 60000;
};
const missing = wanted.filter((s) => !posts.some((p) => covers(p, s)));
for (const s of wanted) {
  const row = posts.find((p) => covers(p, s));
  if (row) {
    const what = row.status ? `recorded as ${row.status}${row.reason ? ` (${row.reason})` : ''}` : `posted${row.message_id ? ` as message ${row.message_id}` : ''}`;
    console.log(`slot ${s.key}: ${what}`);
  } else {
    console.error(`slot ${s.key}: NO ROW. The slot was due at ${s.at.toISOString()} and nothing in ${STATE} says what happened to it.`);
  }
}

if (missing.length) {
  console.error(`SLOT SELF-CHECK FAILED: ${missing.map((s) => s.key).join(', ')} left no record. A promised card was not posted and not declined.`);
  process.exit(1);
}
console.log('slot self-check: every slot this run could have served has a record');
