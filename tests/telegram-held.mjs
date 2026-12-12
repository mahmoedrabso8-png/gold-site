import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'telegram-held-'));
try {
  mkdirSync(join(dir, 'data'));
  const state = join(dir, 'data/telegram-price-state.json');
  const script = fileURLToPath(new URL('../telegram.mjs', import.meta.url));
  const now = '2026-12-12T18:07:40Z';
  const fixed = `const RealDate = Date; globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : ['${now}'])); } static now(){return Date.parse('${now}');} };`;
  const card = '<div class="tgme_channel_history"><div data-post="emaratijob/7932"><div class="tgme_widget_message_text">🟡 <b>أسعار الذهب اليوم</b> </div><a class="tgme_widget_message_date"><time datetime="2026-12-12T18:07:39+00:00"></time></a></div></div>';
  const run = (kind) => {
    const code = `${fixed}
      globalThis.fetch = async url => {
        if (String(url).startsWith('https://t.me/s/emaratijob?')) return new Response(${JSON.stringify(kind === 'hold' ? 'unrecognized template' : card)}, { headers: { date: new Date().toUTCString() } });
        if (String(url).includes('/sendMessage')) throw new Error('UNEXPECTED SEND');
        return new Response('{}');
      };
      await import(${JSON.stringify(script)});`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {cwd: dir, env: { TELEGRAM_BOT_TOKEN:'test-token', TELEGRAM_CHAT_ID:'@emaratijob', FAKE_USD:'3729.28' }, encoding:'utf-8'});
    assert.equal(r.status,0,r.stderr); return r.stdout;
  };
  writeFileSync(state, '{"posts":[]}');
  assert.match(run('hold'), /^held 2026-12-12:16:03: channel check:/m);
  assert.match(run('hold'), /^still held 2026-12-12:16:03:/m);
  let data = JSON.parse(readFileSync(state));
  assert.equal(data.channelHolds.length,1);
  assert.equal(data.posts.at(-1).status,'held');
  assert.match(run('post'), /already posted .*public channel message 7932/);
  data = JSON.parse(readFileSync(state));
  assert.equal(data.posts.at(-1).message_id,7932);
  assert.equal(data.channelHolds.length,1);
  console.log('Telegram poster: two failed reads create one hold notification record; visible post reconciles lost state, zero sends.');
} finally { rmSync(dir,{recursive:true,force:true}); }
