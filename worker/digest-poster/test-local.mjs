// Local proof of the three behaviours Main asked for, on the same code the Worker runs.
// No network, no Telegram: KV is a Map, send is a capture.
import { runOnce, buildMessages } from './index.mjs';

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
