// Main, 2 Jan 2027: a declined slot must not read as a served one. Nothing here reaches Telegram or
// the queue; it is the shape of the record the poster writes.
import assert from 'node:assert/strict';
import { checkRecord } from '../ksa-deals-check.mjs';

const slot = '2027-01-03T13:00:00+03:00';
const decline = { slot, reason: 'Saudi snapshot is dated 2027-01-02 (Riyadh), not today (2027-01-03)' };

// A clean run writes no declined field at all, so a reader that does not know the field keeps working.
const clean = checkRecord({ checkedAt: '2027-01-02T16:07:59Z', due: 'tip-1', posted: { id: 'tip-1', message_id: 619 }, reason: 'Posted tip-1 message 619' });
assert.equal('declined' in clean, false);
assert.equal(clean.posted.message_id, 619);

// The decline is written when it happens...
const first = checkRecord({ checkedAt: '2027-01-03T10:00:05Z', declines: [decline], reason: 'Price card not posted: ' + decline.reason });
assert.equal(first.declined.length, 1);
assert.equal(first.declined[0].slot, slot);
assert.equal(first.posted, null);

// ...and it survives the run's closing line, which is the write that used to erase it.
const closing = checkRecord({ checkedAt: '2027-01-03T10:00:09Z', declines: [decline], reason: 'Nothing due: no queued items.' });
assert.equal(closing.reason, 'Nothing due: no queued items.');
assert.equal(closing.declined.length, 1, 'the decline outlives the closing line');
assert.match(closing.declined[0].reason, /not today/);

// Two declines in one run are both kept.
const both = checkRecord({ checkedAt: '2027-01-03T10:00:10Z', declines: [decline, { slot, reason: 'second' }], reason: 'x' });
assert.equal(both.declined.length, 2);

console.log('ksa-deals-check: ok');
