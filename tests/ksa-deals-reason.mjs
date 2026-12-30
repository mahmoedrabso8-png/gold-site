// The poster's "nothing due" line used to be one sentence for every case, and the guard read it as a
// decline. These tests pin the three cases apart, including the exact 30 Dec 2026 one.
import assert from 'node:assert/strict';
import { nothingDueReason, nextQueued } from '../ksa-deals-reason.mjs';

const tip = {
  id: 'tip-2026-12-30-19',
  template: 'T4',
  status: 'queued',
  send_at: '2026-12-30T19:00:00+03:00', // 16:00:00Z
  text: 'مقارنة السعر',
};

// The 30 Dec 2026 case: the run checked at 15:58:42Z, 78 seconds before the card was due.
{
  const nowMs = Date.parse('2026-12-30T15:58:42Z');
  const reason = nothingDueReason([tip], nowMs);
  assert.match(reason, /Nothing due yet/i, "a card that is not due yet is not a decline");
  assert.match(reason, /tip-2026-12-30-19/, 'the reason must name the next card');
  assert.match(reason, /2026-12-30T16:00:00\.000Z/, 'and the time it is due, in UTC');
  assert.equal(nextQueued([tip], nowMs).id, tip.id);
}

// At or after the card's time it is not "not due yet" any more, and a postable row that is past its
// slot and still queued is said plainly rather than dressed up as one of the other two cases.
{
  const nowMs = Date.parse('2026-12-30T16:00:00Z');
  assert.equal(nextQueued([tip], nowMs), null, 'the card is due, so it is not the next one');
  assert.match(nothingDueReason([tip], nowMs), /past their slot and were not posted/i);
}

// An empty queue says so, and does not pretend a card is coming.
{
  assert.equal(nothingDueReason([], Date.now()), 'Nothing due: no queued items.');
}

// A row that is queued but cannot post (no text) is named as such rather than as "nothing due".
{
  const bare = { id: 'x1', status: 'queued', template: 'T2', send_at: '2026-12-30T10:00:00Z' };
  assert.match(nothingDueReason([bare], Date.parse('2026-12-30T12:00:00Z')), /not postable/i);
}

// A store card with no link is not postable; a tip with no link is.
{
  const store = { id: 's1', status: 'queued', template: 'T2', text: 'x', send_at: '2026-12-30T20:00:00Z' };
  assert.equal(nextQueued([store], Date.parse('2026-12-30T12:00:00Z')), null);
  assert.equal(nextQueued([{ ...store, link: 'https://example.com' }], Date.parse('2026-12-30T12:00:00Z')).id, 's1');
}

// Sent rows are never the next one.
{
  assert.equal(nextQueued([{ ...tip, status: 'sent' }], Date.parse('2026-12-30T12:00:00Z')), null);
}

console.log('ksa-deals-reason: all assertions passed');
