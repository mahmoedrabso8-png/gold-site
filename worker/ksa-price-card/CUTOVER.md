# Cutover: the daily Saudi price card from GitHub to this Worker

Read this before deploying this Worker in live mode (`DRY_RUN = "0"`). The cutover is a
sequence, not a switch. Doing it out of order can post two cards to @uaejobsss on the same day.

## Why the order matters

Two senders can post the same card, and each keeps its own record of the day:

| Sender | Where it records the day | Who can read it |
| --- | --- | --- |
| `ksa-deals.mjs` (GitHub Actions, `ksa-deals.yml`) | `data/ksa-deals-queue.json`, entry id `price-<YYYY-MM-DD>` with `status: sent` and `message_id` | the repo, and the Worker only if it is told to look |
| this Worker | Durable Object `KsaCardState`, key `post:<YYYY-MM-DD>` | the Worker, and the GitHub poster through `GET /status` |

The guard is one-directional. `ksa-deals.mjs` asks the Worker first
(`KSA_CARD_WORKER_STATUS_URL` -> `GET /status`) and stands down on a clear "posted today".
The Worker never reads the repo queue, so it cannot see a card the GitHub poster already sent.
That is the hole: a delayed `ksa-deals` run that lands after the Worker's slot, or a Worker fire
that runs after a GitHub post, produces a second card.

This is not hypothetical. The GitHub path is delayed most days. On 11 Dec 2026 the poster card
`price-2026-12-11` went out at 10:25:23Z for a 10:00Z slot (message 546), and the 16:00Z tip
`f08-tip` went out at 16:39:31Z (message 547). A hand dispatch is a normal part of running this.

## The sequence

### 0. Preconditions, all of them

- The Worker is deployed with `DRY_RUN = "1"`. It builds the card, records the fire, sends nothing.
- You have read `GET /status` after at least one 13:00 Riyadh fire and seen the recorded fire
  with no `message_id`.
- `GET /preview` returns the card text and numbers you expect.
- Before cutover, update the Worker renderer and rerun `node worker/ksa-price-card/test-local.mjs`.
  The active GitHub card no longer calls the page's `sourceAt` the quote time. The Worker still does,
  so the existing text-parity test should block Worker deployment until this is fixed. Preserve its
  seven-hour page freshness guard and arithmetic checks. With a `CLOSED` /saudi/ snapshot, the card
  must use the page's weekend-close wording; `fetchedAt` is only the site snapshot refresh time. Show
  a quote time only if it is explicitly tied to the same four prices in that snapshot. A reconciliation
  fetch does not establish their quote time. Without that evidence, say freshness cannot be confirmed.
  Assert these labels in dry run, with no Telegram send, before enabling the Worker.
  The page now publishes the snapshot's own quote stamp as data-quote-at, and the GitHub card prints
  «⏱ وقت السعر لدى المصدر» from it and session-gates on it. The Worker still reads data-provenance
  "sourceAt", which is the fetch time, and has no data-quote-at handling: it must read the stamp
  instead, and keep the cannot-confirm wording when the attribute is absent, before it may send.
  The GitHub card now also refuses a quote whose own Riyadh date is not today (13 Dec 2026: the
  market shut since Friday 22:00Z, newest quote dated 12 Dec, card refused instead of posting
  yesterday's numbers under a "today" heading). The Worker has no such guard; it must gain the
  same one, on the quote's own timestamp, before it may send.
- The GitHub poster is still the only sender. Nothing in `ksa-deals.mjs` is disabled yet.

Do not continue on a dry run you have not read. The point of the dry run is the `/status` read.

### 1. GitHub stays the only sender

Until step 4, `ksa-deals.mjs` remains the sender of the price card. Leave `KSA_CARD_WORKER_STATUS_URL`
unset or pointing at the dry-run Worker: in dry run the Worker answers "no card today", so the
poster posts, which is what you want while it is the only sender.

### 2. On go-live day, disable only the legacy price-card branch

In `ksa-deals.mjs`, the card lives in one block, between these identifiers:

- `const CARD_START='2026-12-07';`
- `const cardDay=riyadhDay(), cardId='price-'+cardDay;`
- the `if(cardDay>=CARD_START && riyadhHour()>=13 && !cardAlready(q) && !workerHasCard){ ... }` block

Disable that block only. The tips and offers branches below it are separate and must keep
working: the anti-flood gap, `due`, and the store/tip send path are untouched. A commit that
disables the card must still leave `ksa-deals.yml` green and tips still posting.

### 3. Check for a legacy run already in flight

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://api.github.com/repos/<owner>/gold-site/actions/workflows/ksa-deals.yml/runs?per_page=3"
```

If a run started before your commit and has not finished, wait for it. A run that checked out the
old `ksa-deals.mjs` will still try to post the card, and it may land after the Worker does.

### 4. Enable Worker sends, watch one card, keep the way back

- Set `DRY_RUN = "0"` in `wrangler.toml` and deploy the Worker.
- Watch the channel for exactly one card at the 13:00 Riyadh fire. Check its `message_id`
  against both records: `data/ksa-deals-queue.json` must have no `price-<day>` entry for that day,
  and `GET /status` must show one.
- Keep the reverse commit ready (below) until at least one full day has passed with one card.

## The way back, in one commit

1. Restore the card block in `ksa-deals.mjs` (revert the disabling commit).
2. Set `DRY_RUN = "1"` in `worker/ksa-price-card/wrangler.toml` and redeploy the Worker.

The GitHub poster then sends again at its own slot, and the Worker records fires without sending.
Nothing else has to change: the queue file and the Durable Object both stay as they are.

## When it goes wrong

Two cards on the same day: find both `message_id`s in the channel, then compare
`data/ksa-deals-queue.json` (`price-<YYYY-MM-DD>`, Riyadh date) with `GET /status` for the same
date. Whichever record exists tells you which sender posted. Do not delete either record;
the queue is idempotent and the Durable Object refuses a second post for a day it has recorded.

No card at all: `GET /status` answers 500 while the Riyadh day has no card and all fires are
recorded, so a day with no card shows as recorded failures rather than a quiet day. The three
fires (13:00, 13:20, 13:45 Riyadh) are the retries.

A refusal is not a bug to route around. The Worker refuses a page whose own provenance stamp is
older than `MAX_SOURCE_AGE_H` (7 hours) rather than post a stale price, so a stale site build
shows up as a refusal in `/status`. Fix the build (`deploy.yml`), not the guard.
