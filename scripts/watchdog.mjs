// Watchdog: the promise, not the process.
//
// The guard that keeps jobs.maelumatii.com and mobiles.maelumatii.com fresh runs from agent
// wakes, not from a workflow, and until now nothing watched it: a guard that had died and a
// guard with nothing to do looked identical from every dashboard. This runs on a GitHub cron
// in a different repository, so the two fail by different mechanisms and each can catch the
// other.
//
// It watches two things:
//   1. The site stamps. A jobs digest older than 2.6h, or a mobiles stamp older than 6h, means
//      the promise is broken whoever broke it.
//   2. The guard's heartbeat, an issue it updates on every pass. Older than twice the pass
//      interval means the guard stopped passing.
// The alarm fires on the AGE of those stamps, never on this workflow's own schedule: if this
// cron is starved and runs once in ninety minutes, detection is slower, not disabled.
//
// Main, 1 Jan 2027. Every failure prints one line naming what is stale and by how much.
const JOBS_URL = 'https://raw.githubusercontent.com/mahmoedrabso8-png/gulf-jobs/main/docs/digest.json';
const MOBILES_URL = 'https://mobiles.maelumatii.com/';
const JOBS_MAX_H = Number(process.env.JOBS_MAX_H || 2.6);
const MOBILES_MAX_H = Number(process.env.MOBILES_MAX_H || 6);
const HEARTBEAT_MAX_MIN = Number(process.env.HEARTBEAT_MAX_MIN || 65);

const hours = (ms) => Math.round((ms / 36e5) * 100) / 100;
const get = async (url, opts = {}) => {
  const r = await fetch(url, { headers: { 'user-agent': 'maelumatii-watchdog', 'cache-control': 'no-cache', ...(opts.headers || {}) }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${url} answered HTTP ${r.status}`);
  return opts.json ? r.json() : r.text();
};

async function jobsStamp() {
  // The committed build, not the edge copy: the domain caches this one file for days.
  const d = await get(JOBS_URL, { json: true });
  if (!d.generated_at) throw new Error('digest.json carries no generated_at');
  return new Date(d.generated_at);
}

async function mobilesStamp() {
  const html = await get(MOBILES_URL);
  const m = html.match(/(20\d\d-\d\d-\d\d \d\d:\d\d) UTC/);
  if (!m) throw new Error('no "YYYY-MM-DD HH:MM UTC" stamp on the mobiles home page');
  return new Date(m[1].replace(' ', 'T') + ':00Z');
}

async function heartbeat() {
  // A file on the heartbeat branch of gold-site, written by the guard on every pass. Read from raw
  // with no token: the point of the heartbeat is that an outside process can see it. Raw lags a few
  // seconds behind a new branch, so one retry rather than a red run for a file that is there.
  const url = 'https://raw.githubusercontent.com/mahmoedrabso8-png/gold-site/heartbeat/heartbeat.json';
  let d;
  try {
    d = await get(url, { json: true });
  } catch (e) {
    if (!/HTTP 404/.test(e.message)) throw e;
    await new Promise((r) => setTimeout(r, 5000));
    d = await get(url, { json: true });
  }
  if (!d.last_pass) return { missing: true };
  const at = new Date(d.last_pass);
  if (Number.isNaN(at.getTime())) return { missing: true };
  return { at, checks: d.checks || [] };
}

const now = Date.now();
const failures = [];
const lines = [];

let jobs = null, mobiles = null, hb = null;
try { jobs = await jobsStamp(); } catch (e) { failures.push(`jobs digest unreadable: ${e.message}`); }
try { mobiles = await mobilesStamp(); } catch (e) { failures.push(`mobiles stamp unreadable: ${e.message}`); }
try { hb = await heartbeat(); } catch (e) { failures.push(`heartbeat unreadable: ${e.message}`); }

if (jobs) {
  const h = hours(now - jobs.getTime());
  lines.push(`jobs digest ${h}h old (limit ${JOBS_MAX_H}h)`);
  if (h > JOBS_MAX_H) failures.push(`jobs digest is ${h}h old, limit ${JOBS_MAX_H}h - the build behind it is stale, so the guard did not dispatch or the refresh is failing`);
}
if (mobiles) {
  const h = hours(now - mobiles.getTime());
  lines.push(`mobiles stamp ${h}h old (limit ${MOBILES_MAX_H}h)`);
  if (h > MOBILES_MAX_H) failures.push(`mobiles stamp is ${h}h old, limit ${MOBILES_MAX_H}h - the 3-hourly refresh is not landing and the guard did not dispatch`);
}
if (hb && hb.at) {
  const mins = Math.round((now - hb.at.getTime()) / 60000);
  lines.push(`guard heartbeat ${mins}m old (limit ${HEARTBEAT_MAX_MIN}m)`);
  if (mins > HEARTBEAT_MAX_MIN) {
    const siteFresh = jobs && hours(now - jobs.getTime()) <= JOBS_MAX_H && mobiles && hours(now - mobiles.getTime()) <= MOBILES_MAX_H;
    failures.push(siteFresh
      ? `guard heartbeat is ${mins}m old but both site stamps are fresh - the guard is almost certainly alive and its heartbeat write is broken, so look at the heartbeat before looking for a dead guard`
      : `guard heartbeat is ${mins}m old and the site stamps are stale too - the guard has stopped passing`);
  }
} else if (hb && hb.missing) {
  failures.push('no heartbeat file with a last_pass on the heartbeat branch - the guard has never recorded a pass, or the branch was deleted');
}

console.log(`watchdog: ${lines.join(' | ') || 'nothing readable'}`);
if (failures.length) {
  for (const f of failures) console.log(`::error title=maelumatii watchdog::${f}`);
  console.log(`FAIL: ${failures.join(' ; ')}`);
  process.exit(1);
}
console.log('OK: both stamps and the heartbeat are inside their limits');
