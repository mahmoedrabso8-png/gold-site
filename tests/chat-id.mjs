// 30 Dec 2026: the posters address their channel by numeric id. Two things have to stay true or the
// rename patch is worse than the handle it replaces: a numeric id must reach the Bot API as a NUMBER,
// and a poster whose id is not filled in yet must refuse to run instead of posting to a name.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chatId } from '../telegram-send.mjs';

assert.equal(chatId('-1001234567890'), -1001234567890);
assert.equal(typeof chatId('-1001234567890'), 'number');
assert.equal(chatId('@emaratijob'), '@emaratijob');
assert.equal(typeof chatId('CHANNEL_ID_PLACEHOLDER'), 'string');
assert.equal(chatId(undefined), '');

// The KSA poster refuses before it touches the network when its id is unfilled.
const r = spawnSync(process.execPath, ['ksa-deals.mjs'], {
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, KSA_DEALS_BOT_TOKEN: 'not-a-real-token', KSA_DEALS_CHAT: '' },
  encoding: 'utf8',
});
assert.notEqual(r.status, 0, 'ksa-deals must fail when the channel id is a placeholder');
assert.match((r.stderr || '') + (r.stdout || ''), /not the channel numeric id/, 'the failure must name the channel id');

// With a numeric id the same run gets past the guard (it then fails on the network, which is fine).
const r2 = spawnSync(process.execPath, ['ksa-deals.mjs'], {
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, KSA_DEALS_BOT_TOKEN: 'not-a-real-token', KSA_DEALS_CHAT: '-1001234567890' },
  encoding: 'utf8',
  timeout: 20000,
});
assert.doesNotMatch((r2.stderr || '') + (r2.stdout || ''), /not the channel numeric id/, 'a numeric id must pass the guard');

console.log('chat id: numeric id stays a number, handle passes through, unfilled id refuses to post');
