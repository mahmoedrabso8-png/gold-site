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
  // with no token: the point of the heartbeat is that an outside process can see it.
  const d = await get('https://raw.githubusercontent.com/mahmoedrabso8-png/gold-site/heartbeat/heartbeat.json', { json: true });
  if (!d.last_pass) return { missing: true };
  const at = new Date(d.last_pass);
  if (Number.isNaN(at.getTime())) return { missing: true };
  return { at, checks: d.checks || [] };
}

// THE CHANNEL, NOT THE DISPATCHER (Main, 1 Jan 2027). A poster can fire, succeed and post nothing;
// only the channel can say a card exists. Once a day, after the last slot's grace has passed, this
// asks the channel itself whether every slot due today is actually there, by message id and time.
// It runs on every pass after that hour and alarms only once the day is over, so a starved cron
// delays the answer instead of skipping it.
const GOLD_SLOTS = ['02:00', '06:00', '10:00', '14:00', '18:00', '22:00']; // telegram.mjs SLOTS
const GOLD_MARK = 'أسعار الذهب';
async function goldChannel(nowMs) {
  const nowD = new Date(nowMs);
  const lastSlotMin = (() => { const [h, m] = GOLD_SLOTS[GOLD_SLOTS.length - 1].split(':').map(Number); return h * 60 + m; })();
  const nowMin = nowD.getUTCHours() * 60 + nowD.getUTCMinutes();
  if (nowMin < lastSlotMin + 90) return { skipped: `before ${GOLD_SLOTS[GOLD_SLOTS.length - 1]}Z + 90m` };
  const html = await get('https://t.me/s/emaratijob');
  const chunks = html.split('data-post="emaratijob/').slice(1);
  const msgs = [];
  for (const c of chunks) {
    const id = (c.match(/^(\d+)/) || [])[1];
    const t = (c.match(/<time[^>]*datetime="([^"]+)"/) || [])[1];
    if (!id || !t) continue;
    msgs.push({ id, at: new Date(t), gold: c.includes(GOLD_MARK) });
  }
  if (!msgs.length) throw new Error('the channel preview carried no messages');
  const oldest = new Date(Math.min(...msgs.map((m) => m.at.getTime())));
  const today = nowD.toISOString().slice(0, 10);
  const missing = [];
  const found = [];
  for (const slot of GOLD_SLOTS) {
    const [h, m] = slot.split(':').map(Number);
    const slotAt = new Date(`${today}T${slot}:00.000Z`);
    // Only judge slots the preview can still see: an early slot that scrolled off is not a miss.
    if (slotAt.getTime() < oldest.getTime() - 15 * 60000) continue;
    if (slotAt.getTime() + 90 * 60000 > nowMs) continue;
    const hit = msgs.find((x) => x.gold && Math.abs(x.at.getTime() - slotAt.getTime()) <= 90 * 60000);
    if (hit) found.push(`${slot}=${hit.id}`); else missing.push(slot);
  }
  return { found, missing, oldest: oldest.toISOString(), visible: msgs.length };
}

const now = process.env.WATCHDOG_NOW ? Date.parse(process.env.WATCHDOG_NOW) : Date.now();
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

let gold = null;
try { gold = await goldChannel(now); } catch (e) { failures.push(`gold channel unreadable: ${e.message}`); }
if (gold && !gold.skipped) {
  if (gold.missing.length) {
    failures.push(`gold channel is missing ${gold.missing.length} of today's slots (${gold.missing.join(', ')}) - found ${gold.found.join(', ') || 'none'} in a preview reaching back to ${gold.oldest}`);
  } else if (gold.found.length) {
    lines.push(`gold channel holds every slot it can see (${gold.found.join(', ')})`);
  }
}

console.log(`watchdog: ${lines.join(' | ') || 'nothing readable'}`);
if (failures.length) {
  for (const f of failures) console.log(`::error title=maelumatii watchdog::${f}`);
  console.log(`FAIL: ${failures.join(' ; ')}`);
  process.exit(1);
}
console.log('OK: both stamps and the heartbeat are inside their limits');
