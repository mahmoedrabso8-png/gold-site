import assert from 'node:assert/strict';
import { readPreview, recentGoldCard, confirmGoldVisibility } from '../telegram-channel.mjs';
process.env.TG_LIB = '1';
const { dueSlot } = await import('../telegram.mjs');
const now = Date.parse('2026-12-12T18:07:40Z');
const post = (id, date, content) => `<div data-post="emaratijob/${id}"><div class="tgme_widget_message_text js-message_text">${content}</div><a class="tgme_widget_message_date"><time datetime="${date}"></time></a></div>`;
const preview = (...rows) => `<div class="tgme_channel_history">${rows.join('')}</div>`;
const gold = '<i class="emoji"><b>🟡</b></i> <b>أسعار الذهب اليوم</b> <br/><i>تحديث 9:07 م بتوقيت الخليج</i>';
const duplicate = post(7925, '2026-12-11T20:33:22Z', gold);
const card = post(7932, '2026-12-12T18:07:39Z', gold);
const digest = post(7933, '2026-12-12T18:07:40Z', '<b>نشرة وظائف اليوم</b>');
const response = html => new Response(html, {headers: {date: new Date().toUTCString()}});
const cutoff = Date.parse('2026-12-12T16:03:00Z');
assert.equal(readPreview(preview(duplicate, card, digest), now).findLast(p => p.gold).id, 7932);
// Format test: a card that leads with the tagged site link is still the gold card.
const linkFirst = post(7934, '2026-12-12T18:07:41Z', 'https://www.maelumatii.com/?utm_source=telegram&utm_medium=channel&utm_campaign=gold-card<br/><br/>' + gold + '<br/>🌍 الأونصة العالمية: <b>$3,700</b>');
assert.equal(readPreview(preview(duplicate, card, linkFirst), now).findLast(p => p.gold).id, 7934);
const visible = await recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async () => response(preview(card,digest))});
assert.equal(dueSlot(new Date(visible.at)).key, dueSlot(new Date(now)).key);
assert.equal(visible.id, 7932);
let calls = 0;
const prev = await recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async url => {
  calls++;
  if (calls === 1) return response(preview(digest));
  assert.equal(url.searchParams.get('before'), '7933');
  return response(preview(card));
}});
assert.equal(prev.id, 7932);
assert.equal(await recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async () => response(preview(post(7900,'2026-12-12T15:00:00Z','digest')))}), null);
await assert.rejects(recentGoldCard({chat:'@wrong',now,cutoff}), /destination/);
await assert.rejects(recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async () => response('Telegram landing page')}), /history/);
await assert.rejects(recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async () => new Response(preview(card))}), /response time/);
await assert.rejects(recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async () => new Response('', {status: 429})}), /429/);
await assert.rejects(recentGoldCard({chat:'@emaratijob', now, cutoff, fetchPage: async () => response(preview(digest))}), /pagination/);
assert.throws(() => readPreview(preview(card.replace('datetime=','unavailable=')),now), /timestamp/);
assert.throws(() => readPreview(preview(card.replace('tgme_widget_message_text','new_layout')),now), /unsupported/);
assert.throws(() => readPreview(preview(card.replace('emaratijob','someone_else')),now), /identity/);
console.log('Telegram channel guard: 13 assertions passed, no sends.');
let ms = now;
const timer = {clock: () => ms, wait: async delay => { ms += delay; }};
let reads = 0;
const exact = await confirmGoldVisibility({ id:7932, at:now-1000, ...timer, fetchPage: async url => {
  assert.equal(url.pathname, '/s/emaratijob/7932');
  reads++;
  return new Response(preview(...(reads === 1 ? [digest] : [card,digest])), {headers:{date:new Date(ms).toUTCString()}});
}});
assert.equal(exact.status,'confirmed');
assert.equal(reads,2);
ms = now;
const hidden = await confirmGoldVisibility({ id:7932, at:now-1000, ...timer, fetchPage: async () =>
  new Response(preview(digest), {headers:{date:new Date(ms).toUTCString()}})
});
assert.equal(hidden.status,'unconfirmed');
assert.equal(ms-now,45000);
ms = now;
assert.deepEqual(await confirmGoldVisibility({ id:7932, at:now-1000, ...timer, fetchPage: async () =>
  new Response('', {status:429})
}), {status:'unconfirmed',reason:'public preview HTTP 429'});
assert.equal(ms,now);
console.log('Telegram public visibility: exact ID confirmation, 45s timeout, stop on throttling, zero sends.');
