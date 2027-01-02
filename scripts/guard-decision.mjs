// The slot guard's decision, as functions instead of three inline comparisons.
//
// Why it is a module: until 30 Dec 2026 the rule that decides whether a card is ever asked for lived
// inside scripts/guard-ci.mjs, which talks to the GitHub API at import time and so could not be tested.
// The rule then shipped a hole and no test could have caught it. The rule now lives here, with no
// network and no filesystem, and tests/guard-decision.mjs pins every branch.
//
// THE HOLE, found 30 Dec 2026 on the 19:00 Riyadh tip: run #224 of ksa-deals.yml started at 15:58:30Z,
// ninety seconds before its 16:00Z slot, printed "Nothing due." and finished green. The guard counted
// any run created in the five minutes BEFORE a slot as cover for that slot. A run that starts before a
// card is due cannot have posted it, so that was never cover: the card sat queued and the guard, having
// latched "the poster declined" by card id, would never ask for it again.
//
// The shape is the same one fixed in the mobiles collectors the same morning: a green run that did
// nothing must not count as a fresh attempt. There the collector writes a failure marker and the reader
// requires it; here the poster writes what its check found and the guard reads that instead of reading
// the mere existence of a run.

// A run covers a slot only if it started at or after the moment the card was due. This was 5 minutes
// of lead until 30 Dec 2026, and that lead is what let a pre-slot run silence a slot. Never put it back.
export const COVER_LEAD_MS = 0;

export function coveringRun(runs, dueAt) {
  const covered = (runs || [])
    .filter((r) => new Date(r.created_at).getTime() >= dueAt + COVER_LEAD_MS)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return covered[0] || null;
}

const live = (r) => r.status === 'queued' || r.status === 'in_progress';

// A check record belongs to a slot only if it was written at or after the card was due. A record from
// before the slot is the pre-slot run's own "nothing due yet" and says nothing about the covering run.
export function recordFor(lastCheck, dueAt) {
  if (!lastCheck || !lastCheck.checked_at) return null;
  const t = Date.parse(lastCheck.checked_at);
  if (!Number.isFinite(t) || t < dueAt) return null;
  return lastCheck;
}

// One decision for all three cards (gold slot, deals card, price card). The caller supplies what it
// knows; this returns what to do and the words for the issue.
//   wait      - inside the grace, the poster's own fire still owns it
//   skip      - a dispatch is already recorded for this card, or a run is in flight
//   dispatch  - nothing has asked for the card, or the covering run recorded that it did not post it
//   attention - a run covered the slot and the card is still missing; a person should look
//
// retryOnDecline is on for the KSA cards, whose covering run records its own reason, and off for the
// gold slot, whose poster declines by rule (weekend close, held card) and where a retry risks a second
// post on the gold channel.
export function decideSlot({ now, dueAt, graceMs, runs, attemptAt, lastCheck, label, retryOnDecline }) {
  const t = now.getTime();
  if (t < dueAt + graceMs) {
    return { action: 'wait', why: `${label}: inside its grace until ${new Date(dueAt + graceMs).toISOString()}` };
  }
  if (attemptAt) return { action: 'skip', why: `${label}: already dispatched at ${attemptAt}` };
  const inFlight = (runs || []).filter(live);
  if (inFlight.length) {
    return { action: 'skip', why: `${label}: run in flight (${inFlight.map((r) => '#' + r.run_number).join(', ')}), leaving it` };
  }
  const cover = coveringRun(runs, dueAt);
  if (!cover) {
    const mins = Math.round((t - dueAt) / 60000);
    return { action: 'dispatch', why: `${label}: no run started at or after the slot, ${mins} minutes past it` };
  }
  const rec = recordFor(lastCheck, dueAt);
  const num = '#' + cover.run_number;
  if (!rec) {
    return {
      action: 'attention',
      why: `${label}: run ${num} started at or after the slot, the card is still missing and it left no check record - cannot tell whether it posted. Not dispatching: a wrong dispatch posts the card twice.`,
    };
  }
  // The record says what happened, not just what it looked like: `posted` carries the id and the
  // message id when the run sent something. A reason string is not enough to decide on - "Posted less
  // than 50 minutes ago, skipping." starts with the same word as a real post and posts nothing.
  if (rec.posted) {
    return {
      action: 'attention',
      why: `${label}: run ${num} recorded that it posted ${rec.posted.id} as message ${rec.posted.message_id} and the card is still missing - the write did not land. Not dispatching: that would post it twice.`,
    };
  }
  // A record that says the run declined BY DESIGN (closed day, minimum-gap deferral) is an answer, not a
  // hole (Main, 2 Jan 2027: on a closed day this raised an attention item twice, and a guard that cries
  // twice a day on a healthy day is one people stop reading). Before this branch existed the guard had
  // no record at all to read, which is why a correct closed-day skip looked like a lost card.
  if (rec.action === 'skipped-by-design' || /closed day|minimum gap|deferred/i.test(rec.reason || '')) {
    return { action: 'skip', why: `${label}: run ${num} skipped it by design ("${rec.reason || rec.action}") - not an attention item` };
  }
  if (retryOnDecline) {
    return {
      action: 'dispatch',
      why: `${label}: run ${num} did not post it ("${rec.reason}") - one retry, not a loop`,
    };
  }
  return {
    action: 'attention',
    why: `${label}: run ${num} ran and declined ("${rec.reason}"). Not re-dispatching; the poster decides.`,
  };
}
