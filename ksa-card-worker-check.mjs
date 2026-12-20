// "Has a Cloudflare Worker already posted today's Saudi card?"
//
// Dormant since 20 December 2026: no card Worker is deployed. The one that was written for this,
// worker/ksa-price-card, never reached Cloudflare - all four deploy attempts on 10 December failed at
// the API step - and KSA_CARD_WORKER_STATUS_URL is unset, so this check has always answered "not
// posted". It is kept because it fails open and costs nothing, and because any future second sender
// for the same card needs exactly this guard before it is switched on. The daily card is posted by
// ksa-deals.yml from ksa-price-card.mjs.
//
// What it was written for: a Worker posting the same card at 13:00 Riyadh from Cloudflare's cron while
// ksa-deals.mjs posted it from GitHub, both reading the same page and building the same text, so
// without this check the channel would get two cards about seven minutes apart.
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
