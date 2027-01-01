// Red/green proof for the cache-busted state read (Main, 1 Jan 2027).
// Drives a stub CDN that behaves like raw.githubusercontent.com: keyed by full URL, five-minute
// freshness. Nothing here touches the network.
//   node tests/state-read.mjs            -> the fixed read
//   node tests/state-read.mjs --legacy   -> the read as it shipped, and it must go red
import assert from 'node:assert/strict';
import { stateUrl, readStateJson } from '../scripts/state-read.mjs';
import { slotDuty } from '../price-state.mjs';

const legacy = process.argv.includes('--legacy');
const BASE = 'https://raw.githubusercontent.com/mahmoedrabso8-png/gold-site/main/data/telegram-price-state.json';
const TTL = 300000;

// A CDN with a five-minute window. `current` is the document as it stands on the origin.
function makeCdn() {
  const cache = new Map();
  let current = { posts: [] };
  let clock = 0;
  return {
    at: (t) => { clock = t; },
    publish: (doc) => { current = doc; },
    fetchImpl: async (url) => {
      const key = String(url);
      const hit = cache.get(key);
      if (hit && clock - hit.at < TTL) return { ok: true, json: async () => hit.body };
      const body = JSON.parse(JSON.stringify(current));
      cache.set(key, { body, at: clock });
      return { ok: true, json: async () => body };
    },
  };
}

const CARD = { key: '2027-01-06:10:00', day: '2027-01-06', slot: '2027-01-06T10:00:00.000Z', at: '2027-01-06T10:12:00.000Z', message_id: 9001 };
const DAY = '2027-01-06';
const SLOT_KEY = '2027-01-06:10:00';
const SLOT_AT = '2027-01-06T10:00:00.000Z';

// The URL carries the instant, so two passes never share a cache entry.
assert.notEqual(stateUrl(BASE, 1e12), stateUrl(BASE, 1e12 + 1000));
assert.match(stateUrl(BASE, 1e12), /[?&]t=1000000000/);
assert.match(stateUrl(BASE + '?x=1', 1e12), /x=1/);

// The scenario that produced three confusing log rows: a pass reads the state before the poster has
// posted, the poster posts, and a later pass reads the same URL inside the CDN's window.
const cdn = makeCdn();
const read = (t) => (legacy
  ? cdn.fetchImpl(BASE)                       // the shipped read: same URL every time
  : readStateJson(cdn.fetchImpl, BASE, t));

cdn.at(0);
const before = await read(0);
assert.equal(slotDuty(before.posts, DAY, SLOT_KEY, SLOT_AT).duty, 'due', 'nothing posted yet: the slot is due');

cdn.publish({ posts: [CARD] });   // the poster posts at t=60s
cdn.at(120000);

const after = await read(120000);
const duty = slotDuty(after.posts, DAY, SLOT_KEY, SLOT_AT);
console.log(`read at +120s -> duty=${duty.duty}`);
assert.equal(duty.duty, 'recorded', 'the card is on the origin, so the slot is already covered');
console.log(legacy
  ? 'legacy read: still serving the pre-post document'
  : 'ok: the cache-busted read sees the card the poster just wrote, so no duplicate dispatch');

// And the fixed read is stable: two passes a second apart both see the origin's current document.
cdn.at(121000);
const again = await read(121000);
assert.equal(slotDuty(again.posts, DAY, SLOT_KEY, SLOT_AT).duty, 'recorded');
// A read still fails loudly on a bad status rather than pretending the state is empty.
await assert.rejects(() => readStateJson(async () => ({ ok: false, status: 503, json: async () => ({}) }), BASE, 0), /HTTP 503/);
// And an empty document is a real answer, not an error: the guard decides on it.
const empty = await readStateJson(async () => ({ ok: true, json: async () => ({ posts: [] }) }), BASE, 0);
assert.deepEqual(empty.posts, []);

console.log(legacy ? 'legacy shape: the wrong verdict' : 'state-read: all proofs green');
