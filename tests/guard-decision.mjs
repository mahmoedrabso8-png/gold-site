// The rule that decides whether a card is ever asked for. It had no test until 30 Dec 2026, and on
// that day it cost a card: run #224 of ksa-deals.yml started at 15:58:30Z, ninety seconds before the
// 19:00 Riyadh tip was due, printed "Nothing due." and finished green. The guard's five-minute lead
// counted that run as cover, so it never asked for the card. This file fails on that behaviour.
import assert from 'node:assert/strict';
import { decideSlot, coveringRun, COVER_LEAD_MS } from '../scripts/guard-decision.mjs';

const M = 60000;
const dueAt = Date.parse('2026-12-30T16:00:00Z'); // 19:00 Riyadh tip
const grace = 10 * M;
const run = (iso, over = {}) => ({
  run_number: 224,
  created_at: new Date(iso).toISOString(),
  status: 'completed',
  conclusion: 'success',
  ...over,
});
const at = (iso) => new Date(iso);
const check = (iso, reason, posted = null, due = 'tip-2026-12-30-19') => ({ checked_at: new Date(iso).toISOString(), due, posted, reason });
const base = { graceMs: grace, label: 'deals tip-2026-12-30-19', retryOnDecline: true };

// 1. The 30 Dec case, exactly. A run that started before the card was due is not cover.
{
  const runs = [run('2026-12-30T15:58:30Z')];
  assert.equal(coveringRun(runs, dueAt), null, 'a run started 90s before the slot cannot have posted it');
  const d = decideSlot({ ...base, now: at('2026-12-30T16:14:35Z'), dueAt, runs, attemptAt: null, lastCheck: null });
  assert.equal(d.action, 'dispatch', 'the card is still missing and nothing has asked for it');
}

// 2. A run that started at or after the slot is cover. If its own record says it did not post, the
//    card gets one retry rather than a permanent skip.
{
  const runs = [run('2026-12-30T16:00:05Z')];
  assert.equal(coveringRun(runs, dueAt).run_number, 224);
  const lc = check('2026-12-30T16:00:12Z', 'Posted less than 50 minutes ago, skipping.');
  const d = decideSlot({ ...base, now: at('2026-12-30T16:20:00Z'), dueAt, runs, attemptAt: null, lastCheck: lc });
  assert.equal(d.action, 'dispatch', 'a decline that is permanent for a card id costs a card for good');
  assert.match(d.why, /one retry|retry/i);
}

// 3. A run whose record says it posted, with the row still missing, is a failed write. Dispatch would
//    post the same card twice, so it raises instead. The record is read as data (posted id and message
//    id), not as words: "Posted less than 50 minutes ago, skipping." begins with the same word and
//    posts nothing.
{
  const runs = [run('2026-12-30T16:00:05Z')];
  const lc = check('2026-12-30T16:00:12Z', 'Posted tip-2026-12-30-19 message 607', { id: 'tip-2026-12-30-19', message_id: 607 });
  const d = decideSlot({ ...base, now: at('2026-12-30T16:20:00Z'), dueAt, runs, attemptAt: null, lastCheck: lc });
  assert.equal(d.action, 'attention');
  assert.match(d.why, /twice/);
}

// 4. A run at or after the slot with no record at all cannot be read either way. Not dispatching on
//    a guess is the safe half: a wrong dispatch posts the card twice.
{
  const runs = [run('2026-12-30T16:00:05Z')];
  const d = decideSlot({ ...base, now: at('2026-12-30T16:20:00Z'), dueAt, runs, attemptAt: null, lastCheck: null });
  assert.equal(d.action, 'attention');
}

// 5. A record from before the slot is not the covering run's record.
{
  const runs = [run('2026-12-30T16:00:05Z')];
  const lc = check('2026-12-30T15:58:44Z', 'Nothing due.');
  const d = decideSlot({ ...base, now: at('2026-12-30T16:20:00Z'), dueAt, runs, attemptAt: null, lastCheck: lc });
  assert.equal(d.action, 'attention', 'an old record cannot stand in for the covering run');
}

// 6. One dispatch per card, not a loop: a recorded attempt ends the matter for that pass.
{
  const runs = [run('2026-12-30T15:58:30Z')];
  const d = decideSlot({ ...base, now: at('2026-12-30T16:25:00Z'), dueAt, runs, attemptAt: '2026-12-30T16:14:35.000Z', lastCheck: null });
  assert.equal(d.action, 'skip');
  assert.match(d.why, /already dispatched/);
}

// 7. A run in flight owns the slot; the guard leaves it alone.
{
  const runs = [run('2026-12-30T16:00:05Z', { status: 'in_progress' })];
  const d = decideSlot({ ...base, now: at('2026-12-30T16:20:00Z'), dueAt, runs, attemptAt: null, lastCheck: null });
  assert.equal(d.action, 'skip');
}

// 8. Inside the grace the poster's own fire still owns the card.
{
  const d = decideSlot({ ...base, now: at('2026-12-30T16:05:00Z'), dueAt, runs: [], attemptAt: null, lastCheck: null });
  assert.equal(d.action, 'wait');
}

// 9. Gold keeps the poster's answer: its declines are rules (weekend close, held card), and a retry
//    there risks a second post on the gold channel.
{
  const runs = [run('2026-12-30T16:00:05Z')];
  const lc = check('2026-12-30T16:00:12Z', 'Held: the market is closed.');
  const d = decideSlot({ ...base, label: 'gold 2026-12-30 16:00', retryOnDecline: false, now: at('2026-12-30T16:20:00Z'), dueAt, runs, attemptAt: null, lastCheck: lc });
  assert.equal(d.action, 'attention');
  assert.doesNotMatch(d.why, /retry/i);
}

// The lead itself: the boundary is the slot, not five minutes before it.
assert.equal(COVER_LEAD_MS, 0, 'a pre-slot run can never cover a slot');
assert.equal(coveringRun([run('2026-12-30T16:00:00Z')], dueAt).run_number, 224, 'exactly at the slot is cover');
assert.equal(coveringRun([run('2026-12-30T15:59:59Z')], dueAt), null, 'one second before the slot is not');

console.log('guard-decision: all assertions passed');

// 9. A closed-day skip is an answer, not a hole (Main, 2 Jan 2027). The poster now writes a check record
//    on every path; before it did, this exact situation raised an attention item twice on a closed day,
//    because a run covered the slot and there was no record to read.
{
  const runs = [run('2027-01-02T14:12:51Z')];
  const lc = { checked_at: '2027-01-02T14:13:02Z', action: 'skipped-by-design', posted: null,
               reason: 'closed day: 2027-01-01:22:00 already posted (message 8097), one card per closed day' };
  const d = decideSlot({ now: at('2027-01-02T14:20:00Z'), dueAt: Date.parse('2027-01-02T14:00:00Z'), graceMs: 0,
                         runs, attemptAt: null, lastCheck: lc, label: 'gold 2027-01-02:14:00', retryOnDecline: false });
  assert.equal(d.action, 'skip', 'a closed-day skip must not be an attention item');
  assert.match(d.why, /by design|closed day/i);
}
// 9b. The same record with no by-design marker, and no reason, is still attention: the branch must not
//     swallow a genuine unknown just because a record exists.
{
  const runs = [run('2027-01-02T14:12:51Z')];
  const lc = { checked_at: '2027-01-02T14:13:02Z', action: 'looked', posted: null, reason: 'nothing due' };
  const d = decideSlot({ now: at('2027-01-02T14:20:00Z'), dueAt: Date.parse('2027-01-02T14:00:00Z'), graceMs: 0,
                         runs, attemptAt: null, lastCheck: lc, label: 'gold 2027-01-02:14:00', retryOnDecline: false });
  assert.equal(d.action, 'attention', 'an unexplained non-post is still attention');
}
