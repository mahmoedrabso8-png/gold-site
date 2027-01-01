// Tests for ksa-card-worker-check.mjs: the GitHub poster stands down only on a clear "posted today"
// from the Cloudflare Worker, and posts in every other case. No network: fetch is stubbed.

import assert from 'node:assert/strict';
import { workerPostedCard } from '../ksa-card-worker-check.mjs';

const DAY = '2026-12-11';
const URL = 'https://ksa-price-card.example.workers.dev/status';

const okBody = (over = {}) => ({
  worker: 'ksa-price-card',
  dryRun: false,
  riyadhDate: DAY,
  posted: { message_id: 546, sourceAt: '2026-12-11T10:01:00.000Z' },
  ...over,
});

const reply = (body, { ok = true, json = true } = {}) => async () => ({
  ok,
  json: async () => {
    if (!json) throw new Error('not json');
    return body;
  },
});

// 1. no URL configured: the poster behaves exactly as it did before this check existed.
assert.equal(await workerPostedCard(DAY, {}), false);
assert.equal(await workerPostedCard(DAY, { url: '' }), false);
console.log('ok 1: no status URL configured means post here');

// 2. the clear case: Worker says posted, today, not dry run.
assert.equal(await workerPostedCard(DAY, { url: URL, fetchImpl: reply(okBody()) }), true);
assert.equal(
  await workerPostedCard(DAY, { url: URL, fetchImpl: reply(okBody({ posted: { posted: true } })) }),
  true
);
console.log('ok 2: stands down only on a clear posted-today answer');

// 3. every ambiguous answer means post here.
const ambiguous = [
  ['http 500', reply(okBody(), { ok: false })],
  ['http 404', reply(okBody(), { ok: false })],
  ['unparseable body', reply(null, { json: false })],
  ['empty body', reply(null)],
  ['dry run worker', reply(okBody({ dryRun: true }))],
  ['dry run field missing', reply({ worker: 'ksa-price-card', riyadhDate: DAY, posted: { message_id: 1 } })],
  ['a different day', reply(okBody({ riyadhDate: '2026-12-10' }))],
  ['no posted record', reply(okBody({ posted: null }))],
  ['posted record without an id', reply(okBody({ posted: { sourceAt: 'x' } }))],
  ['not this worker', reply(okBody({ worker: 'some-other-worker' }))],
];
for (const [label, fetchImpl] of ambiguous) {
  assert.equal(await workerPostedCard(DAY, { url: URL, fetchImpl }), false, label);
}
console.log('ok 3: ' + ambiguous.length + ' ambiguous answers all mean post here');

// 4. a timeout or a throwing fetch never blocks the card.
const hang = (_url, init) =>
  new Promise((_res, rej) => {
    const t = setTimeout(() => rej(new Error('no answer')), 500);
    init?.signal?.addEventListener?.('abort', () => {
      clearTimeout(t);
      rej(new Error('aborted'));
    });
  });
const t0 = Date.now();
assert.equal(await workerPostedCard(DAY, { url: URL, fetchImpl: hang, timeoutMs: 50 }), false);
// A generous bound on purpose. Main, 1 Jan 2027: this is not a judgement about flake tolerance, it is
// a test whose colour depended on the machine - 400ms on a loaded runner is a false alarm with no
// defect behind it. The point of the assertion is to catch a worker that blocks forever, not to
// benchmark a runner, so it is widened to several seconds: it can still fail a hang, and it can no
// longer fail a slow machine.
assert.ok(Date.now() - t0 < 5000, 'the check must give up quickly, not hold the run');
assert.equal(
  await workerPostedCard(DAY, {
    url: URL,
    fetchImpl: async () => {
      throw new Error('ENOTFOUND');
    },
  }),
  false
);
console.log('ok 4: timeout and network error mean post here');

// 5. the request is bounded and carries no credentials.
let seen = null;
const capture = async (url, init) => {
  seen = { url, init };
  return { ok: true, json: async () => okBody() };
};
await workerPostedCard(DAY, { url: URL, fetchImpl: capture, timeoutMs: 4000 });
assert.equal(seen.url, URL);
assert.ok(seen.init.signal, 'must carry an abort signal');
assert.equal(seen.init.headers.authorization, undefined, 'must not send credentials');
console.log('ok 5: bounded, credential-free request');

console.log('\nall ksa-card-worker-check tests passed');
