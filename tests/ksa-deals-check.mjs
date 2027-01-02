// Main, 2 Jan 2027: a declined slot must not read as a served one. Nothing here reaches Telegram or
// the queue; it is the shape of the record the poster writes.
import assert from 'node:assert/strict';
import { checkRecord, declineEscalation } from '../ksa-deals-check.mjs';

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

// Main, 2 Jan 2027: one decline is a decision and stays green; three consecutive runs, or still
// declining an hour after the slot, fails the run with the reason in the failing line.
const at = Date.parse(slot);
const one = [{ slot, reason: 'snapshot dated yesterday' }];
assert.equal(declineEscalation({ declines: [], slot, now: at + 20 * 60000 }).red, false, 'no decline, nothing to escalate');
const firstDecline = declineEscalation({ declines: one, slot, now: at + 20 * 60000 });
assert.equal(firstDecline.red, false, 'one decline twenty minutes after its slot is a decision, not a failure');
assert.match(firstDecline.why, /declined once/);
assert.match(firstDecline.why, /snapshot dated yesterday/, 'the reason is carried in the report line');
assert.equal(declineEscalation({ declines: one, slot, now: at + 61 * 60000 }).red, true, 'an hour past the slot is not transient any more');
assert.match(declineEscalation({ declines: one, slot, now: at + 61 * 60000 }).why, /past its slot/);
const three = [one[0], one[0], { slot, reason: 'still the same snapshot' }];
const red = declineEscalation({ declines: three, slot, now: at + 5 * 60000 });
assert.equal(red.red, true, 'three consecutive declines fail the run');
assert.match(red.why, /declined 3 times/);
assert.match(red.why, /still the same snapshot/, 'the newest reason is the one named');
assert.equal(declineEscalation({ declines: three, slot: '2027-01-04T13:00:00+03:00', now: at + 5 * 60000 }).red, false, 'yesterday\'s declines do not follow the day');
console.log('ksa-deals-check: escalation ok');

// The lead field and the declines share one record and neither erases the other (Main, 2 Jan 2027).
const withLead = checkRecord({ checkedAt: '2027-01-03T10:00:05Z', declines: [decline], lead: { card: 'price:2027-01-03', slot, read_at: '2027-01-03T09:59:00Z' }, reason: 'Price card not posted: x' });
assert.equal(withLead.lead.card, 'price:2027-01-03');
assert.equal(withLead.declined.length, 1, 'the lead field does not displace the decline');
assert.equal('lead' in checkRecord({ checkedAt: '2027-01-03T10:00:05Z', reason: 'x' }), false, 'no lead, no field');
console.log('ksa-deals-check: lead ok');

// 1dfa095 replaced the poster's record assembly and left `declines` undeclared: node --check cannot see
// that and no test could reach it, so the next poster run would have died at the end of its work. The
// declaration and its use are one contract, so the test holds them together.
import fs from 'node:fs';
const poster = fs.readFileSync(new URL('../ksa-deals.mjs', import.meta.url), 'utf8');
assert.match(poster, /const declines\s*=\s*\[\]/, 'the poster declares the decline list it carries into every record');
assert.match(poster, /checkRecord\(\{[^}]*declines/, 'the poster passes the decline list to checkRecord');
assert.match(poster, /escalateDeclines\(\)/, 'the poster still escalates a repeated decline');
console.log('ksa-deals-check: poster wiring ok');
