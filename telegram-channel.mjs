// The public preview is the independent delivery record. The Bot API does not provide channel history.
const CHANNEL = 'emaratijob';
// The handle every channel read is verified against. Exported so the poster's recovery path asks the same
// channel the checker requires instead of guessing a string (Main, 2 Jan 2027: `chat` was undeclared there).
export const CHANNEL_HANDLE = '@' + CHANNEL;
const PREVIEW = `https://t.me/s/${CHANNEL}`;
const MARKER = /\bdata-post="([\w]+)\/(\d+)"/g;
const plain = html => html.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();

export function readPreview(html, now) {
  if (!html.includes('tgme_channel_history')) throw Error('channel history is missing');
  const marks = [...html.matchAll(MARKER)];
  if (!marks.length) throw Error('channel messages are missing');
  const posts = marks.map((m, idx) => {
    const chunk = html.slice(m.index, marks[idx + 1]?.index);
    const id = Number(m[2]);
    const date = chunk.match(/<a\b[^>]*class="[^"]*\btgme_widget_message_date\b[^"]*"[^>]*>\s*<time\b[^>]*datetime="([^"]+)"/);
    const at = Date.parse(date?.[1]);
    if (m[1].toLowerCase() !== CHANNEL || !Number.isSafeInteger(id) || !Number.isFinite(at) || at > now + 30000) {
      throw Error('unverifiable channel message identity or timestamp');
    }
    const text = chunk.match(/<div\b[^>]*class="[^"]*\btgme_widget_message_text\b[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (!text) throw Error('channel message text is missing or unsupported');
    const body = plain(text[1]);
    // The heading is not required to be the first line: the card once carried a link block above it
    // for a format test. Accept it anywhere in the opening lines; a post with no heading at all is
    // still not the card.
    const gold = /(?:^|\n)\s*(?:🟡\s*)?أسعار الذهب اليوم(?:\s|$)/u.test(body.slice(0, 300));
    if (!gold && body.includes('الأونصة العالمية:') && body.includes('utm_source=telegram')) throw Error('unrecognized gold card heading');
    return { id, at, gold };
  });
  if (posts.some((p, i) => i && (p.id <= posts[i-1].id || p.at < posts[i-1].at))) throw Error('channel messages are out of order');
  return posts;
}

export async function recentGoldCard({ chat, now, cutoff, fetchPage = fetch }) {
  if (chat?.toLowerCase() !== `@${CHANNEL}`) throw Error('send destination is not the verified public channel');
  let before;
  for (let page = 0; page < 5; page++) {
    const url = new URL(PREVIEW);
    url.searchParams.set('_', String(Date.now()));
    if (before) url.searchParams.set('before', String(before));
    const response = await fetchPage(url, { signal: AbortSignal.timeout(10000), cache: 'no-store', redirect: 'error' });
    if (!response.ok) throw Error(`channel preview HTTP ${response.status}`);
    const servedAt = Date.parse(response.headers.get('date'));
    if (!Number.isFinite(servedAt) || Math.abs(Date.now() - servedAt) > 120000) throw Error('channel preview response time cannot be verified');
    const posts = readPreview(await response.text(), now);
    if (before && posts.at(-1).id >= before) throw Error('channel pagination did not move backward');
    const gold = posts.findLast(p => p.gold);
    if (gold) return gold;
    if (posts[0].at < cutoff) return null;
    before = posts[0].id;
  }
  throw Error('channel history did not cover the required time window');
}

// Check the exact message rather than treating a recent channel response as delivery proof.
export async function confirmGoldVisibility({ id, at, fetchPage = fetch, budgetMs = 45000,
  clock = Date.now, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isFinite(at)) {
    return { status: 'unconfirmed', reason: 'invalid Telegram message ID or send timestamp' };
  }
  const deadline = clock() + budgetMs;
  let reason = 'message not yet visible in the public preview';
  while (clock() < deadline) {
    const url = new URL(`${PREVIEW}/${id}`);
    url.searchParams.set('_', String(clock()));
    try {
      const response = await fetchPage(url, { cache: 'no-store', redirect: 'error',
        signal: AbortSignal.timeout(Math.max(1, Math.min(7000, deadline - clock()))) });
      if (response.status === 429) return { status: 'unconfirmed', reason: 'public preview HTTP 429' };
      if (!response.ok) throw Error(`public preview HTTP ${response.status}`);
      const servedAt = Date.parse(response.headers.get('date'));
      if (!Number.isFinite(servedAt) || Math.abs(clock() - servedAt) > 120000) throw Error('public preview response time cannot be verified');
      const match = readPreview(await response.text(), clock()).find(p => p.id === id);
      if (match?.gold && Math.abs(match.at - at) < 1000) {
        return { status: 'confirmed', checked_at: new Date(clock()).toISOString() };
      }
      reason = match ? 'public message does not match gold heading and send time' : 'message not yet visible in the public preview';
    } catch (e) { reason = e.message; }
    const remaining = deadline - clock();
    if (remaining > 0) await wait(Math.min(5000, remaining));
  }
  return { status: 'unconfirmed', reason };
}
