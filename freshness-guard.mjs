// Freshness guard for the two standalone gold hosts (uaegold, saudigold).
//
// Why this exists (20 Dec 2026): both standalone workflows declare a 30-minute cron and GitHub
// fired them three times that day, roughly six hours apart. Freshness was being held up by an agent
// wake that read the stamps and dispatched by hand, which is one missed wake away from a stale
// page. This guard reads the served stamp on each host and dispatches that host's build itself, so
// the mechanism is code on a schedule and the build crons are the backstop.
//
// The threshold depends on the market window, because the same age means different things in the
// two states: while the market is closed the page correctly carries the last close and a six-hour
// stamp is healthy; while it is open, 30 minutes without a rebuild is stale. marketClosed() is
// imported rather than re-derived so the boundary lives in one place (price-state.mjs).
//
// Every pass logs one JSON line per target with the branch it took, so a quiet pass and a broken
// pass cannot look alike. A pass the guard itself missed is logged as guard-skip, not swallowed.
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {marketClosed} from './price-state.mjs';

export {marketClosed};

export const OPEN_THRESHOLD_MIN = 30;        // open market: 30 minutes without a rebuild is stale
export const CLOSED_THRESHOLD_MIN = 12 * 60; // closed market: the last close is correct; only a dead builder trips this
export const GUARD_INTERVAL_MIN = 10;        // this workflow's own cron
export const GUARD_SKIP_MIN = 25;            // two and a half missed passes

// EMPTY ON PURPOSE, AND NOT ABANDONED (Main, 2 Jan 2027: keep it with its reason rather than delete it,
// because the day a standalone host comes back is the day this gets rebuilt from memory).
//
// Why it is empty: since 23 December 2026 uaegoldprices.maelumatii.com and saudigoldprices.maelumatii.com
// 301 every path to www.maelumatii.com, so there is no build of their own to watch and no stamp to read.
// The gold pages that do exist are built by deploy.yml and checked by the gold guard's `deploy` check,
// which reads the same kind of served build stamp.
//
// What puts a target back: a host that serves its own prices again rather than redirecting - a subdomain
// with its own build workflow and its own build stamp in a meta tag. When that happens, add the host
// here AND give freshness-guard.yml a schedule, because the workflow is workflow_dispatch-only while
// this list is empty and a manual-only workflow is not a guard.
export const TARGETS = [];

// uaegold writes an ISO stamp (2026-12-20T12:48Z), saudigold a compact one (20261220T124742Z).
export function parseStamp(text, format) {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  if (format === 'compact') {
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(t);
    if (!m) return null;
    const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    return Number.isFinite(at) && at > 0 ? at : null;
  }
  const at = Date.parse(t);
  return Number.isFinite(at) && at > 0 ? at : null;
}

export function stampFromHtml(html, meta) {
  // Attribute order is not something to depend on: read every meta tag and pick the one that names
  // this stamp, whatever order its attributes came in.
  const tags = (html || '').match(/<meta\b[^>]*>/g) || [];
  for (const tag of tags) {
    const name = /name="([^"]*)"/.exec(tag);
    if (!name || name[1] !== meta) continue;
    const content = /content="([^"]*)"/.exec(tag);
    if (content) return content[1];
  }
  return null;
}

// The whole decision, pure, so it can be tested without a network.
export function decide(now, stampAt, closed) {
  const thresholdMin = closed ? CLOSED_THRESHOLD_MIN : OPEN_THRESHOLD_MIN;
  const window = closed ? 'closed' : 'open';
  if (!stampAt) return {window, thresholdMin, ageMin: null, action: 'unverified', reason: 'stamp missing or unparseable'};
  const ageMin = Math.floor((now - stampAt) / 60000);
  if (ageMin > thresholdMin) {
    return {window, thresholdMin, ageMin, action: 'dispatch', reason: 'age ' + ageMin + 'm over ' + thresholdMin + 'm in the ' + window + ' window'};
  }
  return {window, thresholdMin, ageMin, action: 'skip', reason: 'age ' + ageMin + 'm within ' + thresholdMin + 'm in the ' + window + ' window'};
}

// A pass the guard missed is its own event: the page aged because nothing looked at it.
export function guardSkip(previousRunAt, now) {
  if (!previousRunAt || !Number.isFinite(previousRunAt)) return null;
  const gapMin = Math.floor((now - previousRunAt) / 60000);
  return gapMin > GUARD_SKIP_MIN ? gapMin : null;
}

async function api(path, init = {}) {
  const base = 'https://api.github.com';
  const res = await fetch(base + path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + process.env.GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'freshness-guard',
      ...(init.headers || {})
    }
  });
  return res;
}

async function runsBusy(repo, workflow) {
  const res = await api('/repos/' + repo + '/actions/workflows/' + workflow + '/runs?per_page=5');
  if (!res.ok) return {busy: false, note: 'runs read failed http ' + res.status};
  const body = await res.json();
  const live = (body.workflow_runs || []).find(r => r.status === 'queued' || r.status === 'in_progress');
  return live ? {busy: true, note: 'run ' + live.id + ' ' + live.status} : {busy: false, note: ''};
}

async function previousOwnRun(repo, ownRunId) {
  // Scheduled runs only (21 Dec 2026). A run we dispatched by hand proves the workflow works, not that
  // the cron does: on 21 Dec a hand dispatch at 18:40:54Z became "the previous pass" for the scheduled
  // run at 19:32:48Z, and the guard reported a 51-minute gap for a silence that was really 586 minutes
  // from the last scheduled pass at 09:46:48Z. This line is the guard's own account of its silence, so
  // it has to measure the cron and nothing else. per_page raised so a burst of dispatches cannot push
  // the previous scheduled run off the page.
  const res = await api('/repos/' + repo + '/actions/workflows/freshness-guard.yml/runs?per_page=20');
  if (!res.ok) return null;
  const body = await res.json();
  const prior = (body.workflow_runs || []).find(r => String(r.id) !== String(ownRunId) && r.status === 'completed' && r.event === 'schedule');
  return prior ? Date.parse(prior.created_at) : null;
}

async function dispatch(repo, workflow) {
  const res = await api('/repos/' + repo + '/actions/workflows/' + workflow + '/dispatches', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ref: 'main'})
  });
  return res.status;
}

async function fetchStamp(target, now) {
  const res = await fetch(target.url + '?cb=' + now, {headers: {'User-Agent': 'freshness-guard', 'Cache-Control': 'no-cache'}});
  if (!res.ok) return {html: null, note: 'http ' + res.status};
  const html = await res.text();
  return {html, note: ''};
}

export async function run({repo, ownRunId, now = Date.now(), log = console.log, dry = false} = {}) {
  const closed = marketClosed(now);
  const results = [];

  const prior = await previousOwnRun(repo, ownRunId);
  const skip = guardSkip(prior, now);
  if (skip !== null) {
    log(JSON.stringify({event: 'guard-skip', gapMin: skip, note: 'the guard did not run for ' + skip + ' minutes; the pages aged with nothing looking at them'}));
  }

  for (const target of TARGETS) {
    const {html, note} = await fetchStamp(target, now);
    const stampText = html ? stampFromHtml(html, target.meta) : null;
    const stampAt = parseStamp(stampText, target.format);
    const decision = decide(now, stampAt, closed);
    const line = {
      target: target.name,
      workflow: target.workflow,
      window: decision.window,
      thresholdMin: decision.thresholdMin,
      stamp: stampText || null,
      ageMin: decision.ageMin,
      action: decision.action,
      reason: decision.reason + (note ? ' (' + note + ')' : '')
    };

    // An unreadable page is a failure the guard cannot repair by silence. Outside the close a
    // rebuild is the only repair it has; inside the close the last close is still correct, so it
    // only says so.
    if (decision.action === 'dispatch' || (decision.action === 'unverified' && !closed)) {
      const busy = await runsBusy(repo, target.workflow);
      if (busy.busy) {
        line.action = 'deferred';
        line.reason += '; ' + busy.note + ' already running';
      } else if (dry) {
        line.action = 'would-dispatch';
      } else {
        const status = await dispatch(repo, target.workflow);
        line.dispatchHttp = status;
        line.action = status === 204 ? 'dispatched' : 'dispatch-failed';
        if (status !== 204) line.reason += '; dispatch http ' + status;
      }
    }
    log(JSON.stringify(line));
    results.push(line);
  }
  return results;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) {
    console.error('GITHUB_REPOSITORY is not set');
    process.exit(2);
  }
  run({repo, ownRunId: process.env.GITHUB_RUN_ID, dry: process.env.DRY === '1'}).then(rows => {
    const bad = rows.filter(r => r.action === 'dispatch-failed');
    if (process.env.GITHUB_STEP_SUMMARY) {
      const lines = ['| target | window | stamp | age min | threshold | action |', '| --- | --- | --- | --- | --- | --- |']
        .concat(rows.map(r => '| ' + [r.target, r.window, r.stamp || '-', r.ageMin === null ? '-' : r.ageMin, r.thresholdMin, r.action].join(' | ') + ' |'));
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
    }
    process.exit(bad.length ? 1 : 0);
  }).catch(err => {
    console.error('guard failed: ' + (err && err.message ? err.message : err));
    process.exit(1);
  });
}
