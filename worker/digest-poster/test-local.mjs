// Local proof of the three behaviours Main asked for, on the same code the Worker runs.
// No network, no Telegram: KV is a Map, send is a capture.
import { runOnce, buildMessages, DigestState } from './index.mjs';

const mkKV = () => { const m = new Map(); return { get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => m.set(k, v) }; };
const digest = (date) => ({ date, site: 'https://gulf-jobs.pages.dev/', total_new: 2, items: [
  { title: 'محاسب', link: 'https://jobs.maelumatii.com/j/1', country: 'ae' },
  { title: 'مهندس شبكات', link: 'https://jobs.maelumatii.com/j/2', country: 'sa' },
]});

const now = new Date('2026-12-08T06:00:00Z'); // 08:00 Cairo
let sent = [];
const send = async (t) => { sent.push(t); return { message_id: 1 }; };

// 1. stale digest (dated yesterday) posts nothing and says why
{
  const kv = mkKV(); sent = [];
  const st = await runOnce({ kv, dryRun: false, now, send, fetchDigest: async () => digest('2026-12-07') });
  console.log('1 stale  ->', st.lastOutcome, '| sent', sent.length, '| why:', st.lastError);
}
// 2. fresh digest posts once; a second fire in the same window is a no-op
{
  const kv = mkKV(); sent = [];
  const a = await runOnce({ kv, dryRun: false, now, send, fetchDigest: async () => digest('2026-12-08') });
  const b = await runOnce({ kv, dryRun: false, now: new Date('2026-12-08T06:30:00Z'), send, fetchDigest: async () => digest('2026-12-08') });
  console.log('2 fresh  ->', a.lastOutcome, '| sent', sent.length, '| second fire:', b.lastOutcome, '| sent', sent.length);
  console.log('   status  ->', JSON.stringify({ lastFireAt: b.lastFireAt, lastDigestDate: b.lastDigestDate, lastPostedCairoDate: b.lastPostedCairoDate, lastOutcome: b.lastOutcome }));
  const { messages } = buildMessages(digest('2026-12-08'));
  console.log('   message ->', messages.length, 'part(s):', JSON.stringify(messages[0].slice(0, 60)));
}
// 3. dry run records what it would post and sends nothing
{
  const kv = mkKV(); sent = [];
  const st = await runOnce({ kv, dryRun: true, now, send, fetchDigest: async () => digest('2026-12-08') });
  console.log('3 dryrun ->', st.lastOutcome, '| sent', sent.length, '| parts', st.lastDryRunMessages, '| chars', st.lastDryRunChars);
}

// 4. Durable Object state store: same get/put contract the run expects from KV
{
  const m = new Map();
  const doStub = new DigestState({ storage: { get: async (k) => (m.has(k) ? m.get(k) : undefined), put: async (k, v) => m.set(k, v) } });
  await doStub.put('state', JSON.stringify({ postedFor: '2026-12-08', partsSent: 1 }));
  const back = await doStub.get('state', 'json');
  console.log('4 do-state ->', JSON.stringify(back), '| raw:', (await doStub.get('state')).slice(0, 30));
}
// 5. late fire never posts (22:00 Cairo)
{
  const kv = mkKV(); sent = [];
  const st = await runOnce({ kv, dryRun: false, now: new Date('2026-12-08T20:00:00Z'), send, fetchDigest: async () => digest('2026-12-08') });
  console.log('5 late   ->', st.lastOutcome, '| sent', sent.length, '| why:', st.lastError);
}
// 6. a failed second part is not repeated on the next fire
{
  const kv = mkKV(); sent = [];
  const twoParts = { date: '2026-12-08', site: 'https://x/', total_new: 60, items: Array.from({ length: 60 }, (_, i) => ({ title: 'وظيفة رقم ' + i + ' ' + 'ط'.repeat(60), link: 'https://jobs.maelumatii.com/j/' + i, country: 'ae' })) };
  let n = 0;
  const flaky = async (t) => { n++; if (n === 2) throw new Error('telegram 500'); sent.push(t); return { message_id: n }; };
  const a = await runOnce({ kv, dryRun: false, now, send: flaky, fetchDigest: async () => twoParts });
  const afterFail = sent.length;
  const b = await runOnce({ kv, dryRun: false, now: new Date('2026-12-08T06:30:00Z'), send, fetchDigest: async () => twoParts });
  console.log('6 partial->', a.lastOutcome, '| parts before fail', afterFail, '| resumed outcome', b.lastOutcome, '| total sent', sent.length);
}
