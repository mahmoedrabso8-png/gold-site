// The freshness guard's decision has to be arithmetic, not a judgement, and it has to mean
// different things inside and outside the market close. These tests pin both branches.
import assert from 'node:assert/strict';
import {decide, parseStamp, stampFromHtml, guardSkip, marketClosed, OPEN_THRESHOLD_MIN, CLOSED_THRESHOLD_MIN} from '../freshness-guard.mjs';

const H = 3600000, M = 60000;
const now = Date.UTC(2026, 11, 20, 12, 0, 0); // Sunday noon UTC, inside the weekend close

// The boundary itself is price-state.mjs's, not a second copy.
assert.equal(marketClosed(Date.UTC(2026, 11, 18, 21, 59)), false, 'Friday before 22:00Z is open');
assert.equal(marketClosed(Date.UTC(2026, 11, 18, 22, 0)), true, 'Friday 22:00Z is closed');
assert.equal(marketClosed(Date.UTC(2026, 11, 20, 22, 59)), true, 'Sunday before 23:00Z is closed');
assert.equal(marketClosed(Date.UTC(2026, 11, 20, 23, 0)), false, 'Sunday 23:00Z reopens');

// Closed window: the six-hour stamp the parent named is healthy and must not dispatch.
{
  const d = decide(now, now - 6 * H, true);
  assert.equal(d.window, 'closed');
  assert.equal(d.thresholdMin, CLOSED_THRESHOLD_MIN);
  assert.equal(d.ageMin, 360);
  assert.equal(d.action, 'skip', 'a six-hour stamp inside the close is correct, not stale');
}
// Closed window: only a builder that stopped entirely trips it.
{
  const d = decide(now, now - 13 * H, true);
  assert.equal(d.action, 'dispatch');
}
// Open window: 29 minutes is fine, 31 is stale.
{
  assert.equal(decide(now, now - 29 * M, false).action, 'skip');
  assert.equal(decide(now, now - 30 * M, false).action, 'skip', 'exactly at the threshold is not over it');
  assert.equal(decide(now, now - 31 * M, false).action, 'dispatch');
  assert.equal(decide(now, now - 31 * M, false).thresholdMin, OPEN_THRESHOLD_MIN);
}
// The two windows must not share a number, or one of them is wrong.
assert.notEqual(OPEN_THRESHOLD_MIN, CLOSED_THRESHOLD_MIN);
assert.ok(CLOSED_THRESHOLD_MIN > 6 * 60, 'the closed threshold must sit above the six-hour stamp it must tolerate');

// A missing or unreadable stamp is never fresh.
{
  const d = decide(now, null, false);
  assert.equal(d.action, 'unverified');
  assert.equal(d.ageMin, null);
}

// Both stamp formats.
assert.equal(parseStamp('2026-12-20T12:48Z', 'iso'), Date.UTC(2026, 11, 20, 12, 48));
assert.equal(parseStamp('20261220T124742Z', 'compact'), Date.UTC(2026, 11, 20, 12, 47, 42));
assert.equal(parseStamp('20261220T124742Z', 'iso'), null, 'the compact stamp must not be read as ISO');
assert.equal(parseStamp('', 'iso'), null);
assert.equal(parseStamp('not a stamp', 'compact'), null);

// Reading the stamp out of the served markup, attribute order irrelevant.
assert.equal(stampFromHtml('<meta name="uaegold-build" content="2026-12-20T12:48Z">', 'uaegold-build'), '2026-12-20T12:48Z');
assert.equal(stampFromHtml('<meta content="20261220T124742Z" name="saudigold-build">', 'saudigold-build'), '20261220T124742Z', 'attribute order must not matter');
assert.equal(stampFromHtml('<meta name="uaegold-build" content="2026-12-20T12:48Z"><meta name="saudigold-build" content="20261220T124742Z">', 'saudigold-build'), '20261220T124742Z', 'the right tag must be picked out of several');
assert.equal(stampFromHtml('<html></html>', 'uaegold-build'), null);

// The guard watching its own absence: a missed pass is an event, a normal pass is not.
assert.equal(guardSkip(now - 10 * M, now), null);
assert.equal(guardSkip(now - 25 * M, now), null);
assert.equal(guardSkip(now - 26 * M, now), 26);
assert.equal(guardSkip(null, now), null);

console.log('freshness guard tests passed');
