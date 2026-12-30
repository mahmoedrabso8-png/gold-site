// Digest poster Worker: posts the jobs digest to @emaratijob on Cloudflare's cron, not GitHub's.
//
// Why it exists: GitHub's scheduler dropped six consecutive hourly refresh slots overnight on
// 7-8 Dec 2026, and the fallback slot did not fire either. A Worker that only called
// workflow_dispatch would remove the scheduler but keep the runner queue, which held a dispatch
// for 58 minutes that same night. So the Worker posts the digest itself and GitHub's schedule
// keeps only the data refresh, where lateness is harmless because this Worker refuses to post a
// digest that is not dated today in Cairo.
//
// Ported from gold-site/jobs-digest.mjs so the posted text is identical: same grouping, same
// country labels, same 3800-character chunking, same "must be dated today" rule. State that lived
// in data/jobs-digest-state.json now lives in KV, keyed by Cairo date, so a second fire in the
// same window is a no-op.
//
// State lives in a Durable Object (DigestState), not a KV namespace: one object, one key, and it
// keeps the Cloudflare token ask to Workers Scripts:Edit alone instead of Scripts:Edit plus KV.
//
// Read-only status: GET /status returns the last fire, the digest date it saw and the Cairo date
// it last posted. There is no endpoint that triggers a post and no alert path: the token has one
// use, posting to the channel.

// 30 Dec 2026: numeric id, not the handle. A rename takes '@emaratijob' away from us and frees it for
// anyone to claim, and this Worker posts on Cloudflare's cron with nobody watching. Fill CHANNEL_ID
// from Bot API getChat before the handle changes; until it is filled this Worker refuses to send.
const CHANNEL_ID = 'CHANNEL_ID_PLACEHOLDER';
const CHAT = /^-\d+$/.test(CHANNEL_ID) ? Number(CHANNEL_ID) : CHANNEL_ID;
const chatOrThrow = () => {
  if (typeof CHAT !== 'number') throw new Error('CHAT is not the channel numeric id; refusing to post');
  return CHAT;
};
const DIGEST_URL = 'https://gulf-jobs.pages.dev/digest.json';
const MAXITEMS = 40;
const CHUNK = 3800;

const cairoDate = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const cairoHour = (d = new Date()) => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }).format(new Date(d));
// Never post outside the morning: a cron that fires late must not put yesterday's news in the channel at night.
const POST_FROM_HOUR = 6, POST_TO_HOUR = 12;

const CN = {
  uae: '🇦🇪 الإمارات', ae: '🇦🇪 الإمارات',
  saudi: '🇸🇦 السعودية', 'saudi arabia': '🇸🇦 السعودية', sa: '🇸🇦 السعودية', ksa: '🇸🇦 السعودية',
  qatar: '🇶🇦 قطر', qa: '🇶🇦 قطر',
  bahrain: '🇧🇭 البحرين', bh: '🇧🇭 البحرين',
  kuwait: '🇰🇼 الكويت', kw: '🇰🇼 الكويت',
  oman: '🇴🇲 عُمان', om: '🇴🇲 عُمان',
};
const ORDER = ['🇦🇪 الإمارات', '🇸🇦 السعودية', '🇶🇦 قطر', '🇧🇭 البحرين', '🇰🇼 الكويت', '🇴🇲 عُمان'];

// Pure: digest object -> array of message texts. Exported so the local test can call it.
export function buildMessages(d) {
  const date = String(d.date || '').slice(0, 10);
  const site = /^https?:\/\//.test(d.site || '') ? d.site : 'https://gulf-jobs.pages.dev/';
  const raw = d.items || d.jobs || [];
  const items = raw
    .map(x => ({
      title: String(x.title || '').replace(/\s+/g, ' ').trim(),
      en: String(x.title_en || '').replace(/\s+/g, ' ').trim(),
      link: x.link || x.url,
      country: String(x.country || '').toLowerCase(),
    }))
    .filter(x => x.title && /^https?:\/\//.test(x.link || ''));
  if (!items.length) return { date, messages: [], reason: 'no-usable-items' };

  const groups = new Map();
  for (const it of items.slice(0, MAXITEMS)) {
    const k = CN[it.country] || '🌍 دول الخليج';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  const keys = [...groups.keys()].sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);

  const blocks = [
    `📋 نشرة وظائف اليوم · ${date}\n` +
      (+d.total_new > items.length ? `${d.total_new} وظيفة جديدة، وهذه أبرز ${items.length}` : `${items.length} وظيفة جديدة`),
  ];
  for (const k of keys) {
    const g = groups.get(k);
    blocks.push(`${k} (${g.length})\n` + g.map(x => `▫️ ${x.title}${x.en && x.en !== x.title ? ` (${x.en})` : ''}\n${x.link}`).join('\n\n'));
  }
  if (items.length > MAXITEMS) blocks.push(`+${items.length - MAXITEMS} وظيفة أخرى على الموقع:\n${site}`);
  else blocks.push(`كل الوظائف على الموقع:\n${site}`);

  // One country block can exceed the chunk on a busy day (40 items is about 4,400 characters and
  // Telegram rejects anything over 4,096), so split an oversized block by item first.
  const pieces = [];
  for (const b of blocks) {
    if (b.length <= CHUNK) { pieces.push(b); continue; }
    let part = '';
    for (const line of b.split('\n\n')) {
      if (part && (part + '\n\n' + line).length > CHUNK) { pieces.push(part); part = line; }
      else part = part ? part + '\n\n' + line : line;
    }
    if (part) pieces.push(part);
  }
  const messages = [];
  let cur = '';
  for (const b of pieces) {
    if (cur && (cur + '\n\n' + b).length > CHUNK) { messages.push(cur); cur = b; }
    else cur = cur ? cur + '\n\n' + b : b;
  }
  if (cur) messages.push(cur);
  const tooLong = messages.find((m) => m.length > 4096);
  if (tooLong) return { date, messages: [], reason: `chunk too long: ${tooLong.length}` };
  return { date, messages, reason: null };
}

// One scheduled pass. `send` is injected so the local test can capture instead of posting.
export async function runOnce({ kv, token, dryRun, now = new Date(), send, fetchDigest = defaultFetchDigest, testDigestDate = null }) {
  const today = cairoDate(now);
  const prev = (await kv.get('state', 'json')) || {};
  const st = { ...prev, lastFireAt: new Date(now).toISOString(), todayCairo: today, dryRun: !!dryRun };
  const save = async () => kv.put('state', JSON.stringify(st));

  let d;
  try {
    d = await fetchDigest();
  } catch (e) {
    st.lastOutcome = 'digest-fetch-failed';
    st.lastError = String(e && e.message || e).slice(0, 200);
    await save();
    return st;
  }
  const date = testDigestDate || String(d.date || '').slice(0, 10);
  st.lastDigestDate = date;

  if (date !== today) {
    st.lastOutcome = 'stale-data';
    st.lastError = `digest dated ${date || 'none'}, today is ${today}: not posting`;
    await save();
    return st;
  }
  const h = cairoHour(now);
  if ((h < POST_FROM_HOUR || h >= POST_TO_HOUR) && !dryRun) {
    st.lastOutcome = 'outside-window';
    st.lastError = `Cairo hour ${h}: outside the ${POST_FROM_HOUR}:00-${POST_TO_HOUR}:00 posting window`;
    await save();
    return st;
  }
  if (prev.postedFor === today) {
    st.lastOutcome = 'already-posted';
    st.lastError = null;
    await save();
    return st;
  }
  if (dryRun) {
    const { messages, reason } = buildMessages(d);
    st.lastOutcome = reason ? 'dry-run-' + reason : 'dry-run';
    st.lastDryRunMessages = messages.length;
    st.lastDryRunChars = messages.reduce((n, m) => n + m.length, 0);
    st.lastError = null;
    await save();
    return st;
  }

  const { messages, reason } = buildMessages(d);
  if (!messages.length) {
    st.lastOutcome = 'no-usable-items';
    st.lastError = reason;
    await save();
    return st;
  }
  // Resume, don't repeat: a digest can be several messages, and a failure mid-loop used to leave the
  // earlier parts in the channel with no record, so the next fire posted them again.
  const resumeAt = prev.todayCairo === today && +prev.partsSent > 0 ? Math.min(+prev.partsSent, messages.length) : 0;
  try {
    for (let i = resumeAt; i < messages.length; i++) {
      await send(messages[i]);
      st.partsSent = i + 1;
      await save();
      await new Promise(r => setTimeout(r, 1500));
    }
  } catch (e) {
    st.lastOutcome = 'post-failed';
    st.lastError = String(e && e.message || e).slice(0, 200);
    await save();
    return st;
  }
  st.postedFor = today;
  st.partsSent = messages.length;
  st.lastPostedCairoDate = today;
  st.lastPostedAt = new Date().toISOString();
  st.lastPostedMessages = messages.length;
  st.lastOutcome = 'posted';
  st.lastError = null;
  await save();
  return st;
}

async function defaultFetchDigest() {
  const r = await fetch(DIGEST_URL + '?t=' + Date.now(), { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error('digest fetch ' + r.status);
  return r.json();
}

// Durable Object state store. Same shape as the KV binding it replaces: get(key,'json') returns the
// parsed object, put(key, string) stores it. Deploying this needs Workers Scripts:Edit only, with no
// KV namespace and no KV scope.
export class DigestState {
  constructor(state) { this.state = state; }
  async get(key, type) {
    const v = (await this.state.storage.get(key)) ?? null;
    if (v === null) return null;
    return type === 'json' ? v : JSON.stringify(v);
  }
  async put(key, value) {
    await this.state.storage.put(key, typeof value === 'string' ? JSON.parse(value) : value);
  }
}

const stateStub = (env) => env.DIGEST_STATE.get(env.DIGEST_STATE.idFromName('jobs-digest'));

function telegramSender(token) {
  return async (text) => {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatOrThrow(), text, disable_web_page_preview: true }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error('sendMessage: ' + JSON.stringify(j).slice(0, 200));
    return j.result;
  };
}

export default {
  async scheduled(event, env, ctx) {
    const dryRun = env.DRY_RUN === '1';
    const testDigestDate = env.TEST_DIGEST_DATE || null;
    ctx.waitUntil(
      runOnce({
        kv: stateStub(env),
        token: env.TELEGRAM_BOT_TOKEN,
        dryRun,
        send: telegramSender(env.TELEGRAM_BOT_TOKEN),
        testDigestDate,
      })
    );
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/status') return new Response('not found', { status: 404 });
    const st = (await stateStub(env).get('state', 'json')) || {};
    return new Response(
      JSON.stringify(
        {
          worker: 'digest-poster',
          cron: '52 5, 7 6, 22 6 (UTC) = 07:52, 08:07, 08:22 Cairo',
          state: 'Durable Object DigestState',
          dryRun: env.DRY_RUN === '1',
          testDigestDate: env.TEST_DIGEST_DATE || null,
          lastFireAt: st.lastFireAt || null,
          lastDigestDate: st.lastDigestDate || null,
          lastPostedCairoDate: st.lastPostedCairoDate || null,
          lastPostedAt: st.lastPostedAt || null,
          lastOutcome: st.lastOutcome || null,
          lastError: st.lastError || null,
        },
        null,
        1
      ),
      { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }
    );
  },
};
