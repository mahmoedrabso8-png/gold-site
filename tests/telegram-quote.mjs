import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'telegram-quote-'));
const script = fileURLToPath(new URL('../telegram.mjs', import.meta.url));
function render(now, quoteAt, hasDate = true) {
  const code = `const RealDate = Date, now = ${JSON.stringify(now)};
    globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])); } static now(){return Date.parse(now);} };
    globalThis.fetch = async url => {
      const u = String(url);
      if (u.startsWith('https://forex-data-feed.swissquote.com/')) return new Response(JSON.stringify([{ts:${JSON.stringify(quoteAt)},spreadProfilePrices:[{bid:3729,ask:3729.56}]}]), {headers:${hasDate} ? {date:new Date().toUTCString()} : {}});
      if (u.startsWith('https://t.me/s/emaratijob?')) return new Response('<div class="tgme_channel_history"><div data-post="emaratijob/1"><div class="tgme_widget_message_text">digest</div><a class="tgme_widget_message_date"><time datetime="2026-12-10T09:00:00Z"></time></a></div></div>', {headers:{date:new Date().toUTCString()}});
      if (u.startsWith('https://open.er-api.com/')) return new Response('{"rates":{}}');
      if (u.includes('/rest/v1/gold_daily?')) return new Response('[]');
      throw Error('Unexpected request: ' + u);
    };
    await import(${JSON.stringify(script)});`;
  const result = spawnSync(process.execPath, ['--input-type=module','-e',code], {cwd:dir, encoding:'utf8',
    env:{TELEGRAM_CHAT_ID:'@emaratijob', TELEGRAM_BOT_TOKEN:'no-real-token', DRY_RUN:'1'}});
  assert.equal(result.status,0,result.stderr);
  return result.stdout;
}
try {
  const monday = '2026-12-14T18:07:40Z';
  const freshTime = Date.parse('2026-12-14T18:06:00Z');
  const fresh = render(monday, freshTime);
  assert.match(fresh,/وقت النشر: 10:07 م/);
  assert.match(fresh,/سعر مرجعي حديث/);
  assert.match(fresh,/وقت السعر لدى المصدر:.*10:06 م/);
  const closed = render('2026-12-12T18:07:40Z', Date.parse('2026-12-11T22:00:00Z'));
  assert.match(closed,/وقت النشر: 10:07 م/);
  assert.match(closed,/آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع/);
  assert.match(closed,/وقت السعر لدى المصدر:.*2:00 ص/);
  assert.doesNotMatch(closed,/سعر مرجعي حديث/);
  const noQuote = render(monday, null);
  assert.match(noQuote,/وقت السعر غير متاح، ولا يمكن تأكيد حداثته/);
  assert.doesNotMatch(noQuote,/وقت السعر لدى المصدر:|سعر مرجعي حديث/);
  const noResponseDate = render(monday, freshTime, false);
  assert.match(noResponseDate,/response=n\/a/);
  assert.match(noResponseDate,/لا يمكن تأكيد حداثة السعر: وقت استجابة المصدر غير متاح/);
  assert.match(noResponseDate,/وقت السعر لدى المصدر:.*10:06 م/);
  assert.doesNotMatch(noResponseDate,/سعر مرجعي حديث/);
  console.log('Telegram quote labels: fresh quote, weekend close, missing quote time and missing HTTP Date passed. No sends.');
} finally { rmSync(dir,{recursive:true,force:true}); }
