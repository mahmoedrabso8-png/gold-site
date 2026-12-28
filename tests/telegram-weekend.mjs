// حارس اليوم المغلق: بطاقة واحدة في اليوم عندما يكون السوق العالمي في عطلة الأسبوع.
// الفحص هنا على دالة القرار نفسها، ثم على تشغيل كامل لا يرسل ولا يركّب بطاقة.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.TG_LIB = '1';
const { plan, dueSlot, closedDayCard } = await import('../telegram.mjs');

const posted = (day, key, message_id) => ({ key, day, slot: day + 'T02:00:00.000Z', at: day + 'T02:08:39.000Z', message_id });

// السبت 19 ديسمبر 2026: السوق مغلق. بطاقة 02:00 نُشرت، ففتحة 10:00 تتجاوَز.
const saturday = new Date('2026-12-19T10:37:46Z');
const state = { posts: [posted('2026-12-19', '2026-12-19:02:00', 7997)] };
assert.equal(dueSlot(saturday).key, '2026-12-19:10:00');
assert.equal(closedDayCard(state.posts, dueSlot(saturday).dayKey, saturday).key, '2026-12-19:02:00');
const closedStep = plan(state, saturday);
assert.equal(closedStep.action, 'closed-day');
assert.equal(closedStep.closedCard.key, '2026-12-19:02:00');

// نفس البطاقة في يوم تداول (الثلاثاء 15 ديسمبر): الفتحة تنشر عادي، والقاعدة لا تمتد ليوم مفتوح.
const tuesday = new Date('2026-12-15T10:37:00Z');
assert.equal(closedDayCard([posted('2026-12-15', '2026-12-15:02:00', 7001)], dueSlot(tuesday).dayKey, tuesday), null);
assert.equal(plan({ posts: [posted('2026-12-15', '2026-12-15:02:00', 7001)] }, tuesday).action, 'post');

// نافذة السماح 12 دقيقة: تشغيل يصل قبل الفتحة بـ10.4 دقيقة يخدم الفتحة القادمة، لا السابقة.
// هذا هو عطل 28 ديسمبر: تشغيل 01:49:36Z أُغلق على فتحة 02:00 فلم تُنشر بطاقتها.
assert.equal(dueSlot(new Date('2026-12-28T01:49:36Z')).key, '2026-12-28:02:00');
assert.equal(dueSlot(new Date('2026-12-19T09:49:36Z')).key, '2026-12-19:10:00');
// وقبل الفتحة بـ13 دقيقة يبقى على الفتحة السابقة.
assert.equal(dueSlot(new Date('2026-12-19T09:47:00Z')).key, '2026-12-19:06:00');

// بطاقة اليوم المرفوضة أو المؤجَّلة ليست بطاقة: اليوم المغلق ما زال بلا منشور، فالفتحة التالية تنشر.
const refused = { posts: [{ key: '2026-12-19:02:00', day: '2026-12-19', slot: '2026-12-19T02:00:00.000Z', at: '2026-12-19T02:07:00.000Z', status: 'refused', reason: 'price response 300m old' }] };
assert.equal(closedDayCard(refused.posts, dueSlot(saturday).dayKey, saturday), null);
assert.equal(plan(refused, saturday).action, 'post');

// بطاقة يوم آخر لا تحجب هذا اليوم.
assert.equal(closedDayCard([posted('2026-12-18', '2026-12-18:02:00', 7993)], dueSlot(saturday).dayKey, saturday), null);
// وفتحة اليوم المغلق نفسها المنشورة تُقرأ «نُشرت» قبل قاعدة اليوم المغلق.
assert.equal(plan(state, new Date('2026-12-19T04:20:00Z')).action, 'posted-already');

// تشغيل كامل في يوم مغلق ببطاقة منشورة: لا يرسل شيئًا ولا يركّب بطاقة، ويسجّل الفتحة متجاوَزة.
const dir = mkdtempSync(join(tmpdir(), 'telegram-weekend-'));
try {
  mkdirSync(join(dir, 'data'));
  const statePath = join(dir, 'data/telegram-price-state.json');
  writeFileSync(statePath, JSON.stringify(state));
  const script = fileURLToPath(new URL('../telegram.mjs', import.meta.url));
  const now = '2026-12-19T10:37:46Z';
  const code = `const RealDate = Date, now = ${JSON.stringify(now)};
    globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])); } static now(){return Date.parse(now);} };
    globalThis.fetch = async url => {
      const u = String(url);
      if (u.includes('/sendMessage')) throw new Error('UNEXPECTED SEND');
      if (u.startsWith('https://forex-data-feed.swissquote.com/')) return new Response(JSON.stringify([{ts:${JSON.stringify('2026-12-18T22:00:00Z')},spreadProfilePrices:[{bid:3729,ask:3729.56}]}]), {headers:{date:new Date().toUTCString()}});
      if (u.startsWith('https://t.me/s/emaratijob?')) return new Response('<div class="tgme_channel_history"></div>', {headers:{date:new Date().toUTCString()}});
      throw Error('Unexpected request: ' + u);
    };
    await import(${JSON.stringify(script)});`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: dir, encoding: 'utf8',
    env: { TELEGRAM_CHAT_ID: '@emaratijob', TELEGRAM_BOT_TOKEN: 'no-real-token' } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /skipped 2026-12-19:10:00: closed day, 2026-12-19:02:00 already posted as message 7997/);
  assert.doesNotMatch(run.stdout, /أسعار الذهب اليوم/);
  assert.doesNotMatch(run.stdout, /posted 2026-12-19:10:00/);
  const after = JSON.parse(readFileSync(statePath, 'utf8'));
  const row = after.posts.find(x => x.key === '2026-12-19:10:00');
  assert.equal(row.status, 'skipped');
  assert.match(row.reason, /closed day/);
  assert.equal(after.posts.filter(x => !x.status).length, 1);
} finally { rmSync(dir, { recursive: true, force: true }); }

console.log('Telegram closed-day guard: one card per closed day, 9 assertions passed, no sends.');
