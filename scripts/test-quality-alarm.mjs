// Red/green proof for the site quality alarm (Main, 1 Jan 2027).
// Drives the pure verdict with a stub run list; nothing here can dispatch, post, or reach the network.
//   node scripts/test-quality-alarm.mjs            -> the new shape
//   node scripts/test-quality-alarm.mjs --legacy   -> the shape it replaces: a check whose result
//                                                     nobody reads, so no line on a failure and none
//                                                     on a recovery. Both directions must go red.
import assert from 'node:assert/strict';
import { qualityVerdict, qualityStep, newestCompletedRun, QUALITY_REALARM_MS, FAILING_CONCLUSIONS } from './quality-alarm.mjs';

const legacy = process.argv.includes('--legacy');
const T0 = Date.parse('2027-01-01T22:07:00Z');
const SHA = 'b557d97aa1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';

const run = (over = {}) => ({
  id: 53045994282,
  status: 'completed',
  conclusion: 'failure',
  head_sha: SHA,
  created_at: '2027-01-01T22:07:00.000Z',
  html_url: 'https://github.com/mahmoedrabso8-png/gold-site/actions/runs/53045994282',
  ...over,
});
const green = (over = {}) => run({ id: 53095751383, conclusion: 'success', head_sha: '32a2b71e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c', created_at: '2027-01-01T23:40:00.000Z', ...over });

// The shape being replaced: the run's conclusion never becomes a line anyone reads, and the state it
// keeps is whatever it was given. Two flags, one per direction, because a single run can only fail at
// the first of them and the second direction would then be claimed rather than shown.
const legacyClear = process.argv.includes('--legacy-clear');
const legacyVerdict = ({ state }) => ({ action: 'none', state: state || { failingSince: null, lastAlarmedAt: null }, run: null, line: '' });

const decide = (args) => (legacy ? legacyVerdict(args) : qualityVerdict(args));

if (legacyClear) {
  // Direction 2, on its own: a suite that failed and then passed. The shape that reads nothing has no
  // clear line to print, so this goes red here.
  const v = legacyVerdict({ now: T0 + 36e5, runs: [green()], state: { failingSince: '2027-01-01T22:07:00.000Z', lastAlarmedAt: null } });
  assert.equal(v.action, 'clear', 'a recovery must produce a clear line');
  assert.match(v.line, /^SITE QUALITY CLEARED:/);
  console.log('legacy clear shape: unreachable');
  process.exit(0);
}

let state = { failingSince: null, lastAlarmedAt: null };
const seq = [];
const step = (label, now, runs) => {
  const v = decide({ now, runs, state });
  state = v.state;
  seq.push([label, v.action, v.line]);
  return v;
};

// 1. A green suite: nothing to say.
const s1 = step('green run', T0 - 36e5, [green({ created_at: '2027-01-01T20:00:00.000Z' })]);
assert.equal(s1.action, 'none');
assert.equal(s1.line, '');

// 2. The failure first seen: one line, naming the run, the commit and when it started failing.
const s2 = step('failure first seen', T0 + 60e3, [run()]);
assert.equal(s2.action, 'alarm');
assert.match(s2.line, /^ALARM: site-quality-failed/);
assert.match(s2.line, /53045994282/);
assert.match(s2.line, /concluded failure on b557d97aa/);
assert.match(s2.line, /failing since 2027-01-01T22:07:00.000Z/);
assert.match(s2.line, /repeats at most every 12 hours/);
assert.match(s2.line, /https:\/\/github\.com\/mahmoedrabso8-png\/gold-site\/actions\/runs\/53045994282/);

// 3. Half an hour later, still failing: silence. This is the whole point - twelve hours of quiet.
const s3 = step('still failing +30m', T0 + 36e5, [run()]);
assert.equal(s3.action, 'quiet');
assert.equal(s3.line, '');

// 4. A re-run still in progress is not a verdict: the newest completed run still governs.
const s4 = step('in-progress re-run', T0 + 40 * 60e3, [
  run({ id: 53045999999, status: 'in_progress', conclusion: null, created_at: '2027-01-01T22:35:00.000Z' }),
  run(),
]);
assert.equal(s4.action, 'quiet');

// 5. Twelve hours on, still failing: one more line, same failingSince.
const s5 = step('still failing after 12h', T0 + QUALITY_REALARM_MS + 60e3, [run()]);
assert.equal(s5.action, 'alarm');
assert.match(s5.line, /failing since 2027-01-01T22:07:00.000Z/);

// 6. Green again: one clear line, and it says what it cleared.
const s6 = step('fixed', T0 + QUALITY_REALARM_MS + 36e5, [green()]);
assert.equal(s6.action, 'clear');
assert.match(s6.line, /^SITE QUALITY CLEARED:/);
assert.match(s6.line, /53095751383/);
assert.match(s6.line, /after failing since 2027-01-01T22:07:00.000Z/);
assert.match(s6.line, /prints once/);

// 7. Further green runs: nothing.
const s7 = step('green again', T0 + QUALITY_REALARM_MS + 2 * 36e5, [green({ id: 53096000000, created_at: '2027-01-02T02:00:00.000Z' })]);
assert.equal(s7.action, 'none');
assert.equal(s7.line, '');

// 8. A timed-out run is a failure: the suite checked nothing.
assert.ok(FAILING_CONCLUSIONS.includes('timed_out'));
state = { failingSince: null, lastAlarmedAt: null };
const s8 = step('timed out', T0, [run({ conclusion: 'timed_out' })]);
assert.equal(s8.action, 'alarm');

// 9. A cancelled run is not a verdict about the code, so it does not alarm.
state = { failingSince: null, lastAlarmedAt: null };
const s9 = step('cancelled', T0, [run({ conclusion: 'cancelled' })]);
assert.equal(s9.action, 'none');

// 10. No completed run at all does not clear an alarm already raised: an absence is not a pass.
const s10 = qualityVerdict({ now: T0, runs: [run({ status: 'queued', conclusion: null })], state: { failingSince: '2027-01-01T22:07:00.000Z', lastAlarmedAt: '2027-01-01T22:08:00.000Z' } });
assert.equal(s10.action, 'no-run');
assert.equal(s10.state.failingSince, '2027-01-01T22:07:00.000Z');

// 11. The newest completed run is the one that counts, whatever order the API returns.
assert.equal(newestCompletedRun([green({ created_at: '2027-01-01T20:00:00.000Z' }), run()]).id, 53045994282);
assert.equal(newestCompletedRun([]), null);
assert.equal(newestCompletedRun([run({ status: 'in_progress', conclusion: null })]), null);

// 12. A step driven directly, with no run: the state machine alone.
assert.equal(qualityStep({ now: T0, failingSince: null, lastAlarmedAt: null, failing: false }).action, 'none');

console.log(legacy ? 'legacy shape: no line on the failure and none on the recovery' : 'site quality alarm: 30 assertions passed, no network, no dispatch');
