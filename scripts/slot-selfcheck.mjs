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
import { dueSlot, slotInstant } from '../telegram.mjs';

const LEAD_MIN = 12; // SLOT_LEAD_MIN in telegram.mjs
const argi = process.argv.indexOf('--state');
const STATE = argi > -1 ? process.argv[argi + 1] : 'data/telegram-price-state.json';

// --now exists for the test only: the bug this check had could only be reproduced after 22:00Z, when
// the served slot is keyed to the next Dubai day, so a fixture built from the real clock is red for two
// hours a night and green all day. Nothing in the workflows passes it.
const nowArg = process.argv.indexOf('--now');
const now = nowArg > -1 ? new Date(process.argv[nowArg + 1]) : new Date();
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

// Declines have to prove themselves (Main, 28 Dec). A row that says "skipped" is a claim that we chose
// not to post, and the difference between "we chose not to post this" and "nothing posted and the run
// said success" is the whole point of this check. Two kinds are allowed, each with its evidence:
//   superseded by HH:MM  - only if a card for a LATER slot was already posted when the decision was written.
//   closed day: ...      - the closed-day rule, which names the card it deferred to in its own reason.
// A refused row must carry the age of the price that made it refuse. Anything else fails the run.
//
// Scope: the decisions written by THIS run (last 30 minutes), not an audit of history. Pass --audit to
// widen it to 24 hours for review.
const AUDIT = process.argv.includes('--audit');
const WINDOW_MS = (AUDIT ? 24 : 0.5) * 3600e3;
const recent = posts.filter((p) => p.status && Date.parse(p.at) >= now.getTime() - WINDOW_MS);
const problems = [];
for (const row of recent) {
  const reason = String(row.reason || '');
  const sup = reason.match(/superseded by (\d{1,2}:\d{2})/);
  if (row.status === 'skipped' && sup) {
    // (1) الصف يجب أن يحمل لحظة فتحته الحقيقية. مفتاحه يقول أي يوم وأي فتحة، وطابعه الزمني يجب أن يطابق
    // تلك اللحظة بالضبط: صف يقول 2026-12-29:02:00 ويحمل 2026-12-28T02:00:00Z يتحدث عن فتحة في يوم آخر.
    // هذا بالضبط ما كتبه الكود القديم في 28 ديسمبر: خمس فتحات من يوم 29 بطوابع من يوم 28.
    const keySlot = String(row.key || '').split(':').slice(1).join(':');
    const rowSlot = Date.parse(row.slot);
    const named = row.day && keySlot ? slotInstant(row.day, keySlot) : null;
    if (!named || !Number.isFinite(rowSlot) || Math.abs(named.getTime() - rowSlot) > 60000) {
      problems.push(`${row.key}: declined for slot ${keySlot || '?'} of ${row.day || '?'} but stamped ${row.slot} - the row names a moment that is not that slot`);
      continue;
    }
    // (2) التجاوز يستند إلى بطاقة فتحة أحدث، فيجب أن تكون موجودة. ترتيب الكتابة لا يثبت شيئاً: المنشور
    // يكتب صفوف التجاوز أولاً ثم ينشر البطاقة في التشغيل نفسه، فشرط «نُشرت قبل كتابة الصف» كان يفشل
    // كل تجاوز مشروع. الشرط الصحيح أن البطاقة موجودة، لا أنها سبقت الصف.
    // (3) البطاقة التي تجاوزت الفتحة تُطلب بلحظتها لا بيومها. مفتاح الصف يقول أي يوم دبي يخصه، وفتحة
    // 22:00Z تخص يوم دبي التالي - فشرط «نفس اليوم» كان يمنع الفحص من رؤية بطاقة صحيحة أبدًا في تلك
    // الليلة (1 Jan 2027، التشغيل 53045994282: صف 2026-12-31:18:00 متجاوَز بالبطاقة 2027-01-01:22:00).
    // الشرط الصحيح: بطاقة منشورة لفتحة لحظتها بعد لحظة الصف المتجاوَز، أيًا كان اليوم الذي كُتب في مفتاحها.
    const card = posts.some((p) => !p.status && Number.isFinite(Date.parse(p.slot)) && Date.parse(p.slot) > rowSlot);
    if (!card) {
      problems.push(`${row.key}: declined as "${reason}" but no card exists for a later slot than ${row.slot}`);
    }
  } else if (row.status === 'skipped' && /closed day:\s*(\S+)\s+already posted/.test(reason)) {
    // The closed-day rule defers to a card it names. That card has to exist and be posted, or the reason
    // is a claim about a post that never happened.
    const named = reason.match(/closed day:\s*(\S+)\s+already posted/)[1];
    const card = posts.find((p) => p.key === named && !p.status);
    if (!card) problems.push(`${row.key}: declined as a closed day on the strength of "${named}", but no posted row for ${named} exists`);
  } else if (row.status === 'refused' && !/\d+\s*m\b|\d+\s*min/.test(reason)) {
    problems.push(`${row.key}: refused without recording the price age (reason: "${reason}")`);
  }
}

if (problems.length) {
  for (const p of problems) console.error(`DECLINE NOT PROVEN: ${p}`);
  console.error(`SLOT SELF-CHECK FAILED: ${problems.length} decline(s) without the evidence that justifies them`);
  process.exit(1);
}

if (missing.length) {
  console.error(`SLOT SELF-CHECK FAILED: ${missing.map((s) => s.key).join(', ')} left no record. A promised card was not posted and not declined.`);
  process.exit(1);
}
console.log('slot self-check: every slot this run could have served has a record');
