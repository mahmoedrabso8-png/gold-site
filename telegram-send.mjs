// One place for every Telegram send in the poster path, so a transient network failure is retried
// instead of losing a post.
//
// Why: on 14 Dec 2026 the article poster failed twice in twelve hours with
// "connect ETIMEDOUT 149.154.166.110:443" (runs #271 at 14:42Z and #274 at 00:43Z). The connection was
// never established, so nothing was sent, and the post was lost until the next pass.
//
// Rules:
//   - three attempts, short backoff (0.8s, then 1.6s), and the log names the attempt that worked.
//   - a connection that was never made is always safe to retry: connect timeout, ENETUNREACH,
//     ECONNREFUSED, EHOSTUNREACH, EAI_AGAIN, ENOTFOUND, EPIPE.
//   - an ambiguous failure, where the request may already have reached Telegram (ECONNRESET, socket
//     closed, response lost), retries only when the caller marks the call idempotent, because retrying
//     a sendMessage can post the same message twice. Read-only calls (getMe, getChat, getChatMember,
//     deleteMessage) pass idempotent: true.
//   - HTTP 4xx never retries: a bad request retried three times is how a bot gets rate-limited. Only
//     5xx retries, as instructed when this was added.

const CONNECT_CODES = new Set([
  'ETIMEDOUT', 'ENETUNREACH', 'ECONNREFUSED', 'EHOSTUNREACH', 'EAI_AGAIN', 'ENOTFOUND', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
]);
const AMBIGUOUS_CODES = new Set(['ECONNRESET', 'UND_ERR_SOCKET', 'UND_ERR_CLOSED', 'ERR_STREAM_PREMATURE_CLOSE']);

// 30 Dec 2026: a channel is addressed by its numeric id wherever the code holds the handle itself,
// because the username stops resolving the moment the channel is renamed and the old handle becomes
// claimable by anyone. chatId() keeps a numeric id a NUMBER (the Bot API wants an integer there) and
// leaves anything else untouched so a caller can still pass a handle in a test.
export const chatId = (value) => (/^-\d+$/.test(String(value ?? '')) ? Number(value) : String(value ?? ''));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function codeOf(e) {
  if (e?.cause?.code) return e.cause.code;
  if (e?.code) return e.code;
  const inner = Array.isArray(e?.cause?.errors) ? e.cause.errors : [];
  for (const x of inner) if (x?.code) return x.code;
  return '';
}

export async function telegramFetch(url, init = {}, opts = {}) {
  const attempts = opts.attempts ?? 3;
  const label = opts.label || 'telegram';
  const idempotent = opts.idempotent === true;
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.status >= 500 && res.status < 600 && attempt < attempts) {
        console.warn(`${label}: attempt ${attempt} returned HTTP ${res.status}, retrying`);
        await sleep(800 * attempt);
        continue;
      }
      if (attempt > 1) console.log(`${label}: attempt ${attempt} succeeded`);
      return res;
    } catch (e) {
      lastError = e;
      const code = codeOf(e);
      const neverSent = CONNECT_CODES.has(code) || e?.name === 'TimeoutError';
      const ambiguous = AMBIGUOUS_CODES.has(code);
      if (!(neverSent || (ambiguous && idempotent)) || attempt === attempts) throw e;
      console.warn(`${label}: attempt ${attempt} failed (${code || e.message}), retrying`);
      await sleep(800 * attempt);
    }
  }
  throw lastError;
}
