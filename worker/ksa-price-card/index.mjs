// Saudi gold price card Worker: posts the 13:00 Riyadh card to @uaejobsss on Cloudflare's cron,
// not GitHub's.
//
// Why it exists: GitHub's scheduler dropped the ksa-deals run on 8, 9 and 10 Dec 2026, and the card
// only reached the channel because a hand dispatch caught it each time. A schedule that needs
// somebody awake at 13:00 Riyadh is not a schedule.
//
// This is a port of ksa-price-card.mjs: same page parse, same karat ladder check, same 2% XAU
// reconcile, same card text. test-local.mjs asserts both render the same text from the same inputs,
// so the two cannot drift while the GitHub copy stays as the reference implementation.
//
// Deliberate differences:
//  - The page is fetched with a cache-buster and cf.cacheTtl 0. On 10 Dec a plain fetch of /saudi/
//    came back as a copy dated 4 November (24K 486.97 against the live 454.35), so the edge copy is
//    not trusted.
//  - A source-time guard refuses a page whose own provenance stamp is older than MAX_SOURCE_AGE_H
//    hours. A stale page is a stale card, and no card is better than a wrong one.
//  - The price-date guard is a Durable Object key per Riyadh date, so the two retry fires are no-ops
//    once the card is posted.
//  - Every fire is recorded, and GET /status answers 500 while the Riyadh day has no card and all
//    three fires are spent. A silent failure cannot pass for a quiet day.
//
// Read-only routes: GET /status (state), GET /preview (build the card, send nothing).

const SITE = 'https://www.maelumatii.com';
const CHAT = '@uaejobsss';
const KARATS = [24, 22, 21, 18];
const GATE_HOUR_RIYADH = 13;
const MAX_SOURCE_AGE_H = 7;
const SQ = 'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD';

const arNum = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function riyadhDate(d = new Date()) {
  return new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
}

function riyadhHour(d = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', hour12: false }).format(new Date(d)));
}

// Plain per-gram cells only: a weighted cell (data-w) or one with a making charge (data-mc) is not
// the gram price. The SAR cell is printed before the USD one, so the first hit per karat wins.
function firstPerKarat(html) {
  const out = {};
  const re = /data-p data-k="(\d+)"([^>]*)>([\d,.]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const k = Number(m[1]), attrs = m[2] || '';
    if (/data-w=|data-mc=/.test(attrs)) continue;
    if (out[k] === undefined && KARATS.includes(k)) out[k] = Number(m[3].replace(/,/g, ''));
  }
  return out;
}

function sourceTime(html) {
  const m = html.match(/data-provenance="sourceAt">([^<]*)</);
  return m ? m[1].trim() : '';
}

function riyadhStamp(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const date = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh', hour: 'numeric', minute: '2-digit' }).format(d);
  return `${date}، ${time} بتوقيت السعودية`;
}

// A country's karat ladder must be 24K x k/24, and 24K must track XAU x 3.75 / 31.1035.
export function reconcile(p, xau) {
  const bad = [];
  for (const k of [22, 21, 18]) {
    const exp = p[24] * k / 24;
    if (Math.abs(p[k] - exp) / exp > 0.005) bad.push(k + 'K ' + p[k] + ' vs 24K x ' + k + '/24 = ' + exp.toFixed(2));
  }
  const exp24 = xau * 3.75 / 31.1035;
  if (Math.abs(p[24] - exp24) / exp24 > 0.02) bad.push('24K ' + p[24] + ' vs XAU $' + xau + '/oz = ' + exp24.toFixed(2) + ' SAR/g');
  return bad;
}

// Two attempts, both cache-busted: the second only exists because an edge copy can outlive its build.
export async function fetchPage() {
  const errors = [];
  for (let i = 0; i < 2; i++) {
    const url = `${SITE}/saudi/?cb=${Date.now()}-${i}`;
    try {
      const res = await fetch(url, {
        headers: {
          'user-agent': 'maelumatii-ksa-card-worker/1.0',
          'cache-control': 'no-cache',
          pragma: 'no-cache',
        },
        cf: { cacheTtl: 0, cacheEverything: false },
      });
      if (!res.ok) throw new Error('fetch ' + url + ' -> ' + res.status);
      const html = await res.text();
      const at = sourceTime(html);
      if (!at) throw new Error('missing source time on the Saudi page');
      const ageH = (Date.now() - Date.parse(at)) / 3600e3;
      if (!(ageH <= MAX_SOURCE_AGE_H)) {
        throw new Error('page provenance ' + at + ' is ' + (Number.isFinite(ageH) ? ageH.toFixed(1) + 'h old' : 'unreadable') + ', limit ' + MAX_SOURCE_AGE_H + 'h');
      }
      return { html, sourceAt: at };
    } catch (e) {
      errors.push(e.message);
    }
  }
  throw new Error('no fresh Saudi page: ' + errors.join(' | '));
}

export async function spotUSD() {
  const r = await fetch(SQ, { headers: { 'user-agent': 'maelumatii-ksa-card-worker/1.0' } });
  if (!r.ok) throw new Error('swissquote HTTP ' + r.status);
  const d = await r.json();
  const row = Array.isArray(d) ? d[0] : null;
  const p = row && Array.isArray(row.spreadProfilePrices) ? row.spreadProfilePrices[0] : null;
  const bid = +((p && p.bid) || 0);
  const ask = +((p && p.ask) || 0);
  if (!(bid > 500 && ask > 500 && ask >= bid)) throw new Error('bad XAU quote ' + bid + '/' + ask);
  return +(((bid + ask) / 2).toFixed(3));
}

export async function buildCard() {
  const { html, sourceAt } = await fetchPage();
  const p = firstPerKarat(html);
  for (const k of KARATS) if (!Number.isFinite(p[k])) throw new Error('missing ' + k + 'K price on the Saudi page');
  const bad = reconcile(p, await spotUSD());
  if (bad.length) throw new Error('Saudi page does not reconcile, refusing to build a card: ' + bad.join('; '));

  const lines = [
    '🥇 أسعار الذهب في السعودية اليوم',
    `عيار 24: ${arNum(p[24])} ريال للغرام`,
    `عيار 22: ${arNum(p[22])} ريال للغرام`,
    `عيار 21: ${arNum(p[21])} ريال للغرام`,
    `عيار 18: ${arNum(p[18])} ريال للغرام`,
    '',
    `🕒 وقت المصدر: ${riyadhStamp(sourceAt)}`,
    'ℹ️ أسعار الذهب الخام بالريال للغرام، بدون مصنعية ولا ضريبة. المصدر: Swissquote عبر معلوماتي.',
  ];
  return { text: lines.join('\n'), prices: p, sourceAt };
}

async function tg(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(method + ': ' + String(j.description || JSON.stringify(j)).slice(0, 200));
  return j.result;
}

// The card is only posted by a bot that is a channel admin with post rights, the same check the
// GitHub poster makes. Without it a send fails late and loudly; with it the failure is named.
async function assertChannelAdmin(token) {
  const me = await tg(token, 'getMe');
  const mem = await tg(token, 'getChatMember', { chat_id: CHAT, user_id: me.id });
  if (mem.status !== 'administrator' || mem.can_post_messages === false) {
    throw new Error('bot ' + me.username + ' is not a channel admin with post rights on ' + CHAT + ' (' + mem.status + ')');
  }
  return me;
}

const stub = env => env.CARD_STATE.get(env.CARD_STATE.idFromName('ksa-price-card'));

async function runOnce(env, cronLabel, fireIndex) {
  const st = stub(env);
  const day = riyadhDate();
  const hour = riyadhHour();
  const at = new Date().toISOString();
  const fireKey = `fire:${day}:${fireIndex}`;

  const posted = await st.get('post:' + day, 'json');
  if (posted) {
    await st.put(fireKey, { at, cron: cronLabel, hour, skipped: 'already posted today', message_id: posted.message_id });
    return { skipped: 'posted', message_id: posted.message_id };
  }
  if (hour < GATE_HOUR_RIYADH) {
    await st.put(fireKey, { at, cron: cronLabel, hour, skipped: 'before ' + GATE_HOUR_RIYADH + ':00 Riyadh' });
    return { skipped: 'early' };
  }

  try {
    const token = env.KSA_DEALS_BOT_TOKEN || env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new Error('bot token secret is missing');
    const card = await buildCard();
    if (env.DRY_RUN === '1') {
      await st.put(fireKey, { at, cron: cronLabel, hour, dryRun: true, prices: card.prices, sourceAt: card.sourceAt });
      return { dryRun: true, prices: card.prices };
    }
    const me = await assertChannelAdmin(token);
    const j = await tg(token, 'sendMessage', { chat_id: CHAT, text: card.text, disable_web_page_preview: true });
    await st.put('post:' + day, { message_id: j.message_id, sourceAt: card.sourceAt, prices: card.prices, at, bot: me.username });
    await st.put(fireKey, { at, cron: cronLabel, hour, posted: true, message_id: j.message_id });
    return { posted: j.message_id };
  } catch (e) {
    // Recorded, not swallowed: /status reports it and answers 500 while the day has no card.
    await st.put(fireKey, { at, cron: cronLabel, hour, error: e.message });
    await st.put('lastError', { at, error: e.message, fire: fireIndex, day });
    console.error(`ksa-price-card fire ${fireIndex} failed: ${e.message}`);
    throw e;
  }
}

export class KsaCardState {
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

export default {
  async scheduled(event, env, ctx) {
    const cron = (event && event.cron) || '';
    const fireIndex = cron.startsWith('0 ') ? 1 : cron.startsWith('20 ') ? 2 : 3;
    ctx.waitUntil(runOnce(env, cron, fireIndex).catch(() => {}));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const st = stub(env);

    if (url.pathname === '/preview') {
      try {
        const card = await buildCard();
        return Response.json({ ok: true, text: card.text, prices: card.prices, sourceAt: card.sourceAt });
      } catch (e) {
        return Response.json({ ok: false, error: e.message }, { status: 500 });
      }
    }

    if (url.pathname !== '/status') return new Response('not found', { status: 404 });

    const day = riyadhDate();
    const posted = await st.get('post:' + day, 'json');
    const fires = [];
    for (let i = 1; i <= 3; i++) {
      const f = await st.get(`fire:${day}:${i}`, 'json');
      if (f) fires.push({ fire: i, ...f });
    }
    const lastError = await st.get('lastError', 'json');
    const yesterday = riyadhDate(new Date(Date.now() - 86400e3));
    const yesterdayPosted = await st.get('post:' + yesterday, 'json');
    const needsAttention = !posted && fires.filter(f => !f.skipped || f.error).length >= 3;

    return Response.json(
      {
        worker: 'ksa-price-card',
        channel: CHAT,
        cron: '0 10, 20 10, 45 10 (UTC) = 13:00, 13:20, 13:45 Riyadh',
        state: 'Durable Object KsaCardState',
        dryRun: env.DRY_RUN === '1',
        riyadhDate: day,
        riyadhHour: riyadhHour(),
        posted,
        fires,
        yesterdayPosted,
        lastError,
        needsAttention,
      },
      { status: needsAttention ? 500 : 200 }
    );
  },
};
