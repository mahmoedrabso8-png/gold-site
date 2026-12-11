// "Has the Cloudflare Worker already posted today's Saudi card?"
//
// worker/ksa-price-card posts the same daily card at 13:00 Riyadh from Cloudflare's cron. ksa-deals.mjs
// posts it from GitHub. Both read the same page and build the same text, so without this check the
// channel would get two cards about seven minutes apart.
//
// Advisory only, and it fails open: the GitHub poster skips its card only on a clear, unambiguous
// "posted today" from this Worker. A missing URL, a timeout, a 5xx, an unparseable body, a dry-run
// Worker, a Worker that is not ksa-price-card, or a different Riyadh day all mean "post it here",
// which is exactly what the poster did before this check existed.
//
// The request is bounded (4s default) so a slow Worker can never push the run past its slot.

const DEFAULT_TIMEOUT_MS = 4000;

export async function workerPostedCard(day, opts = {}) {
  const url = opts.url ?? '';
  if (!url) return false;

  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let body;
  try {
    const res = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'cache-control': 'no-cache' },
    });
    if (!res || res.ok !== true) return false;
    body = await res.json();
  } catch {
    return false;
  }

  if (!body || typeof body !== 'object') return false;
  if (body.worker !== 'ksa-price-card') return false;
  if (body.dryRun !== false) return false;
  if (body.riyadhDate !== day) return false;

  const posted = body.posted;
  if (!posted || typeof posted !== 'object') return false;
  return posted.posted === true || Number.isFinite(posted.message_id);
}
