// Main, 1 Jan 2027: "force a mismatch on a test row and show the poster refusing and reporting instead
// of posting, then show the clean row sending."
//
// Nothing here can reach Telegram. The dispatch call is a stub that records what it was asked to send
// and returns a made-up message id, so every assertion is about what the poster WOULD have called.
import assert from 'node:assert/strict';
import { sendDue } from '../ksa-deal-send.mjs';
import { textSha, verdict, pin } from '../ksa-deal-refusal.mjs';

const affiliate = (t) => t;
const withPostTime = (t) => `${t}\n🕒 6:15 م بتوقيت دبي`;

function harness() {
  const calls = [];
  const api = async (method, body) => {
    calls.push({ method, body });
    return { ok: true, result: { message_id: 9001 } };
  };
  return { calls, api };
}

const TIP = '💡 المصنعية\nاسأل عن المصنعية بند لوحده: لكل غرام ولا مبلغ مقطوع للقطعة؟';

// 1. A clean row sends, and it sends the row's own text, once.
{
  const { calls, api } = harness();
  const row = pin({ id: 'tip-clean', template: 'T4', text: TIP, status: 'queued' });
  const r = await sendDue({ due: row, api, chat: -100, affiliate, withPostTime, now: Date.parse('2027-01-01T16:00:00Z') });
  assert.equal(r.sent, true, 'a pinned row with unchanged text must send');
  assert.equal(calls.length, 1, 'exactly one dispatch');
  assert.equal(calls[0].method, 'sendMessage');
  assert.equal(calls[0].body.text, TIP, 'the exact row text goes out');
  assert.equal(r.message_id, 9001);
}

// 2. A forced mismatch is refused, and nothing is called. This is the case Main asked to see.
{
  const { calls, api } = harness();
  const row = { id: 'tip-forced', template: 'T4', status: 'queued', text: TIP, text_sha256: textSha(TIP + ' ') };
  const r = await sendDue({ due: row, api, chat: -100, affiliate, withPostTime });
  assert.equal(r.sent, false, 'a row whose words changed must not send');
  assert.equal(r.refused, true);
  assert.equal(calls.length, 0, 'the dispatch must not be called at all');
  assert.equal(r.id, 'tip-forced', 'the report names the row');
  assert.equal(r.stored, textSha(TIP + ' '), 'the report carries the stored hash');
  assert.equal(r.recomputed, textSha(TIP), 'and the recomputed one');
  assert.match(r.reason, /does not match/);
}

// 3. A row with no hash at all is a refusal, not a pass.
{
  const { calls, api } = harness();
  const row = { id: 'tip-legacy', template: 'T4', status: 'queued', text: TIP };
  const r = await sendDue({ due: row, api, chat: -100, affiliate, withPostTime });
  assert.equal(r.sent, false, 'no pin means no send');
  assert.equal(calls.length, 0);
  assert.equal(r.stored, null);
  assert.equal(r.recomputed, textSha(TIP), 'the recomputed hash is still reported so the row can be fixed');
  assert.match(r.reason, /no text_sha256/);
}

// 4. The hash is byte-exact: one trailing space is a different text.
{
  assert.notEqual(textSha(TIP), textSha(TIP + ' '));
  assert.equal(verdict({ text: TIP, text_sha256: textSha(TIP + ' ') }).ok, false);
  assert.equal(verdict({ text: TIP, text_sha256: textSha(TIP) }).ok, true);
}

// 5. A T6 card gets its stamp after the pin, so the stamp cannot break the hash, and the stamp is present
//    in what is sent.
{
  const { calls, api } = harness();
  const row = pin({ id: 'tip-t6', template: 'T6', text: 'بطاقة عرض', status: 'queued' });
  const r = await sendDue({ due: row, api, chat: -100, affiliate, withPostTime, now: Date.parse('2027-01-01T13:15:00Z') });
  assert.equal(r.sent, true, 'the stamp is not part of what was pinned');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].body.text.startsWith('بطاقة عرض'), 'the row text comes first');
  assert.match(calls[0].body.text, /بتوقيت دبي/, 'and the post-time stamp is on it');
}

// 6. A row that would send, but for one changed character, does not send. The check is not on shape.
{
  const { calls, api } = harness();
  const row = { id: 'tip-char', template: 'T4', status: 'queued', text: TIP.replace('؟', '!'), text_sha256: textSha(TIP) };
  const r = await sendDue({ due: row, api, chat: -100, affiliate, withPostTime });
  assert.equal(r.refused, true);
  assert.equal(calls.length, 0);
}

console.log('ksa-deal-refusal: 6 cases, clean send and every refusal path, dispatch stubbed');
