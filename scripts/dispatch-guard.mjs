// dispatch-guard.mjs - the keeper's guard, run BY HAND from a session.
//
// This is not the copy on a clock. scripts/guard-ci.mjs, run by .github/workflows/guard.yml, is the one
// that fires on GitHub's schedule with no agent in the path. This file is the richer pass: it also
// checks served freshness for three sites, keeps the dispatch cap and the night tally, and holds the
// deals and price-card rules with their alarms. Committed here on 28 Dec (Main) so a rebuilt box does
// not lose the checks that catch what the CI guard does not.
//
// THE CADENCE IS A FRESHNESS CONTROL, NOT A POLLING INTERVAL (Main, 28 Dec 2026). Measured that day over
// the last ten scheduled runs of every workflow with a cron: the three with the smallest offset between
// declared and delivered time - gulf-jobs refresh 20m, telegram 35m, mobiles refresh 54m - are exactly the
// three this guard dispatches. The ones it does not dispatch sit 2.8 to 6.6 hours off their declared time.
// So the 30-minute cadence sets a floor under every offset this guard covers: slow the wake down and every
// covered workflow degrades with it. Nobody should shorten it as a cost saving without knowing that.
//
// WHAT THIS GUARD PROMISES, AND WHAT IT DOES NOT (Main, 28 Dec 2026). Its latency is wake delivery, not
// the slot offset. A pass cannot run before a wake is delivered, and delivery has been measured late by
// minutes to over an hour on this platform: 7 minutes for one of the keeper's own wakes on 28 Dec, and
// 72 and 54 minutes for two of Main's scheduled wakes the same day. So the honest sentence is: if the
// poster's own run lands, the card is on time; if it does not, the card is as late as the wake. Never
// describe this as a card landing within minutes of its slot, and never shorten the grace or the lead to
// compensate for a late wake - that trades a real bound for a number that reads better.
// The evidence for that sentence is printed by scripts/slot-lateness.mjs, one line per card.
//
// WHAT IT NEEDS FROM THE MACHINE IT RUNS ON - it is not self-contained:
//   - Node 20 or newer.
//   - ./slot-tally.mjs beside it. It is imported, not optional, and it is committed here for the same reason.
//   - a GitHub token in /home/sandbox/.vault/github-repo-push-token-a29db9/password, read at import time.
//     The script throws before doing anything if that file is missing, which is deliberate: there is no
//     silent unauthenticated fallback, because the one time the public path ran it burned the reserve
//     that is needed the moment the token dies.
//   - state and logs in /home/sandbox/.state.
//   - local checkouts at /home/sandbox/gulf-jobs, /home/sandbox/maelumatii-mobiles and /home/sandbox/gold-site.
// Every one of those paths is a constant below. On another machine, edit them or set the files up at the
// same paths; nothing here discovers them.
//
// A READ THAT RACES A WRITER REPORTS THE PAST AS THE PRESENT (28 Dec 2026). The CI guard first read the
// deals queue from its own checkout and reported "the poster ran and declined" for a card that had just
// been posted: the poster's commit landed seconds after the checkout, so the guard saw the previous
// queue and called it the current one. Same family as the state-row bugs that morning - a status is not
// an outcome, and a file on disk is not the repo. Where a decision depends on what production just
// wrote, read it from the API at the moment of the decision (dealsPass here does, through gh() with
// readQueueViaGit() as the fallback), and treat any checkout as a remembered value.
//
// ---------------------------------------------------------------------------------------------
// Everything below is the file as it runs today.

// dispatch-guard.mjs — safety net for repos whose GitHub cron runs get dropped.
// Checks the served freshness of each site; if the served data is older than the allowed age,
// no run is queued or in progress, and we are under the 12-hour dispatch cap, it dispatches the
// refresh workflow once and records the run it created.
// Cap history, so the next person does not have to rediscover it:
// 2 -> 4 on 2026-12-12 03:41Z, when GitHub was delivering about 3 scheduled fires a day instead of the
// hourly cron and the guard had become the real hourly path rather than a patch on it.
// 4 -> 8 on 2026-12-12 08:40Z, the same day. A 2h threshold with a cap of 4 covers at most 8 hours of a
// 12h window; on a day when GitHub delivers zero scheduled fires (12 Dec: zero for refresh-jobs, zero
// for jobs-digest, zero for mobiles), the guard would run out mid-window and the digest would sit stale
// until the window rolled over. A cap that cannot cover the window is not a safety limit, it is the
// failure. Eight per 12h matches the job: one dispatch every ~2h plus slack. Still ~30 Actions minutes
// a day.
// Drop it back to 2 when either GitHub delivers every scheduled fire for a full day, or the Cloudflare
// Worker cron exists and this guard is a backstop rather than the scheduler.
//
// WHAT THE THRESHOLD ACTUALLY PROMISES (measured 13 Dec 2026, 24h window 12 Dec 04:26Z-13 Dec 04:26Z):
// not two hours. The jobs threshold is 2h, but the guard only looks every 30 minutes, and the refresh run
// itself takes a few minutes, so the worst case is the threshold plus the check interval plus the run.
// Over that window the longest gap between fresh digests was 2.63h (00:00Z-02:38Z), with 2.57h and 2.52h
// next; the rest of the day sat between 1.0h and 2.2h. So the real ceiling is about 2.6h and that is
// arithmetic, not drift. Describe it as "2h threshold, about 2.6h worst case" and never as a two-hour
// window: a tolerance described as tighter than it is invites someone to trust it at its worst moment.
// Main's decision, 13 Dec: keep the 2h threshold rather than dropping to 1.5h. Job listings do not need
// two-hour freshness, and the extra dispatches would spend cap headroom (already 6 of 8 in one 12h
// window for jobs) to buy a promise nobody needs.
//
// Usage: node /home/sandbox/dispatch-guard.mjs [--dry]
// State: /home/sandbox/.state/dispatch-guard.json   Log: /home/sandbox/.state/dispatch-guard.log
//
// WHAT DECIDES FRESHNESS (learned the hard way, 14 Dec 2026): never re-derive the rule here. For the
// mobiles repo this guard materialises the files scripts/stale-check.mjs reads from origin/main into a
// scratch directory and runs that script, so it obeys the same line the workflow's Collect step obeys,
// including changes neither of us has thought of yet. Two wrong versions came before it: the page stamp
// (tracks the backbone collection, not the stores) and the newest fetchedAt in data/raw (one fresh
// Egyptian file hid five stale Gulf stores, fixed in the workflow on 13 Dec as c9993ca).
//
// AND: a local checkout is a remembered state of the repo, not the repo. Anything that decides what
// production does has to be read from origin/main at the moment of the decision, or executed from it.
// The same family as a workflow id taken from a note instead of resolved from the live list: both are
// a remembered value standing in for a reading, and both fail in the direction of looking successful.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { tallyDay, formatLines } from "./slot-tally.mjs";
import { earlyWindowAction, EARLY_LEAD_MIN, CAP_NEAR_MARGIN } from "./early-window.mjs";
import { authAlarmStep } from "./auth-alarm.mjs";
import { qualityVerdict } from "./quality-alarm.mjs";
import { ledgerStart, ledgerFinish } from "./slot-ledger.mjs";

const DRY = process.argv.includes("--dry");
const STATE_DIR = "/home/sandbox/.state";
const STATE = path.join(STATE_DIR, "dispatch-guard.json");
const LOG = path.join(STATE_DIR, "dispatch-guard.log");
const PASS_LOG = path.join(STATE_DIR, "guard-passes.jsonl");
// One line per target per pass (Main, 28 Dec). Without it a workflow sitting stale through three passes
// while the guard dispatches nothing is indistinguishable from a quiet night: the dispatch log records
// only the passes that acted, so staleness had to be inferred from dispatch spacing. Kept seven days.
// The event log is written by two dozen places and trimmed by the same call, so a change to the append cannot
// leave the trim behind (Main, 29 Dec 2026). Seven days, matching the pass log and the state counters.
const LOG_KEEP_MS = 7 * 24 * 36e5;
function trimEventLog() {
  try {
    const rows = fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean);
    const cut = Date.now() - LOG_KEEP_MS;
    let oldest = Infinity;
    try { oldest = Date.parse(JSON.parse(rows[0]).ts); } catch { oldest = 0; }
    if (!(oldest < cut)) return;
    const kept = rows.filter((l) => {
      try { return Date.parse(JSON.parse(l).ts) >= cut; } catch { return true; }
    });
    fs.writeFileSync(LOG, kept.join("\n") + "\n");
  } catch { /* a log that cannot be trimmed must not stop the pass */ }
}
function logRow(obj) {
  try { fs.appendFileSync(LOG, JSON.stringify(obj) + "\n"); } catch { return; }
  trimEventLog();
}

function logPasses(records) {
  const ts = new Date().toISOString();
  const lines = records.map((r) =>
    JSON.stringify({
      ts,
      target: r.check || r.repo,
      stamp: r.served || r.slotAt || r.cardId || r.slot || null,
      ageH: r.ageH === undefined ? null : r.ageH,
      action: r.action || null,
      run: r.run || null,
    })
  );
  try {
    fs.appendFileSync(PASS_LOG, lines.join("\n") + "\n");
    const raw = fs.readFileSync(PASS_LOG, "utf8").split("\n").filter(Boolean);
    const cut = Date.now() - 7 * 24 * 36e5;
    let oldest = Infinity;
    try { oldest = Date.parse(JSON.parse(raw[0]).ts); } catch {}
    if (oldest < cut) {
      const kept = raw.filter((l) => {
        try { return Date.parse(JSON.parse(l).ts) >= cut; } catch { return false; }
      });
      fs.writeFileSync(PASS_LOG, kept.join("\n") + "\n");
    }
  } catch (e) {
    console.log(`pass log write failed: ${e.message}`);
  }
}
// Heartbeat: a one-file branch in gold-site, rewritten on every pass. Nothing watched the guard
// before this (Main, 1 Jan 2027): a guard that had died and a guard with nothing to do looked
// identical. The watchdog workflow in this repo reads "last_pass" and alarms when it is older than
// twice the pass interval, and its message says whether the site stamps are fresh, because
// "site fresh, heartbeat old" means the heartbeat write broke, not that the guard died.
//
// It is a branch and not an issue because the push token carries contents:write and nothing else -
// an issue PATCH answers 403 "Resource not accessible by personal access token". The branch is not
// main, so it deploys nothing, and it is rewritten in place rather than appended, so it does not
// grow a history of 48 commits a day.
const HEARTBEAT_REPO = "mahmoedrabso8-png/gold-site";
const HEARTBEAT_BRANCH = "heartbeat";
const HEARTBEAT_PATH = "heartbeat.json";
async function writeHeartbeat(records) {
  try {
    const url = `https://api.github.com/repos/${HEARTBEAT_REPO}/contents/${HEARTBEAT_PATH}`;
    const cur = await gh(`${url}?ref=${HEARTBEAT_BRANCH}`, { headers: UA });
    const sha = cur.status === 200 && cur.body && cur.body.sha ? cur.body.sha : null;
    if (!sha) {
      // The contents API writes a file on a branch that already exists; it cannot create one. Make
      // the branch off main once, then the rewrite below keeps it to a single commit.
      const head = await gh(`https://api.github.com/repos/${HEARTBEAT_REPO}/git/ref/heads/main`, { headers: UA });
      const base = head.status === 200 && head.body && head.body.object ? head.body.object.sha : null;
      if (base) {
        const made = await gh(`https://api.github.com/repos/${HEARTBEAT_REPO}/git/refs`, {
          method: "POST", headers: UA,
          body: JSON.stringify({ ref: `refs/heads/${HEARTBEAT_BRANCH}`, sha: base }),
        });
        if (made.status >= 300 && made.status !== 422) console.log(`heartbeat branch create failed: HTTP ${made.status} ${JSON.stringify(made.body).slice(0, 140)}`);
      }
    }
    const content = Buffer.from(JSON.stringify({
      last_pass: new Date().toISOString(),
      checks: records.map((x) => `${x.check || x.repo}:${x.action || "-"}`),
      note: "Written by the guard on every pass. A watchdog workflow reads last_pass and alarms when it stops moving. Do not edit.",
    }, null, 1) + "\n").toString("base64");
    const put = await gh(url, {
      method: "PUT", headers: UA,
      body: JSON.stringify({ message: `heartbeat ${new Date().toISOString()}`, content, branch: HEARTBEAT_BRANCH, ...(sha ? { sha } : {}) }),
    });
    if (put.status >= 300) console.log(`heartbeat write failed: HTTP ${put.status} ${JSON.stringify(put.body).slice(0, 160)}`);
  } catch (e) {
    // A heartbeat that cannot be written must not stop the pass - it must be visible in the log.
    console.log(`heartbeat write failed: ${e.message}`);
  }
}

const TOKEN = fs.readFileSync("/home/sandbox/.vault/github-repo-push-token-a29db9/password", "utf8").trim();
const UA = { "user-agent": "instinct-dispatch-guard/1.0", authorization: `Bearer ${TOKEN}`, accept: "application/vnd.github+json" };

const REPOS = [
  {
    key: "mobiles",
    repo: "mahmoedrabso8-png/maelumatii-mobiles",
    workflow: 433718380,
    // Six, and it stays six (Main, 21 Dec, after the eight-hour proposal was tested and rejected). The
    // live line is scripts/stale-check.mjs line 18 `const HOURS = 6;` in the mobiles repo, which this
    // guard runs and obeys; maxAgeH is only the fallback for the case where that script cannot run, so
    // it is kept equal to it rather than left different. The extra dispatches at 6.1-6.6h are the
    // safety net on days the 3-hourly cron drops, which is the case that matters - they are the system
    // working, not a defect. Report only if a store passes eight hours with no dispatch at all, or if
    // the cron drops and nothing backstops it.
    maxAgeH: 6,
    source: { url: "https://mobiles.maelumatii.com/", kind: "mobiles" },
  },
  {
    key: "jobs",
    repo: "mahmoedrabso8-png/gulf-jobs",
    workflow: 433520173,
    // Main, 1 Jan 2027 20:39: the served stamp is the deploy, and it is what readers get. 90 minutes,
    // not 2 hours: a refresh lands 10-15 minutes after its fire and GitHub's own scheduling can be 20
    // minutes late, so anything tighter dispatches on ordinary lateness.
    maxAgeH: 1.5,
    source: { url: "https://jobs.maelumatii.com/digest.json", kind: "digest" },
  },
  // RETIRED 24 Dec 2026 (Main, 04:33): uaejobs.maelumatii.com now 301s every path to
  // jobs.maelumatii.com - / and /country/* to /country/uae, /sitemap.xml and /robots.txt to the
  // jobs equivalents. That is a host-level Cloudflare redirect, not a page-level one, so this check
  // could only ever report "no build meta on the page" (it follows the 301 and reads the hub).
  // Last real reading was 2026-12-21T22:15:14Z with a served stamp, so the redirect began around
  // 22 Dec. Treated as the owner's own consolidation until he says otherwise; if it turns out not
  // to be his, this timestamp is the only starting point we have and this block should come back.
  // Restore: put this object back in SURFACES.
  // {
  //   key: "uaejobs",
  //   repo: "mahmoedrabso8-png/uae-jobs-site",
  //   workflow: 456214028,
  //   maxAgeH: 4,
  //   source: { url: "https://uaejobs.maelumatii.com/", kind: "buildrun", repo: "mahmoedrabso8-png/uae-jobs-site" },
  // },
];

const CAP_PER_12H = 8;
const BLOCKED = path.join(STATE_DIR, "dispatch-blocked.json");
const ALERT = path.join(STATE_DIR, "cap-alert.json");
// Main, 26 Dec: a stale site is not the same fault as a stale build. gulf-jobs publishes only inside
// refresh.yml (`wrangler pages deploy`), so the domain can sit on an old deployment while the repo is
// building fine. Dispatching refresh again in that state fixes nothing and eats the cap, so the guard
// compares the repo's own docs/digest.json against the served one first and records the difference
// instead of firing.
const DEPLOY_STALE = path.join(STATE_DIR, "deploy-stale.json");
const JOBS_REPO_DIR = "/home/sandbox/gulf-jobs";

function repoDigestStamp() {
  try {
    execFileSync("git", ["-C", JOBS_REPO_DIR, "fetch", "-q", "origin", "main"], { timeout: 60000, stdio: "ignore" });
    const raw = execFileSync("git", ["-C", JOBS_REPO_DIR, "show", "origin/main:docs/digest.json"], { timeout: 60000, encoding: "utf8" });
    const d = JSON.parse(raw);
    return d.generated_at ? new Date(d.generated_at).toISOString() : null;
  } catch {
    return null;
  }
}

// WHAT IS DEPLOYED (Main, 29 Dec 2026). A cached object is not a build, so deploy-stale may never be
// inferred from the edge copy of digest.json. The one uncached statement of what is live is the page itself:
// /en/uae/ is served must-revalidate and carries "This page was built on 29 December 2026 at 10:04" from the
// build that produced it. If that cannot be read, the guard says so and claims nothing.
const BUILD_LINE = /This page was built on (\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4}) at (\d{2}):(\d{2})/;
const MONTH_NUM = { January: '01', February: '02', March: '03', April: '04', May: '05', June: '06', July: '07', August: '08', September: '09', October: '10', November: '11', December: '12' };
async function deployedBuildStamp() {
  try {
    const res = await fetchWithRetry("https://jobs.maelumatii.com/en/uae/", { headers: { "user-agent": "Mozilla/5.0" } });
    if (!res.ok) return { error: `en/uae/ -> ${res.status}` };
    const m = (await res.text()).match(BUILD_LINE);
    if (!m) return { error: "no build line on the page" };
    const iso = `${m[3]}-${MONTH_NUM[m[2]]}-${m[1].padStart(2, '0')}T${m[4]}:${m[5]}:00+02:00`;
    return { stamp: new Date(iso).toISOString() };
  } catch (e) { return { error: e.message }; }
}

function readDeployStale() {
  try { return JSON.parse(fs.readFileSync(DEPLOY_STALE, "utf8")); } catch { return {}; }
}

function readAlerts() {
  try { return JSON.parse(fs.readFileSync(ALERT, "utf8")); } catch { return {}; }
}
function clearAlert(key) {
  const a = readAlerts();
  if (!(key in a)) return;
  delete a[key];
  fs.writeFileSync(ALERT, JSON.stringify(a, null, 1));
}

// Workflows that hold the same concurrency group as the refresh workflow. A dispatch into a group
// that already has a run in progress or pending does not wait its turn: GitHub cancels the older
// pending run the moment a newer one enters the group, so the dispatch is wasted and the surface
// stays stale. On 17 Dec world-index held gulf-jobs-main-writes for over two hours, three refresh
// dispatches in a row were cancelled as "previously pending", the digest sat stale and the cap
// filled for nothing. So the lock is read before every dispatch, and a held pass dispatches nothing.
const SHARED_LOCK_WORKFLOWS = { jobs: ["refresh.yml", "world.yml"] };

// One place for the lock read, so the early-window decision and the dispatch path cannot disagree
// about what "busy" means.
async function lockHeld(r) {
  const peers = SHARED_LOCK_WORKFLOWS[r.key] || [];
  const held = [];
  for (const wf of peers) {
    try {
      const rr = await gh(`https://api.github.com/repos/${r.repo}/actions/workflows/${wf}/runs?per_page=10`);
      for (const x of rr.body?.workflow_runs || []) {
        if (["in_progress", "queued", "pending", "waiting", "requested"].includes(x.status)) {
          held.push(`${wf} #${x.run_number}:${x.status}`);
        }
      }
    } catch (e) {
      held.push(`${wf}: unreadable (${e.message})`);
    }
  }
  return held;
}

fs.mkdirSync(STATE_DIR, { recursive: true });
const state = (() => {
  try {
    return JSON.parse(fs.readFileSync(STATE, "utf8"));
  } catch {
    return { dispatches: [] };
  }
})();
// Main, 31 Dec 2026: the cap counters live in scratch, so a rebuilt environment starts from zero.
// That is a behaviour change, not a fault, and it must read as one in the log rather than as a spike
// of dispatches nobody can explain. The line prints on the passes before the file exists again.
if (!fs.existsSync(STATE)) {
  console.log(`ATTENTION: cap state missing - ${STATE} does not exist, so the 12h dispatch counters start from zero and a spike in dispatches after a rebuild is expected, not a bug`);
}

// The mobiles decision is the workflow's own, and the workflow's own is now scripts/stale-check.mjs:
// the OLDEST published store decides, and a store we tried and failed to refresh counts from its
// attempt rather than its old data. Two wrong versions of this existed before today, both of which
// dispatched runs whose Collect step skipped:
//   - the page stamp (tracks the backbone collection, not the stores), which cost two dispatches on
//     14 Dec while sa and ae were minutes old;
//   - the newest fetchedAt in data/raw, which is the 13 Dec bug one fresh Egyptian file hid five
//     stale Gulf stores behind, and which was fixed in the workflow on 13 Dec (c9993ca).
// Do not re-derive the rule here. Materialise exactly the files the script reads from origin/main
// into a scratch directory and run the script, so the guard obeys the same line the Collect step
// obeys, including any change made to it later.
const MOBILES_DIR = "/home/sandbox/maelumatii-mobiles";
const STALE_CHECK_FILES = [
  "scripts/stale-check.mjs",
  "data/raw/jumia.json",
  "data/raw/raya.json",
  "data/raw/almanea_sa.json",
  "data/raw/extra_sa.json",
  "data/raw/apple_ae.json",
  "data/raw/samsung_sa.json",
  "data/raw/samsung_ae.json",
  "data/almanea-status.json",
  "data/extra-status.json",
  "data/apple-status.json",
  "data/samsung-status.json",
];
function mobilesStaleCheck() {
  const dir = "/tmp/mob-stale-check";
  fs.rmSync(dir, { recursive: true, force: true });
  execFileSync("git", ["-C", MOBILES_DIR, "fetch", "-q", "origin", "main"], { timeout: 60000 });
  for (const f of STALE_CHECK_FILES) {
    let buf;
    try {
      buf = execFileSync("git", ["-C", MOBILES_DIR, "show", `origin/main:${f}`], { maxBuffer: 64 * 1024 * 1024 });
    } catch {
      continue; // a file that does not exist is the script's own "no data for this store" case
    }
    const dest = path.join(dir, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
  }
  const out = execFileSync("node", ["scripts/stale-check.mjs"], { cwd: dir, encoding: "utf8", timeout: 60000 });
  const oldest = (out.match(/^oldest=(.+)$/m) || [])[1] || null;
  const skip = (out.match(/^skip=(\w+)$/m) || [])[1] === "true";
  const hours = oldest ? Number((oldest.match(/([\d.]+)h/) || [])[1]) : NaN;
  return { oldest, skip, hours, raw: out.trim().replace(/\n/g, " | ") };
}

// A fetch that fails once must not cost a dispatch. Main, 29 Dec 2026: the 22:00 pass errored with
// "fetch failed" before it could dispatch anything, the site was never down (digest.json answered in
// 0.13s a minute later), and the jobs line sat past its threshold until the guard happened to be run
// again by hand. So: retry inside the same pass, and when every attempt fails record a FETCH FAILURE
// rather than a guard error, because the two mean different things - a guard error reads as the guard
// being broken, and this is the guard working while the network was not.
async function fetchWithRetry(url, opts = {}, attempts = 3, backoffMs = 1500) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fetch(url, opts);
    } catch (e) {
      lastErr = e;
      if (i < attempts) await new Promise((r) => setTimeout(r, backoffMs * i));
    }
  }
  const err = new Error(`${url} unreachable after ${attempts} attempts: ${lastErr && lastErr.message}`);
  err.attempts = attempts;
  err.url = url;
  throw err;
}

async function servedTimestamp(src) {
  const res = await fetchWithRetry(src.url, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${src.url} -> ${res.status}`);
  const body = await res.text();
  if (src.kind === "digest") {
    const d = JSON.parse(body);
    if (!d.generated_at) throw new Error("digest.json has no generated_at");
    return new Date(d.generated_at).toISOString();
  }
  if (src.kind === "buildrun") {
    const b = body.match(/<meta name="build" content="(\d+)-/);
    if (!b) throw new Error("no build meta on the page");
    const run = await gh(`https://api.github.com/repos/${src.repo}/actions/runs/${b[1]}`);
    const created = run.body && run.body.created_at;
    if (!created) throw new Error(`run ${b[1]} unreadable`);
    return new Date(created).toISOString();
  }
  const m = body.match(/(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}) UTC/);
  if (!m) throw new Error("no 'YYYY-MM-DD HH:MM UTC' stamp on the mobiles page");
  return `${m[1]}T${m[2]}:${m[3]}:00.000Z`;
}

async function gh(url, opts = {}) {
  const res = await fetchWithRetry(url, { ...opts, headers: UA });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  return { status: res.status, body };
}

// ---- KSA deals poster ------------------------------------------------------
// The deals channel's promise is different from the sites': a card is only true until its own stated
// validity, so a card still queued when that validity passes is a promise already broken, not a job
// that ran late. Main, 19 Dec: the damage is that it would be invisible - the poster marks the card
// expired on its next run and nobody learns a reader was promised something we never sent. So this
// both dispatches the poster when a due card has no run behind it, and alarms when a card dies unposted.
//
// What this is worth: GitHub's cron is what failed at 20:07 Riyadh on 19 Dec, and this guard lives on
// the same scheduler. It buys redundancy (two crons missing on the same day is much less likely than
// one) and half an hour of cover. It is not independence, and nothing here should assume it is.
const DEALS = { repo: "mahmoedrabso8-png/gold-site", workflow: "ksa-deals.yml", file: "data/ksa-deals-queue.json" };
const DEALS_PRODUCER = "ksa-deals-daily.yml";
const DEALS_ALERT = path.join(STATE_DIR, "deals-alert.json");
const DEALS_STATE = path.join(STATE_DIR, "deals-guard.json");
const DEALS_BLIND = path.join(STATE_DIR, "deals-blind.json");
const DEALS_MISSED = path.join(STATE_DIR, "deals-owner-missed.json");
const DEALS_ACK = path.join(STATE_DIR, "deals-acknowledged.json");
const DEALS_DECLINED = path.join(STATE_DIR, "deals-declined.json");

// The queue as git has it. The repo is public, so this read needs no credential - which is the point:
// it is the fallback that keeps the promise check alive when the API answers 401. Main, 22 Dec: the
// guard was blind but not idle, and the log line has to say so.
function readQueueViaGit() {
  const dir = "/home/sandbox/gold-site";
  try {
    execFileSync("git", ["-C", dir, "fetch", "-q", "origin", "main"], { timeout: 60000, stdio: "ignore" });
    const raw = execFileSync("git", ["-C", dir, "show", `origin/main:${DEALS.file}`], { timeout: 60000, encoding: "utf8" });
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function dealsPass() {
  const rec = { check: "deals", repo: "gold-site", workflow: DEALS.workflow };
  try {
    const f = await gh(`https://api.github.com/repos/${DEALS.repo}/contents/${DEALS.file}?ref=main`);
    let q;
    if (f.status === 200) {
      q = JSON.parse(Buffer.from(f.body.content, "base64").toString("utf8"));
      // Readable again: say it once, the way the blindness was said once when it began.
      try {
        const was = JSON.parse(fs.readFileSync(DEALS_BLIND, "utf8"));
        fs.unlinkSync(DEALS_BLIND);
        console.log(`deals: queue readable again after being blind since ${was.since}`);
      } catch {}
    } else {
      // Blind fallback (Main, 22 Dec). A dead credential must not silence the check this guard exists
      // for. The queue also lives in git and a public repo needs no credential for that, so the promise
      // check still runs: a card past its validity while still queued is a real alarm however blind we
      // are, and that one still shouts. The blindness itself is announced once, then only logged every
      // pass - an alarm that repeats on a known condition teaches Main to ignore the one that matters.
      rec.blind = true;
      rec.blindReason = `api ${f.status}`;
      const prev = (() => { try { return JSON.parse(fs.readFileSync(DEALS_BLIND, "utf8")); } catch { return null; } })();
      const since = prev?.since || new Date().toISOString();
      fs.writeFileSync(DEALS_BLIND, JSON.stringify({ since, reason: rec.blindReason, lastPass: new Date().toISOString() }, null, 1));
      rec.blindSince = since;
      if (!prev) {
        console.log(`deals: queue unreadable, credential dead, blind since ${since} -- reading the git copy instead, which needs no credential`);
      }
      q = readQueueViaGit();
      rec.source = q ? "git" : "none";
      logRow({ ts: new Date().toISOString(), repo: "deals", action: "blind-pass", source: rec.source, since });
      if (!q) {
        rec.action = "error";
        rec.error = `queue unreadable (${f.status}) and the git copy failed too`;
        return rec;
      }
    }
    const now = Date.now();
    // Watching and dispatching are two jobs (Main, 22 Dec). The promise check reads the WHOLE queue:
    // any card that reaches its stated validity while still queued is a broken promise to a reader,
    // whoever produced it and whichever template it came from. Dispatch stays limited to the cards this
    // guard owns, because the growth agent's wake owns the T4 slots and the noon producer's wake owns the
    // T6 ones, and a second dispatcher on someone else's slot is how two of them compete.
    const all = q;
    // An unclaimed card type is how a gap is found on purpose rather than by a card going missing
    // (Main, 28 Dec). Every live template needs a rule that names it; a queued card whose template no
    // rule claims is reported here instead of sitting uncovered until someone notices a late post.
    // The day's cards have to exist at all (28 Dec). The producer's cron is declared for 02:20Z and its
    // scheduled runs land 08:52-09:55Z, six to seven hours late, every day this week; today's cards exist
    // only because someone dispatched it at 04:39Z. If it never runs, no card exists for the day, every
    // rule below reads "nothing due", and the first tip of the morning has nothing to post - the same
    // "no row at all" shape as the price card. So: after 09:00 Riyadh, a day with no cards at all is an
    // alarm, not a quiet pass.
    const riyadhDay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
    const riyadhHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hour12: false }).format(new Date()));
    const todays = all.filter((x) => String(x.send_at || "").slice(0, 10) === riyadhDay);
    if (riyadhHour >= 9 && !todays.length) {
      rec.producerMissing = `no card exists for the Riyadh day ${riyadhDay}, so the producer has not run`;
      rec.broken = [rec.producerMissing];
      if (!rec.action || rec.action === "ok") rec.action = "no-cards-for-today";
      logRow({ ts: new Date().toISOString(), repo: "deals", action: "no-cards-for-today", day: riyadhDay });
      // Dispatch the producer, once per Riyadh day (Main, 28 Dec). The alarm above stays: it is what tells
      // us the producer failed after we dispatched it, and a silent successful dispatch would be the same
      // blindness one layer down. The latch keys on the DAY, not on the run - two dispatches inside one
      // Riyadh day would regenerate cards the poster may already have sent, and a day rolling over at
      // 00:00 Riyadh is a new day by design, not a loop.
      const pkey = `producer:${riyadhDay}`;
      const pstate = (() => { try { return JSON.parse(fs.readFileSync(DEALS_STATE, "utf8")); } catch { return {}; } })();
      const pat = (pstate.attempts || {})[pkey];
      if (pat) {
        rec.producerAttempt = `dispatched at ${pat.at}${pat.run ? ` (run ${pat.run})` : " and no cards appeared"}; not retrying inside ${riyadhDay}`;
      } else if (DRY) {
        rec.producerAttempt = "would dispatch ksa-deals-daily";
      } else {
        const d = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS_PRODUCER}/dispatches`, {
          method: "POST",
          headers: { ...UA, "content-type": "application/json" },
          body: JSON.stringify({ ref: "main" }),
        });
        rec.producerDispatchStatus = d.status;
        const at = new Date().toISOString();
        const attempts = { ...(pstate.attempts || {}) };
        attempts[pkey] = { at, run: "", status: d.status };
        fs.writeFileSync(DEALS_STATE, JSON.stringify({ ...pstate, attempts }, null, 1));
        rec.producerAttempt = d.status === 204 ? `dispatched ksa-deals-daily at ${at}` : `dispatch failed http ${d.status}`;
        logRow({ ts: at, repo: "deals", action: "producer-dispatched", day: riyadhDay, status: d.status });
      }
    }
    const CLAIMED = new Set(["T4", "T5", "T6"]);
    const unclaimed = all.filter((x) => x.status === "queued" && !CLAIMED.has(x.template));
    if (unclaimed.length) {
      rec.unclaimed = unclaimed.map((x) => `${x.id} template ${x.template || "none"} has no rule that dispatches it`);
      rec.broken = rec.unclaimed;
      if (!rec.action || rec.action === "ok") rec.action = "unclaimed-card-type";
      logRow({ ts: new Date().toISOString(), repo: "deals", action: "unclaimed-card-type", cards: rec.unclaimed });
    }
    // T4 tips are ours too (Main, 28 Dec): a tip card's promise is a named hour and the poster's own
    // cron is provably unreliable - no run at 08:07 or 08:37 on 28 Dec, and 08:18, 14:50, 15:15, 20:04,
    // 20:34 the day before. An alarm that only says a card was missed is worth less than a dispatcher
    // that posts it, so ownership now reaches the T4 slots. The poster stays the authority on whether a
    // card may post (condition 2): if it runs and declines, that is an answer, not a retry.
    const mine = q.filter(
      (x) => x.produced_by === "noon-deals-produce" || x.template === "T6" || x.template === "T4"
    );
    rec.cards = all.length;
    rec.cardsOwned = mine.length;
    const unposted = all.filter(
      (x) =>
        (x.status === "queued" && Date.parse(x.expire_at) + 60000 < now) ||
        (x.status === "expired" && !x.sent_at && Date.parse(x.expire_at) > now - 24 * 36e5)
    );
    // A lost card can be acknowledged (Main, 25 Dec): the card stays lost, but it stops parking the
    // rest of this pass. Acknowledgement is by card id in deals-acknowledged.json, and it never
    // pretends the card was sent.
    const ack = (() => { try { return JSON.parse(fs.readFileSync(DEALS_ACK, "utf8")) || {}; } catch { return {}; } })();
    const acked = unposted.filter((x) => ack[x.id]);
    const fresh = unposted.filter((x) => !ack[x.id]);
    if (acked.length) rec.acknowledged = acked.map((x) => `${x.id} validity ${x.expire_at} lost, acknowledged`);
    if (fresh.length) {
      // Report and continue (Main, 25 Dec): one unacknowledged card must not blind the pass for
      // everything behind it. The alarm is kept - only the early return is gone, because a silent
      // pass reads as idleness and hides every branch after this one.
      rec.promiseBroken = fresh.map((x) => `${x.id} validity ${x.expire_at} passed unsent`);
      rec.broken = rec.promiseBroken;
      if (!rec.action || rec.action === "ok") rec.action = "promise-broken";
      logRow({ ts: new Date().toISOString(), repo: "deals", action: "promise-broken", broken: rec.promiseBroken });
      fs.writeFileSync(DEALS_ALERT, JSON.stringify({ ts: new Date().toISOString(), broken: rec.promiseBroken }, null, 1));
    } else {
      // Nothing unacknowledged is broken: the alert file is cleared here, so its presence always
      // means an unacknowledged broken promise rather than "something happened once".
      try { fs.unlinkSync(DEALS_ALERT); } catch {}
    }
    // Grace window, Main 20 Dec: the poster's own crons run at :07 and :37, so a card due at :00 is
    // the poster's job, not ours. Without grace this guard won every slot by two minutes on a healthy
    // day (14:02Z on 20 Dec), which turns the backstop into the primary and makes the dispatch count
    // meaningless: every dispatch would be ours. Ten minutes clears the :07 cron with room for
    // GitHub's own start delay while leaving a same-day card (validity 23:59Z) ten hours of margin.
    // Main, 2 Jan 2027: the poster's own cron has not fired at :07 or :37 since 18 Dec - 41 scheduled runs
    // in the record, two of them in the 08:00 hour and none since - so the ten minutes were spent waiting
    // for something that does not arrive. On the slot-anchored pass the guard IS the primary: a card due at
    // its slot is dispatched at its slot. The thirty-minute pass keeps the ten-minute grace, so it stays a
    // second net rather than a second primary. The grace itself is unchanged for every other caller.
    const SLOT_PRIMARY = process.env.SLOT_PRIMARY === "1";
    const DEALS_GRACE_MS = SLOT_PRIMARY ? 0 : 10 * 60e3;
    const dueAll = all.filter(
      (x) => x.status === "queued" && Date.parse(x.send_at) + DEALS_GRACE_MS <= now && Date.parse(x.expire_at) > now
    );
    // A card whose slot its owner's wake missed is an alarm, not a dispatch. The guard does not quietly
    // fill another producer's gap; Main decides (22 Dec).
    const notMine = dueAll.filter((x) => !mine.includes(x));
    if (notMine.length) {
      // Latched by card id (Main's rule about alarms that repeat on a known condition): the first pass
      // that sees a card due and unsent alarms, and the same card stays quiet while it waits - one card
      // due for 30 hours must not be 60 alarms. A different card entering the state alarms again, and so
      // does the card finally expiring unsent, which is the promise-broken path above.
      const seen = (() => { try { return JSON.parse(fs.readFileSync(DEALS_MISSED, "utf8")); } catch { return { ids: [] }; } })();
      const fresh = notMine.filter((x) => !seen.ids.includes(x.id));
      seen.ids = [...new Set([...(seen.ids || []), ...notMine.map((x) => x.id)])];
      fs.writeFileSync(DEALS_MISSED, JSON.stringify(seen, null, 1));
      rec.action = fresh.length ? "owner-missed" : "owner-missed-known";
      rec.broken = notMine.map((x) => `${x.id} due ${x.send_at}, still queued, producer ${x.produced_by || "?"} owns this slot`);
      logRow({ ts: new Date().toISOString(), repo: "deals", action: rec.action, broken: rec.broken });
      if (fresh.length) {
        fs.writeFileSync(DEALS_ALERT, JSON.stringify({ ts: new Date().toISOString(), action: "owner-missed", broken: rec.broken }, null, 1));
      }
      return rec;
    }
    const due = dueAll.filter((x) => mine.includes(x));
    if (!due.length) {
      // Say when a card is inside its grace, so a quiet pass is explained rather than mysterious.
      const waiting = mine.filter(
        (x) => x.status === "queued" && Date.parse(x.send_at) <= now && Date.parse(x.send_at) + DEALS_GRACE_MS > now
      );
      rec.action = waiting.length ? "skip-grace" : "skip-idle";
      if (waiting.length) {
        rec.grace = waiting.map((x) => `${x.id} own cron due, ours at ${new Date(Date.parse(x.send_at) + DEALS_GRACE_MS).toISOString()}`);
        // Log it, so the count Main asked for is recoverable from the log rather than a memory of a pass.
        logRow({ ts: new Date().toISOString(), repo: "deals", action: "skip-grace", grace: rec.grace });
      }
      return rec;
    }
    rec.due = due.map((x) => `${x.id} send ${x.send_at}`);
    const runs = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/runs?per_page=10`);
    const list = runs.body?.workflow_runs || [];
    const liveRun = list.filter((x) => x.status === "queued" || x.status === "in_progress");
    if (liveRun.length) {
      rec.action = "skip-busy";
      rec.live = liveRun.map((x) => `#${x.run_number}:${x.status}`);
      return rec;
    }
    const since = Math.min(...due.map((x) => Date.parse(x.send_at)));
    // A run existing for the slot is not coverage (Main, 28 Dec: the same mistake as counting a green
    // run as a post). The earlier test took any run created since the slot, so a failed run, or one
    // that ran and deferred, silenced the guard for that card. Let the queue decide instead: a card
    // still queued after a run for its slot was not sent.
    const ranForSlot = list.some((x) => new Date(x.created_at).getTime() >= since - 5 * 60000);
    if (ranForSlot) {
      const f2 = await gh(`https://api.github.com/repos/${DEALS.repo}/contents/${DEALS.file}?ref=main`);
      let q2 = null;
      if (f2.status === 200) { try { q2 = JSON.parse(Buffer.from(f2.body.content, "base64").toString("utf8")); } catch {} }
      if (!q2) q2 = readQueueViaGit();
      if (!q2) {
        rec.action = "skip-unreadable-queue";
        rec.note = "a run exists for the slot and the queue could not be re-read, so this pass will not guess";
        return rec;
      }
      const stillQueued = due.filter((x) => ((q2.find((y) => y.id === x.id) || {}).status) === "queued");
      if (!stillQueued.length) {
        rec.action = "skip-posted";
        rec.note = "a run for the slot sent it; the queue row is no longer queued";
        logRow({ ts: new Date().toISOString(), repo: "deals", action: rec.action, cards: due.map((x) => x.id) });
        return rec;
      }
      rec.note = `a run exists for the slot but did not send ${stillQueued.map((x) => x.id).join(", ")}`;
    }
    const dst = (() => { try { return JSON.parse(fs.readFileSync(DEALS_STATE, "utf8")); } catch { return {}; } })();
    // The poster stays the authority on whether a card may post (Main, 28 Dec, condition 2). If a run
    // started after our dispatch for this card and the row is still queued, the poster looked and said
    // no. Dispatching again every pass would be the guard overruling the poster and hammering the
    // workflow, so say it once by card id and stop asking. This is also what keeps a declined card from
    // turning the guard into a loop.
    const attempts = dst.attempts || {};
    const declined = due.filter((x) => {
      const at = attempts[x.id];
      if (!at) return false;
      return list.some((r) => new Date(r.created_at).getTime() > Date.parse(at));
    });
    if (declined.length) {
      const seenDeclined = (() => { try { return JSON.parse(fs.readFileSync(DEALS_DECLINED, "utf8")); } catch { return { ids: [] }; } })();
      const freshDeclined = declined.filter((x) => !(seenDeclined.ids || []).includes(x.id));
      seenDeclined.ids = [...new Set([...(seenDeclined.ids || []), ...declined.map((x) => x.id)])];
      fs.writeFileSync(DEALS_DECLINED, JSON.stringify(seenDeclined, null, 1));
      rec.declined = declined.map((x) => `${x.id} dispatched ${attempts[x.id]}, poster ran and left it queued`);
      if (freshDeclined.length) {
        rec.action = "poster-declined";
        logRow({ ts: new Date().toISOString(), repo: "deals", action: "poster-declined", cards: freshDeclined.map((x) => x.id) });
        fs.writeFileSync(DEALS_ALERT, JSON.stringify({ ts: new Date().toISOString(), action: "poster-declined", cards: rec.declined }, null, 1));
        return rec;
      }
      rec.action = "poster-declined-known";
      return rec;
    }
    if (dst.lastDispatchAt && Date.now() - Date.parse(dst.lastDispatchAt) < 15 * 60000) {
      rec.action = "skip-recent";
      rec.note = `dispatched at ${dst.lastDispatchAt}`;
      return rec;
    }
    if (DRY) {
      rec.action = "would-dispatch";
      return rec;
    }
    const d = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/dispatches`, {
      method: "POST",
      headers: { ...UA, "content-type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    });
    rec.action = d.status === 204 ? "dispatched" : "dispatch-failed";
    rec.dispatchStatus = d.status;
    const dispatchedAt = new Date().toISOString();
    const nextAttempts = { ...(dst.attempts || {}) };
    for (const x of due) nextAttempts[x.id] = dispatchedAt;
    fs.writeFileSync(DEALS_STATE, JSON.stringify({ lastDispatchAt: dispatchedAt, due: rec.due, attempts: nextAttempts }, null, 1));
    logRow({ ts: new Date().toISOString(), repo: "deals", action: rec.action, due: rec.due, status: d.status });
    return rec;
  } catch (e) {
    rec.action = "error";
    rec.error = e.message;
    return rec;
  }
}

// ---- Lead pass: dispatch each slot ahead of it, hold inside the workflow -----
// Main, 2 Jan 2027. Today the deals pass dispatched at, or after, the slot: the 19:00 Riyadh card went out
// 7m58s late because nothing was aimed at the slot and this pass happened to arrive and find it. The one
// punctual card of the day was the noon one, written at 13:59:48 and dispatched at 13:58:59 - dispatched
// BEFORE its slot. So the lead pass is that shape, generalised: wake a little before each slot, dispatch,
// and let the workflow hold to the slot second and re-read there.
//
// Slots are constants, not rows. Price rows are written by the poster itself at the moment it posts, so a
// dispatcher that looked for due rows could never see the 10:00Z slot (Main, 2 Jan, from growth's read of
// the queue). The queue's job here is identity and idempotence for the rows that do exist before their
// slot - the two tips and the noon card - and nothing at all for the price card, which has no hash before
// it posts. The latch therefore keys on (card id, text_sha256) where a row exists and on (slot, day) for
// the price slot; that asymmetry is deliberate and visible, not an oversight.
//
// The window is [now, now+18min] and it is one-sided on purpose: a row whose slot has just passed is NOT
// due here. If both lead fires land late, this pass declines the card and the slot-anchored pass serves it
// from behind (SLOT_PRIMARY, grace 0). Do not widen the window to cover that case - a second dispatch
// inside a held run is the one thing this design must not produce.
const LEAD_SLOTS = ["08:00", "10:00", "14:00", "16:00"]; // UTC, = 11:00, 13:00, 17:00, 19:00 Riyadh
// 20, not 18, because the first fire is aimed at slot-18: the window edge and the fire time would be the
// same number, and "now" is read a second or two before the scheduled instant, so an 18-minute window
// would read too-early on its own first shot every time (Main, 2 Jan 2027). The two minutes are margin
// between the edge and the aim, nothing else.
const LEAD_WINDOW_MIN = 20;
// 17:00 Riyadh (14:00Z) is EXCLUDED ON PURPOSE AND TEMPORARILY: growth's noon one-shot still dispatches
// that slot, and a held run owns ksa-deals.yml from dispatch to post, so two dispatchers on one slot is
// how a card goes missing. Remove "14:00" from this set - and nothing else - the day Main retires growth's
// noon one-shot. If you are reading this in a month and 14:00 is still here, that retirement is the
// question to ask, not whether the constant is wrong.
const LEAD_OFF = new Set(["14:00"]);
const LEAD_STATE_KEY = "lead";

export function leadDecision({ slot, slotMs, now, rows, runs, latch, off }) {
  const key = slot === "10:00" ? `price:${new Date(slotMs).toISOString().slice(0, 10)}:10:00Z` : null;
  if (off) return { action: "lead-slot-held-other", note: `${slot}Z is dispatched by growth's noon one-shot until Main retires it` };
  if (slotMs < now) return { action: "lead-slot-passed", note: `slot ${slot}Z passed ${Math.round((now - slotMs) / 1000)}s ago: the slot pass serves it from behind` };
  if (slotMs - now > LEAD_WINDOW_MIN * 60000) return { action: "lead-too-early", note: `${Math.round((slotMs - now) / 60000)} min of lead, outside the ${LEAD_WINDOW_MIN}-minute window` };
  let row = null;
  let k = key;
  if (!k) {
    row = (rows || []).find((x) => Number.isFinite(Date.parse(x.send_at)) && Date.parse(x.send_at) === slotMs) || null;
    if (!row) return { action: "lead-no-row", note: `no row carries send_at ${new Date(slotMs).toISOString()}: nothing to identify, so nothing is dispatched` };
    if (row.status !== "queued") return { action: "lead-not-queued", row: row.id, note: `${row.id} is ${row.status}, not queued` };
    if (!row.text_sha256) return { action: "lead-unapproved", row: row.id, note: `${row.id} is queued with no text_sha256, which is not an approval` };
    k = `${row.id}:${row.text_sha256}`;
  }
  const seen = (latch || {})[k];
  if (seen && seen.failed) return { action: "lead-input-failed", key: k, row: row && row.id, note: `a run against this same input failed (#${seen.failed.run} at ${seen.failed.at}); not dispatching it again until the input changes` };
  if (seen) return { action: "lead-already", key: k, row: row && row.id, note: `already dispatched for this input at ${seen.at}` };
  const live = (runs || []).filter((x) => x.status === "queued" || x.status === "in_progress");
  if (live.length) return { action: "lead-busy", key: k, row: row && row.id, note: `poster busy: ${live.map((x) => "#" + x.run_number + ":" + x.status).join(", ")}` };
  const covered = (runs || []).find((x) => new Date(x.created_at).getTime() >= slotMs - 30 * 60000);
  if (covered) return { action: "lead-covered", key: k, row: row && row.id, note: `#${covered.run_number} was created at ${covered.created_at}, already inside this slot's lead` };
  return { action: "lead-dispatch", key: k, row: row && row.id, slot };
}

async function leadPass() {
  const rec = { check: "leadPass", repo: DEALS.repo, workflow: DEALS.workflow, slots: [] };
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  // LEAD_DRY_ALL is the pre-flight Main asked for (2 Jan 2027): evaluate every slot and print the four
  // verdicts without dispatching, so a wrong verdict is found hours before the slot rather than at it.
  const forced = DRY && process.env.LEAD_DRY_ALL === "1";
  const all = LEAD_SLOTS.map((slot) => {
    let ms = Date.parse(`${day}T${slot}:00Z`);
    if (ms < now) ms += 86400000;
    return { slot, slotMs: ms };
  });
  const open = forced ? all : all.filter((x) => x.slotMs - now <= LEAD_WINDOW_MIN * 60000 && x.slotMs >= now - 60000);
  if (!open.length) {
    rec.action = "lead-idle";
    rec.note = "no slot inside the lead window";
    return rec;
  }
  const dst = (() => { try { return JSON.parse(fs.readFileSync(DEALS_STATE, "utf8")); } catch { return {}; } })();
  const latch = dst[LEAD_STATE_KEY] || {};
  let queue = null;
  let runs = null;
  const verdicts = [];
  for (const { slot, slotMs } of open) {
    const off = LEAD_OFF.has(slot);
    let rows = [];
    if (!off && slot !== "10:00" && !queue) {
      try {
        const qr = await gh(`https://api.github.com/repos/${DEALS.repo}/contents/${DEALS.file}?ref=main`);
        if (qr.status === 200) queue = JSON.parse(Buffer.from(qr.body.content, "base64").toString("utf8"));
      } catch {}
      if (!queue) queue = readQueueViaGit();
      if (!queue) {
        verdicts.push({ slot, action: "lead-unreadable-queue", note: "the queue could not be read, so this pass will not guess" });
        continue;
      }
      rows = queue;
    }
    if (!runs) {
      try {
        const rr = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/runs?per_page=10`);
        runs = rr.body?.workflow_runs || [];
      } catch {
        runs = null;
      }
      if (!runs) {
        verdicts.push({ slot, action: "lead-unreadable-runs", note: "the run list could not be read, so this pass will not guess" });
        continue;
      }
      // The failed-input latch, applied to the run list rather than to a separate record: a run created
      // after a lead dispatch that concluded failure is the same input failing again. A new served stamp
      // or a new row hash changes the key, and the block clears itself.
      for (const [k, v] of Object.entries(latch)) {
        if (v.failed || !v.at) continue;
        const f = runs.find((r) => new Date(r.created_at).getTime() >= Date.parse(v.at) - 60000 && r.conclusion === "failure");
        if (f) latch[k] = { ...v, failed: { run: f.run_number, at: f.created_at } };
      }
    }
    // Forced pre-flight: evaluate as the pass would twelve minutes before the slot, so the identity
    // branches are exercised against the real queue instead of the clock answering "too early".
    const simNow = forced ? slotMs - 12 * 60000 : Date.now();
    const d = leadDecision({ slot, slotMs, now: simNow, rows, runs, latch, off });
    const line = { slot, slotMs: new Date(slotMs).toISOString(), ...(forced ? { simulated_now: new Date(simNow).toISOString() } : {}), ...d };
    if (d.action === "lead-dispatch") {
      if (DRY) {
        line.action = "lead-would-dispatch";
      } else {
        const body = { ref: "main", inputs: { card: d.row || d.key, slot_second: new Date(slotMs).toISOString() } };
        const res = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/dispatches`, {
          method: "POST",
          headers: { ...UA, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        line.dispatchStatus = res.status;
        if (res.status === 204) {
          latch[d.key] = { at: new Date().toISOString(), run: "", slot, status: 204 };
          logRow({ ts: new Date().toISOString(), repo: "lead", action: "lead-dispatched", slot, key: d.key, run: d.row || "" });
        } else {
          line.action = "lead-dispatch-failed";
          logRow({ ts: new Date().toISOString(), repo: "lead", action: "lead-dispatch-failed", slot, key: d.key, status: res.status });
        }
      }
    } else {
      logRow({ ts: new Date().toISOString(), repo: "lead", action: d.action, slot, key: d.key || null, note: d.note });
    }
    verdicts.push(line);
  }
  if (!DRY) fs.writeFileSync(DEALS_STATE, JSON.stringify({ ...dst, [LEAD_STATE_KEY]: latch }, null, 1));
  rec.slots = verdicts;
  rec.wouldDispatch = verdicts.filter((v) => v.action === "lead-would-dispatch").map((v) => v.slot);
  rec.action = verdicts.some((v) => v.action === "lead-dispatched") ? "dispatched" : "checked";
  return rec;
}

// ---- KSA price card (13:00 Riyadh, posted by ksa-deals.mjs) ------------------
// The third card type on this channel, and the third coverage gap found by a card going missing
// rather than by looking (Main, 28 Dec). The price card has no queue row until it posts, so the deals
// rule above cannot see it: there is nothing queued to be due. This rule keys on the ABSENCE of the
// day's row instead. The poster's own gate is riyadhHour() >= 13 && no row for the Riyadh day, so the
// slot is 10:00Z and the row it writes is id 'price-<riyadh day>'.
const PRICE = { slotUtc: "T10:00:00Z", graceMs: 10 * 60e3, cardStart: "2026-12-07" };

async function ksaPricePass() {
  const rec = { check: "ksaPrice", repo: "gold-site", workflow: DEALS.workflow };
  try {
    const f = await gh(`https://api.github.com/repos/${DEALS.repo}/contents/${DEALS.file}?ref=main`);
    let q = null;
    if (f.status === 200) { try { q = JSON.parse(Buffer.from(f.body.content, "base64").toString("utf8")); } catch {} }
    if (!q) q = readQueueViaGit();
    if (!q) {
      rec.action = "error";
      rec.error = "queue unreadable, so this pass cannot tell whether the price card went out";
      return rec;
    }
    const riyadhDay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
    const cardId = `price-${riyadhDay}`;
    rec.cardId = cardId;
    if (riyadhDay < PRICE.cardStart) { rec.action = "skip-not-started"; return rec; }
    // A row for the day is the poster's own record that the card went out.
    const row = q.find((x) => x.id === cardId);
    if (row) { rec.action = "skip-posted"; rec.message_id = row.message_id || null; return rec; }
    const slotAt = Date.parse(riyadhDay + PRICE.slotUtc);
    const dueAt = slotAt + PRICE.graceMs;
    rec.slotAt = new Date(slotAt).toISOString();
    if (Date.now() < dueAt) {
      rec.action = "skip-grace";
      rec.graceUntil = new Date(dueAt).toISOString();
      return rec;
    }
    const dst = (() => { try { return JSON.parse(fs.readFileSync(DEALS_STATE, "utf8")); } catch { return {}; } })();
    const key = `price:${cardId}`;
    const at = (dst.attempts || {})[key];
    const runs = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/runs?per_page=10`);
    const list = runs.body?.workflow_runs || [];
    const live = list.filter((x) => x.status === "queued" || x.status === "in_progress");
    if (live.length) {
      rec.action = "skip-busy";
      rec.live = live.map((x) => `#${x.run_number}:${x.status}`);
      return rec;
    }
    // A run after the slot that left no row is the poster answering: it looked at the card and
    // declined (missing number, stale source, closed day). That is an answer, not a retry - the same
    // rule as the deals pass. Latched by card id so one declined card is one report.
    const ranSince = list.some((x) => new Date(x.created_at).getTime() >= slotAt - 5 * 60000);
    const ranAfterAttempt = at && list.some((x) => new Date(x.created_at).getTime() > Date.parse(at));
    if (ranSince || ranAfterAttempt) {
      const seen = (() => { try { return JSON.parse(fs.readFileSync(DEALS_DECLINED, "utf8")); } catch { return { ids: [] }; } })();
      const fresh = !(seen.ids || []).includes(cardId);
      seen.ids = [...new Set([...(seen.ids || []), cardId])];
      fs.writeFileSync(DEALS_DECLINED, JSON.stringify(seen, null, 1));
      rec.action = fresh ? "poster-declined" : "poster-declined-known";
      rec.note = `a run started since the ${new Date(slotAt).toISOString()} slot and wrote no ${cardId} row, so the poster declined it; not re-dispatching`;
      if (fresh) logRow({ ts: new Date().toISOString(), repo: "deals", action: "price-poster-declined", card: cardId });
      return rec;
    }
    if (at) {
      rec.action = "skip-attempted";
      rec.note = `dispatched at ${at} and no run has happened since`;
      return rec;
    }
    if (DRY) { rec.action = "would-dispatch"; return rec; }
    const d = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/dispatches`, {
      method: "POST",
      headers: { ...UA, "content-type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    });
    rec.action = d.status === 204 ? "dispatched" : "dispatch-failed";
    rec.dispatchStatus = d.status;
    if (d.status === 204) {
      const at2 = new Date().toISOString();
      const attempts = { ...(dst.attempts || {}) };
      attempts[key] = at2;
      fs.writeFileSync(DEALS_STATE, JSON.stringify({ ...dst, lastDispatchAt: at2, attempts }, null, 1));
    }
    logRow({ ts: new Date().toISOString(), repo: "deals", action: rec.action, card: cardId, status: d.status });
    return rec;
  } catch (e) {
    rec.action = "error";
    rec.error = e.message;
    return rec;
  }
}

const out = [];

// Deals slot ledger, phase one: this pass saw these slots and is running. Written before the pass can
// dispatch anything, so a run this pass creates cannot be mistaken for the primary path working. The verdict
// is written at the end of the pass, when the pass actually knows what happened. See scripts/slot-ledger.mjs.
try {
  const started = ledgerStart();
  if (started.length) out.push({ check: "slotLedger", phase: "start", rows: started });
} catch (e) { out.push({ check: "slotLedger", phase: "start", error: e.message }); }
// --gold-only exists to cover one card slot, not to be a second unadvertised dispatcher for jobs, mobiles and
// uaejobs whose dispatches would land in the cap count as if the thirty-minute pass had made them (Main, 29 Dec).
const GOLD_ONLY = process.argv.includes("--gold-only");
for (const r of (GOLD_ONLY ? [] : REPOS)) {
  const rec = { repo: r.key, maxAgeH: r.maxAgeH };
    // A pause file stops dispatches for one repo while a known build failure is being fixed: firing into a
    // wall burns runs and fills the cap without publishing anything. The file carries the reason so a paused
    // pass reports why instead of looking healthy, and deleting the file turns the guard back on.
    const pauseFile = path.join(STATE_DIR, `${r.key}-paused.json`);
    if (fs.existsSync(pauseFile)) {
      let why = 'paused';
      try { why = JSON.parse(fs.readFileSync(pauseFile, 'utf8')).reason || why; } catch {}
      rec.action = 'paused';
      rec.note = why;
      logRow({ ts: new Date().toISOString(), repo: r.key, action: 'paused', reason: why, ageH: rec.ageH });
      out.push(rec);
      continue;
    }
  try {
    let ageH;
    let staleSkip = null;
    if (r.source.kind === "mobiles") {
      const sc = mobilesStaleCheck();
      rec.staleCheck = sc.raw;
      rec.served = sc.oldest;
      rec.servedSource = "scripts/stale-check.mjs on origin/main: oldest published store, attempt time for a failed refresh";
      staleSkip = sc.skip;
      ageH = Number.isFinite(sc.hours) ? sc.hours : Infinity;
      try { rec.pageStamp = await servedTimestamp(r.source); } catch (e) { rec.pageStamp = `unreadable: ${e.message}`; }
    } else {
      // MEASURED 1 Jan 2027, next to the note below because it is the same rule seen from the other
      // side: on the custom domain /digest.json answers 200 and /digest.json with ANY query string
      // answers 404 (tried ?x=1 and ?t=12345; /sitemap-jobs-1.xml?x=1 and /robots.txt?x=1 both answer
      // 200, so it is this file, not query strings in general). Nothing in docs/_redirects mentions
      // digest, so the cause is a rule in the Cloudflare dashboard that is not written down anywhere in
      // the repo. Consequence for whoever re-enables the poster: gold-site/jobs-digest.mjs fetches
      // https://gulf-jobs.pages.dev/digest.json?t=<ts>, pages.dev 301s that to the custom domain, and the
      // cache-buster then lands on the 404. The poster would fail with "digest fetch 404", not with a
      // stale digest. Fix the dashboard rule before re-enabling it; do not "fix" the poster.
      // WHAT THIS NUMBER READS (Main, 29 Dec 2026). The served digest is behind an edge cache with a
      // seven-day TTL that lives in the Cloudflare dashboard, not in the repo: on 29 Dec the repo carried
      // generated_at 06:16Z while the edge answered 03:40Z with s-maxage=604800. So for the digest the
      // truth is the build artifact committed on origin/main, and the edge copy is a cross-check. A cache
      // age must never drive a dispatch - it measures Cloudflare, not the build.
      let seen;
      try {
        seen = await servedTimestamp(r.source);
      } catch (e) {
        const rs = repoDigestStamp();
        if (!rs) throw e;
        seen = rs;
        rec.edgeUnreadable = e.message;
      }
      // Main, 1 Jan 2027 20:39, replacing the cache premise: there is no edge cache holding this. The
      // refresh workflow IS the deploy, and the stamp the domain serves is the build readers got. On
      // 1 Jan the committed build read 18:31 while the domain served 17:33 for 65 minutes with no run
      // in flight, and a guard measuring the committed build stayed green through it.
      rec.edgeStamp = seen;
      const committed = r.source.kind === "digest" ? repoDigestStamp() : null;
      rec.repoStamp = committed || "unreadable";
      if (committed && new Date(committed) > new Date(seen)) {
        rec.edgeBehindH = Number(((new Date(committed) - new Date(seen)) / 36e5).toFixed(2));
      }
      rec.served = seen;
      rec.note = "the served stamp IS the deploy: age measured on the served digest (90-minute threshold, 20-minute grace when a refresh run has already started)";
      ageH = (Date.now() - new Date(seen).getTime()) / 36e5;
      // Repo fresh, domain stale: this is a publishing fault, not a build fault.
      if (ageH > r.maxAgeH) {
        const repoStamp = repoDigestStamp();
        rec.repoStamp = repoStamp || "unreadable";
        if (repoStamp) {
          // Measured against the DEPLOYED build, read from the page, never against the edge copy of the digest.
          const dep = await deployedBuildStamp();
          rec.deployed = dep.stamp || `unreadable: ${dep.error}`;
          if (!dep.stamp && r.source.kind !== "digest") {
            rec.deployNote = "deploy state could not be read from the site, so nothing is claimed about the deployment";
            out.push(rec);
            continue;
          }
          // For the digest check this analysis no longer decides anything: a served stamp older than the
          // threshold is a dispatch, not a note. It stays for the buildrun checks that still use it.
          const lagH = (new Date(repoStamp).getTime() - new Date(dep.stamp).getTime()) / 36e5;
          if (r.source.kind === "digest") {
            rec.deployLagH = Number(lagH.toFixed(2));
            rec.deployed = dep.stamp || "unreadable";
          } else {
          rec.deployLagH = Number(lagH.toFixed(2));
          if (lagH > 0.25) {
            const prev = readDeployStale();
            // Speak once per state. A condition already looked at and left alone stays quiet until the deployed
            // stamp changes or the lag grows by more than an hour, so a known item cannot drown a new one.
            const sig = `${dep.stamp}|${Math.floor(lagH)}`;
            const known = prev[r.key] && prev[r.key].known && prev[r.key].sig === sig;
            const isNew = !known;
            prev[r.key] = { ts: new Date().toISOString(), repoStamp, deployed: dep.stamp, deployLagH: rec.deployLagH, sig, known: true, knownSince: known ? prev[r.key].knownSince : new Date().toISOString() };
            fs.writeFileSync(DEPLOY_STALE, JSON.stringify(prev, null, 1));
            rec.action = isNew ? "deploy-stale" : "deploy-stale-known";
            rec.newlyDetected = isNew;
            rec.note = `repo build ${repoStamp} is ${rec.deployLagH}h newer than the deployed ${dep.stamp}: the deployment is behind, not the build. No dispatch - a refresh run would rebuild the same thing and the cap pays for it.`;
            if (isNew) logRow({ ts: new Date().toISOString(), repo: r.key, action: "deploy-stale", deployed: dep.stamp, repoStamp, deployLagH: rec.deployLagH });
            out.push(rec);
            continue;
          }
          }
        }
      } else {
        const prev = readDeployStale();
        if (prev[r.key]) { delete prev[r.key]; fs.writeFileSync(DEPLOY_STALE, JSON.stringify(prev, null, 1)); }
      }
    }
    rec.ageH = Number.isFinite(ageH) ? Number(ageH.toFixed(2)) : null;
    // Early window (Main, 31 Dec 2026): for a repo whose dispatch shares a concurrency group, a pass
    // inside the lead before the threshold with the group free dispatches now. Waiting for the
    // threshold can lose the whole free window - on 30 Dec the digest crossed 2h at 08:34:32 while a
    // 53-minute world-index run held the group from 08:33:52, and the digest sat 2h59m.
    const leadMin = EARLY_LEAD_MIN[r.key] || 0;
    const inLead = leadMin > 0 && staleSkip === null && Number.isFinite(ageH) && ageH >= r.maxAgeH - leadMin / 60;
    let heldEarly = null;
    if (inLead && ageH <= r.maxAgeH) heldEarly = await lockHeld(r);
    const mineRecent = state.dispatches.filter((d) => d.repo === r.key && new Date(d.ts).getTime() >= Date.now() - 12 * 36e5).length;
    const nearCap = mineRecent >= CAP_PER_12H - CAP_NEAR_MARGIN;
    if (staleSkip === true || (staleSkip === null && ageH <= r.maxAgeH)) {
      const decision = earlyWindowAction({ ageH, maxAgeH: r.maxAgeH, leadMin, staleSkip, held: heldEarly, nearCap });
      if (decision !== "dispatch-early") {
        if (decision === "skip-near-cap") {
          rec.action = "skip-near-cap";
          rec.capUsed = mineRecent;
          rec.note = `inside the ${leadMin}-minute lead but ${mineRecent} of ${CAP_PER_12H} dispatches are spent in 12h: the early window is closed so the last dispatch is kept for a stale digest`;
          logRow({ ts: new Date().toISOString(), repo: r.key, action: "skip-near-cap", capUsed: mineRecent, ageH: rec.ageH });
        } else if (decision === "held-early") {
          rec.action = "held";
          rec.held = heldEarly;
          rec.early = true;
          rec.note = `inside the ${leadMin}-minute lead with the concurrency group busy: dispatching would be a pending run the next arrival replaces, so this pass waits`;
          logRow({ ts: new Date().toISOString(), repo: r.key, action: "held", held: heldEarly, ageH: rec.ageH, early: true });
        } else {
          rec.action = "skip-fresh";
          clearAlert(r.key);
        }
        out.push(rec);
        continue;
      }
      rec.early = true;
      rec.earlyLeadMin = leadMin;
    }
    const runs = await gh(`https://api.github.com/repos/${r.repo}/actions/workflows/${r.workflow}/runs?per_page=30`);
    const live = (runs.body?.workflow_runs || []).filter((x) => x.status === "queued" || x.status === "in_progress");
    // The cap bounds MY dispatches, but the number worth reporting is every dispatch on this workflow
    // in the window, whoever made it: a second dispatcher is how the cap stops being true.
    rec.dispatches12h = (runs.body?.workflow_runs || []).filter(
      (x) => x.event === "workflow_dispatch" && Date.now() - new Date(x.created_at).getTime() < 12 * 36e5
    ).length;
    if (live.length) {
      rec.action = "skip-busy";
      rec.live = live.map((x) => `#${x.run_number}:${x.status}`);
      out.push(rec);
      continue;
    }
    // Main, 2 Jan 2027 17:23: a dispatch at an input that has already failed can only produce the same
    // failure. On 1 Jan this pass dispatched #506 and then #507 eight minutes later against the same
    // 08:26Z served stamp, and both runs failed: two runs spent to learn one thing, and the second told
    // nobody anything. If a run created after the served stamp failed, report it and dispatch nothing for
    // this input until the input changes (a new served stamp clears it, so a fix still gets its dispatch).
    {
      const stampMs = Date.parse(rec.served);
      const failedForInput = (runs.body?.workflow_runs || []).filter(
        (x) => Number.isFinite(stampMs) && new Date(x.created_at).getTime() > stampMs && x.conclusion === "failure"
      );
      if (failedForInput.length) {
        const f = failedForInput[0];
        rec.action = "input-failed";
        rec.failedRun = `#${f.run_number} ${f.event} created ${f.created_at}`;
        rec.note = `a run against this same input (served stamp ${rec.served}) failed, so this pass reports it and dispatches nothing; the next new served stamp clears it`;
        logRow({ ts: new Date().toISOString(), repo: r.key, action: "input-failed", run: rec.failedRun, stamp: rec.served });
        out.push(rec);
        continue;
      }
    }
    // Main, 1 Jan 2027 20:39: a run that started inside the last 20 minutes has not had time to reach
    // the served stamp - a refresh lands 10-15 minutes after its fire. The live check above covers only
    // a run still running; this covers the one that just finished and has not been served yet. Without
    // it the guard dispatches on every pass while the first build is still travelling.
    {
      const newest = (runs.body?.workflow_runs || [])[0];
      const sinceStartMin = newest ? (Date.now() - new Date(newest.created_at).getTime()) / 6e4 : Infinity;
      if (sinceStartMin < 20) {
        rec.action = "skip-grace";
        rec.lastRun = `#${newest.run_number}:${newest.status} started ${sinceStartMin.toFixed(1)}m ago`;
        rec.note = "a refresh run started inside the 20-minute grace and has not reached the served stamp yet";
        logRow({ ts: new Date().toISOString(), repo: r.key, action: "skip-grace", sinceStartMin: Number(sinceStartMin.toFixed(1)) });
        out.push(rec);
        continue;
      }
    }
    // The lock check: any run of a workflow that shares this concurrency group, in any not-finished
    // state, means a dispatch would queue behind it and be cancelled by the next arrival.
    const lockPeers = SHARED_LOCK_WORKFLOWS[r.key] || [];
    if (lockPeers.length) {
      const held = heldEarly || (await lockHeld(r));
      if (held.length) {
        rec.action = "held";
        rec.held = held;
        rec.note = "concurrency group busy: dispatch would be cancelled as a previously pending run";
        logRow({ ts: new Date().toISOString(), repo: r.key, action: "held", held, ageH: rec.ageH });
        out.push(rec);
        continue;
      }
    }
    const since = Date.now() - 12 * 36e5;
    const recent = state.dispatches.filter((d) => d.repo === r.key && new Date(d.ts).getTime() >= since);
    if (recent.length >= CAP_PER_12H) {
      const noRun = recent.filter((d) => !d.run_id).length;
      rec.action = noRun >= 2 ? "cap-stop" : "cap";
      rec.recent = recent.map((d) => `${d.ts}->${d.run_id || "no-run"}`);
      rec.capUsed = recent.length;
      rec.capSeen12h = rec.dispatches12h;
      rec.note = "cap reached while the site is still stale: nothing was dispatched this pass";
      // Main, 19 Dec 2026: a cap that binds on a stale site is a message to him, not a log line.
      // Everything here is working as designed and the reader still gets a stale page, so this pass
      // must not be readable as routine. The marker file survives the pass and is checked by the wake.
      logRow({ ts: new Date().toISOString(), repo: r.key, action: rec.action, capUsed: rec.capUsed, ageH: rec.ageH, served: rec.served });
      const alerts = readAlerts();
      alerts[r.key] = { ts: new Date().toISOString(), action: rec.action, capUsed: rec.capUsed, capSeen12h: rec.capSeen12h, ageH: rec.ageH, served: rec.served, maxAgeH: r.maxAgeH };
      fs.writeFileSync(ALERT, JSON.stringify(alerts, null, 1));
      out.push(rec);
      continue;
    }
    if (DRY) {
      rec.action = "would-dispatch";
      out.push(rec);
      continue;
    }
    const dispatchAt = Date.now();
    const d = await gh(`https://api.github.com/repos/${r.repo}/actions/workflows/${r.workflow}/dispatches`, {
      method: "POST",
      headers: { ...UA, "content-type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    });
    rec.dispatchStatus = d.status;
    // A refused dispatch creates no run, so polling for one is six waits for something that cannot
    // appear; on a dead credential that is 30 wasted seconds on every pass.
    const refusedEarly = d.status === 401 || d.status === 403;
    let runId = "";
    let runNumber = "";
    for (let i = 0; i < 6 && !runId && !refusedEarly; i++) {
      await new Promise((res) => setTimeout(res, 5000));
      const after = await gh(`https://api.github.com/repos/${r.repo}/actions/workflows/${r.workflow}/runs?per_page=5`);
      const fresh = (after.body?.workflow_runs || []).find(
        (x) => x.event === "workflow_dispatch" && new Date(x.created_at).getTime() >= dispatchAt - 15000
      );
      if (fresh) {
        runId = String(fresh.id);
        runNumber = String(fresh.run_number);
      }
    }
    rec.action = runId ? "dispatched" : "dispatched-no-run";
    // An attempt that the API refused is not a dispatch and must not eat the cap (Main, 22 Dec, the
    // day the PAT died): counting 401s would have turned eight refused attempts in a half-hourly
    // rhythm into a false CAP BINDING, which is an alarm about a limit that was never reached.
    const refused = d.status === 401 || d.status === 403;
    if (refused) {
      rec.action = "dispatch-blocked-auth";
      rec.blockedSince = (() => {
        try { return JSON.parse(fs.readFileSync(BLOCKED, "utf8"))[r.key] || null; } catch { return null; }
      })();
      // One alarm, then silence for twelve hours, then one line when it clears (Main, 31 Dec 2026).
      const blocked = (() => { try { return JSON.parse(fs.readFileSync(BLOCKED, "utf8")); } catch { return {}; } })();
      const prev = blocked[r.key] || {};
      const step = authAlarmStep({
        now: Date.now(),
        blockedSince: prev.since || rec.blockedSince || null,
        lastAlarmedAt: prev.lastAlarmedAt || null,
        refused: true,
      });
      rec.blockedSince = step.blockedSince;
      rec.authAlarm = step.action;
      if (step.action === "alarm") {
        blocked[r.key] = { since: step.blockedSince, lastAlarmedAt: step.lastAlarmedAt };
        console.log(
          `ALARM: dispatch-blocked-auth ${r.key} - the dispatch API refused with HTTP ${d.status}, the surface is stale at ${rec.ageH}h, and nothing in this pass can fix it. Blocked since ${step.blockedSince}; this alarm repeats at most every 12 hours and prints one line when the credential works again.`
        );
      } else {
        blocked[r.key] = { since: step.blockedSince, lastAlarmedAt: step.lastAlarmedAt };
      }
      fs.writeFileSync(BLOCKED, JSON.stringify(blocked, null, 1));
    } else {
      const blocked = (() => { try { return JSON.parse(fs.readFileSync(BLOCKED, "utf8")); } catch { return {}; } })();
      const prev = blocked[r.key];
      const step = authAlarmStep({ now: Date.now(), blockedSince: prev?.since || null, lastAlarmedAt: prev?.lastAlarmedAt || null, refused: false });
      if (step.action === "clear") {
        delete blocked[r.key];
        fs.writeFileSync(BLOCKED, JSON.stringify(blocked, null, 1));
        console.log(`AUTH CLEARED: ${r.key} dispatched again after being blocked since ${prev.since}; the credential works and this line prints once.`);
        rec.authCleared = true;
      }
    }
    // The cap count travels with the record so a pass report says "cap N of 8" without re-deriving it.
    rec.capUsed = state.dispatches.filter((x) => x.repo === r.key && Date.now() - new Date(x.ts).getTime() < 12 * 36e5).length;
    rec.run = runId ? `#${runNumber} (${runId})` : "";
    clearAlert(r.key);
    if (!refused) {
      state.dispatches.push({ ts: new Date().toISOString(), repo: r.key, seen: rec.served, run_id: runId, run_number: runNumber, dispatch_status: d.status });
    }
    logRow({ ts: new Date().toISOString(), repo: r.key, served: rec.served, staleCheck: rec.staleCheck, ageH: rec.ageH, run: rec.run, status: d.status, ...(refused ? { action: rec.action, blockedSince: rec.blockedSince } : {}) });
    out.push(rec);
  } catch (e) {
    // An exhausted retry is a fetch failure, not a guard error. Written to the log as its own action so
    // that "how often does this happen" is answerable from the file rather than from whichever failures
    // someone happened to notice: the log held dispatches and skips only, and 138 KB of it could not say.
    if (e.attempts) {
      rec.action = "fetch-failure";
      rec.error = e.message;
      rec.attempts = e.attempts;
      rec.url = e.url;
      logRow({ ts: new Date().toISOString(), repo: r.key, action: "fetch-failure", url: e.url, attempts: e.attempts, ageH: rec.ageH ?? null, error: e.message });
    } else {
      rec.action = "error";
      rec.error = e.message;
    }
    out.push(rec);
  }
}

// ---------------------------------------------------------------------------------------------
// GOLD CARD SLOT COVER (Main, 27 Dec 16:24). telegram.yml moved to six UAE gold cards a day at
// 02:00/06:00/10:00/14:00/18:00/22:00 UTC (growth's commit 5b78c9c5f8), and on 27 Dec its 09:55Z and
// 13:55Z fires created no run at all while the 22:00Z slot - the first under the new schedule - had
// nobody behind it. Same shape as the deals rule: a due slot with no run and no state row is ours to
// push, after a grace so the poster's own fires win when they land.
// The poster attributes any run to the last slot that passed (telegram.mjs dueSlot, lead 12 min), so a
// late dispatch still posts the slot it missed rather than skipping it.
const GOLD_CARD = { key: "goldCard", repo: "mahmoedrabso8-png/gold-site", workflow: "telegram.yml", file: "data/telegram-price-state.json" };
const GOLD_SLOTS = ["02:00", "06:00", "10:00", "14:00", "18:00", "22:00"]; // telegram.mjs SLOTS
const GOLD_LEAD_MIN = 12;       // telegram.mjs SLOT_LEAD_MIN (8 -> 12, gold-site dc507e6, 28 Dec)
const GOLD_GRACE_MS = 10 * 60000;

async function goldCardPass() {
  const rec = { check: "goldCard", repo: "gold-site", workflow: GOLD_CARD.workflow };
  try {
    const now = new Date();
    // Latest slot whose lead-in has begun, exactly as the poster computes it.
    const lead = now.getTime() + GOLD_LEAD_MIN * 60000;
    let slotAt = null, slotName = null;
    for (const slot of GOLD_SLOTS) {
      const [h, mi] = slot.split(":").map(Number);
      const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, mi));
      if (at.getTime() <= lead) { slotAt = at; slotName = slot; }
    }
    if (!slotAt) {
      const [h, mi] = GOLD_SLOTS[GOLD_SLOTS.length - 1].split(":").map(Number);
      slotAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1, h, mi));
      slotName = GOLD_SLOTS[GOLD_SLOTS.length - 1];
    }
    // The poster keys the state row by the Dubai date of the slot, so a 22:00Z slot is the next day there.
    const dayKey = slotAt.toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });
    const key = `${dayKey}:${slotName}`;
    rec.slot = key;
    rec.slotAt = slotAt.toISOString();
    if (now.getTime() < slotAt.getTime() + GOLD_GRACE_MS) {
      rec.action = "skip-grace";
      rec.graceUntil = new Date(slotAt.getTime() + GOLD_GRACE_MS).toISOString();
      // Which side of the slot this pass fell on. Negative means the pass ran before the slot, which is
      // "too early to judge", not "the card is missing inside its grace" - a distinction the row could
      // not express, and one I read the wrong way on 1 Jan 2027.
      rec.minsAfterSlot = Math.round((now.getTime() - slotAt.getTime()) / 60000);
      logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: rec.action, slot: key, minsAfterSlot: rec.minsAfterSlot });
      return rec;
    }
    // A refused row is the poster saying the price feed itself was too old to publish. It is invisible
    // unless something reads it, so this pass reads it and says so (Main, 29 Dec).
    // GOLD_STATE_FIXTURE exists for the test that proves that line: paired with --dry it cannot dispatch.
    const fixture = process.env.GOLD_STATE_FIXTURE;
    const f = fixture
      ? { status: 200, body: { content: Buffer.from(fs.readFileSync(fixture, "utf8")).toString("base64") } }
      : await gh(`https://api.github.com/repos/${GOLD_CARD.repo}/contents/${GOLD_CARD.file}?ref=main`);
    let posted = false, closedSkip = false, stateRead = "none";
    if (f.status === 200) {
      try {
        const st = JSON.parse(Buffer.from(f.body.content, "base64").toString("utf8"));
        // The poster's own test (telegram.mjs plan): a row is a card only when it has no status.
        // A skipped row is a decision, not a send. Counting any row with the key as a post is how
        // the 02:00Z slot on 28 Dec went unposted: run 225 backfilled 2026-12-28:02:00 as
        // "skipped / superseded by 22:00" at 22:24Z, so the 02:25Z pass read the placeholder as a
        // card and skipped. The one skip that is a decision we honour is the closed-day rule.
        // Match on the slot INSTANT, not the key alone (28 Dec). The poster writes "superseded"
        // placeholders labelled with the next Dubai day, so a row keyed 2026-12-28:14:00 can describe
        // 27 Dec 14:00Z. Counting that as this slot's record is the same error as counting a skip row
        // as a post. A row with no slot stamp at all is treated as coverage: better to leave a slot
        // alone than to dispatch over a decision we cannot date.
        const covers = (x) => {
          if (x.key !== key) return false;
          const at = Date.parse(x.slot);
          return !x.slot || !Number.isFinite(at) || Math.abs(at - slotAt.getTime()) <= 60000;
        };
        const row = (st.posts || []).find(covers);
        posted = Boolean(row && !row.status);
        closedSkip = Boolean(row && row.status === "skipped" && /closed day/i.test(row.reason || ""));
        // The poster refuses when the price response is 240 minutes old or more, and writes the age and
        // the source into the row. Nothing else can publish that slot either, so this is a feed alarm.
        if (row && row.status === "refused") {
          rec.feedRefused = { at: row.at || null, reason: row.reason || "refused" };
        }
        stateRead = "ok";
      } catch { stateRead = "unparseable"; }
    } else stateRead = `http ${f.status}`;
    rec.stateRead = stateRead;
    if (rec.feedRefused) {
      logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: "refused-feed", slot: key, reason: rec.feedRefused.reason });
    }
    if (posted) {
      rec.action = "skip-posted";
      logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: rec.action, slot: key });
      return rec;
    }
    if (closedSkip) {
      rec.action = "skip-closed-day";
      logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: rec.action, slot: key });
      return rec;
    }
    const runs = await gh(`https://api.github.com/repos/${GOLD_CARD.repo}/actions/workflows/${GOLD_CARD.workflow}/runs?per_page=10`);
    const list = runs.body?.workflow_runs || [];
    const busy = list.some((x) => ["in_progress", "queued", "pending", "waiting", "requested"].includes(x.status));
    if (busy) {
      rec.action = "skip-busy";
      return rec;
    }

    // Main, 28 Dec: a slot-anchored wake may dispatch a missed slot itself, bounded so it cannot loop.
    // At most one dispatch per slot, never a retry inside the same slot, and a dispatch that produced no
    // run is recorded and dropped rather than tried again. The latch lives in the state file, so a
    // restarted session does not start the slot over.
    const attempt = (state.goldAttempts || {})[key];
    if (attempt) {
      rec.action = attempt.run ? "skip-attempted" : "skip-attempted-no-run";
      rec.note = `dispatched at ${attempt.at}${attempt.run ? ` (run ${attempt.run})` : " and no run appeared"}; not retrying this slot`;
      logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: rec.action, slot: key });
      return rec;
    }
    // No covered-run test any more. A run existing for the slot is not coverage: on 28 Dec the
    // :55 fire landed at 01:49Z, 10.4 min before the 02:00Z slot and outside the poster's 8-minute
    // lead, so the poster attributed it to 22:00 and posted nothing; the :25 fire created no run at
    // all. A card is proven by a state row with a message id, not by a run. skip-busy above still
    // holds a pass while a run is in flight, so this cannot race the poster.
    const since = Date.now() - 12 * 36e5;
    const recent = state.dispatches.filter((d) => d.repo === GOLD_CARD.key && new Date(d.ts).getTime() >= since);
    if (recent.length >= CAP_PER_12H) {
      rec.action = "cap";
      rec.capUsed = recent.length;
      logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: rec.action, slot: key, capUsed: rec.capUsed });
      return rec;
    }
    if (DRY) { rec.action = "would-dispatch"; return rec; }
    const dispatchAt = Date.now();
    const d = await gh(`https://api.github.com/repos/${GOLD_CARD.repo}/actions/workflows/${GOLD_CARD.workflow}/dispatches`, {
      method: "POST",
      headers: { ...UA, "content-type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    });
    rec.dispatchStatus = d.status;
    const refused = d.status === 401 || d.status === 403;
    let runId = "", runNumber = "";
    for (let i = 0; i < 6 && !runId && !refused; i++) {
      await new Promise((res) => setTimeout(res, 5000));
      const after = await gh(`https://api.github.com/repos/${GOLD_CARD.repo}/actions/workflows/${GOLD_CARD.workflow}/runs?per_page=5`);
      const fresh = (after.body?.workflow_runs || []).find((x) => x.event === "workflow_dispatch" && new Date(x.created_at).getTime() >= dispatchAt - 15000);
      if (fresh) { runId = String(fresh.id); runNumber = String(fresh.run_number); }
    }
    rec.action = refused ? "dispatch-blocked-auth" : (runId ? "dispatched" : "dispatched-no-run");
    // The bound: one attempt per slot, recorded whether or not a run appeared.
    state.goldAttempts = state.goldAttempts || {};
    if (!refused) state.goldAttempts[key] = { at: new Date().toISOString(), run: runId || "", status: d.status };
    rec.run = runId ? `#${runNumber} (${runId})` : "";
    rec.capUsed = state.dispatches.filter((x) => x.repo === GOLD_CARD.key && Date.now() - new Date(x.ts).getTime() < 12 * 36e5).length;
    if (!refused) state.dispatches.push({ ts: new Date().toISOString(), repo: GOLD_CARD.key, seen: rec.slotAt, run_id: runId, run_number: runNumber, dispatch_status: d.status });
    logRow({ ts: new Date().toISOString(), repo: GOLD_CARD.key, action: rec.action, slot: key, run: rec.run, status: d.status });
    return rec;
  } catch (e) {
    rec.action = "error";
    rec.error = e.message;
    return rec;
  }
}

const goldCard = await goldCardPass();
out.push(goldCard);
// Gold-only pass (Main, 28 Dec): the card rule is the one check that has to run on the slots
// themselves, because a subscriber measures lateness from the slot. Slot-anchored wakes at :11, :21
// and :41 past each slot run this mode, so the first one lands one minute past the 10-minute grace.
// Same function, same grace, same skip-busy, same cap: only the timing of the pass changes.
if (GOLD_ONLY) {
  state.dispatches = state.dispatches.filter((d) => Date.now() - new Date(d.ts).getTime() < 7 * 24 * 36e5);
  for (const k of Object.keys(state.goldAttempts || {})) {
    if (Date.now() - Date.parse(state.goldAttempts[k].at) > 7 * 24 * 36e5) delete state.goldAttempts[k];
  }
  fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
  logPasses([goldCard]);
  await writeHeartbeat([goldCard]);
  console.log(JSON.stringify([goldCard], null, 1));
  const late = goldCard.slotAt ? Math.round((Date.now() - new Date(goldCard.slotAt).getTime()) / 60000) : null;
  if (goldCard.feedRefused) {
    console.log(`GOLD FEED slot=${goldCard.slot || "-"} refused=${goldCard.feedRefused.reason} at=${goldCard.feedRefused.at || "?"}`);
  }
  console.log(`GOLD PASS slot=${goldCard.slot || "-"} action=${goldCard.action} minsAfterSlot=${late}`);
  if (["dispatched", "dispatched-no-run", "cap", "error"].includes(goldCard.action)) console.log(`ATTENTION: ${goldCard.action} (goldCard)`);
  else if (goldCard.feedRefused) console.log("ATTENTION: feed-refused (goldCard)");
  else console.log("nothing to report");
  process.exit(0);
}
const deals = await dealsPass();
out.push(deals);
if (process.env.LEAD_PASS === "1" || DRY) { const lead = await leadPass(); out.push(lead); }
const ksaPrice = await ksaPricePass();
out.push(ksaPrice);

// ---- Scheduled-slot tally ---------------------------------------------------
// Once a day, count what GitHub actually delivered for the previous complete UTC day, per workflow:
// expected from the workflow's own cron lines, started on its own, started by a dispatch, missed.
// Main, 19 Dec: three slots lost in one day and all three invisible until a guard caught them, so the
// Worker ask needs a number rather than a feeling. The tally is cumulative in this state file and is
// never reset, because a quiet day must not erase the evidence for a bad week.
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const tallyDayKey = utcDay(Date.now() - 86400000);
state.slotTally = state.slotTally || {};
// The schedules were cut on 19 Dec 2026 (724 fires a day to 173). "Expected" is read from the current
// cron, so any day before the cut would be measured against a schedule that did not run it: on 18 Dec
// the gold builds ran 288 times while today's cron says 48, and the day would read as 209 dispatches
// against 144 expected. Those days are skipped rather than stored, so a mixed number never enters the
// evidence. 20 Dec is the first day measured end to end under the cut schedules.
const TALLY_FROM = "2026-12-20";
if (tallyDayKey < TALLY_FROM) {
  out.push({ check: "slot-tally", day: tallyDayKey, action: "skipped-mixed", note: `schedules changed on 19 Dec; the first clean day is ${TALLY_FROM}` });
} else if (!state.slotTally[tallyDayKey]) {
  try {
    const t = await tallyDay(gh, tallyDayKey);
    // Attribute dispatches to the guard where the guard is the dispatcher. "by dispatch" counts every
    // workflow_dispatch, including ones another workflow made (gold deploy is dispatched by content
    // workflows dozens of times a day), so the guard's own share is counted from its own records and
    // reported separately. A number that silently credits the guard for someone else's run is the kind
    // of number that wins an argument it should not win.
    const guardByRepo = {};
    for (const d of state.dispatches) {
      const day = utcDay(new Date(d.ts).getTime());
      const k = `${d.repo}|${day}`;
      guardByRepo[k] = (guardByRepo[k] || 0) + 1;
    }
    const labelRepo = { "mobiles refresh": "mobiles", "jobs refresh": "jobs", "uaejobs deploy": "uaejobs" };
    for (const row of t.lines) {
      if (row.error) continue;
      if (labelRepo[row.label]) row.guard = guardByRepo[`${labelRepo[row.label]}|${tallyDayKey}`] || 0;
    }
    state.slotTally[tallyDayKey] = t;
    const days = Object.keys(state.slotTally).sort();
    for (const d of days.slice(0, Math.max(0, days.length - 30))) delete state.slotTally[d];
    out.push({ check: "slot-tally", day: tallyDayKey, action: "tallied", totals: t.totals, schedulesHash: t.schedulesHash });
    console.log(
      `SLOT TALLY ${tallyDayKey} (UTC): ${t.totals.own} of ${t.totals.expected} scheduled fires came on their own, ${t.totals.dispatch} by dispatch, ${t.totals.missed} missed`
    );
    for (const line of formatLines(t)) console.log("  " + line);
  } catch (e) {
    out.push({ check: "slot-tally", day: tallyDayKey, action: "error", error: e.message });
  }
}
// ---------------------------------------------------------------------------------------------
// SITE QUALITY ALARM (Main, 1 Jan 2027). On 1 January the Site quality checks suite went red at
// 22:07Z on a real defect and stayed red for a day while the deploy on the same commit went green,
// because nothing depends on the suite. A red check beside a green deploy with nothing reading it is
// not a check. This reads the newest completed run of that workflow on every pass and prints one line
// when it failed, stays quiet for twelve hours, and prints one line when it clears.
//
// An alarm, not a gate: a test defect must not block a site deploy, which is the opposite failure
// from the one this guards against. The decision lives in quality-alarm.mjs so its test can drive it
// with a stub run list, and this block only does the reading.
const QUALITY = { repo: "mahmoedrabso8-png/gold-site", workflow: "quality.yml" };
const QUALITY_STATE = path.join(STATE_DIR, "quality-alarm.json");
try {
  const qs = (() => { try { return JSON.parse(fs.readFileSync(QUALITY_STATE, "utf8")); } catch { return {}; } })();
  const qr = await gh(`https://api.github.com/repos/${QUALITY.repo}/actions/workflows/${QUALITY.workflow}/runs?per_page=10`);
  if (qr.status !== 200) throw new Error(`runs list returned HTTP ${qr.status}`);
  const verdict = qualityVerdict({ now: Date.now(), runs: qr.body?.workflow_runs || [], state: qs });
  if (verdict.line) console.log(verdict.line);
  out.push({ check: "siteQuality", action: verdict.action, run: verdict.run, failingSince: verdict.state.failingSince, ...(DRY ? { dry: true } : {}) });
  if (!DRY) fs.writeFileSync(QUALITY_STATE, JSON.stringify(verdict.state, null, 1));
} catch (e) {
  // A guard that cannot read the suite says so; it does not go quiet and it does not clear anything.
  out.push({ check: "siteQuality", action: "error", error: e.message });
  console.log(`ATTENTION: site-quality-unreadable - could not read the Site quality checks runs (${e.message}), so this pass cannot say whether the suite is green`);
}

state.dispatches = state.dispatches.filter((d) => Date.now() - new Date(d.ts).getTime() < 7 * 24 * 36e5);
// Ledger phase two: the verdicts this pass earned, written after every check has run.
try {
  const lr = await gh(`https://api.github.com/repos/${DEALS.repo}/actions/workflows/${DEALS.workflow}/runs?per_page=20`);
  const jr = await gh(`https://api.github.com/repos/mahmoedrabso8-png/gulf-jobs/actions/workflows/refresh.yml/runs?per_page=20`);
  const judged = ledgerFinish({ "ksa-deals": lr.body?.workflow_runs || [], refresh: jr.body?.workflow_runs || [] });
  if (judged.length) out.push({ check: "slotLedger", phase: "verdict", rows: judged });
} catch (e) { out.push({ check: "slotLedger", phase: "verdict", error: e.message }); }

fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
logPasses(out);
await writeHeartbeat(out);
console.log(JSON.stringify(out, null, 1));
const capped = out.filter((r) => r.action === "cap" || r.action === "cap-stop");
if (capped.length) {
  console.log(
    `CAP BINDING, SITE STILL STALE: ${capped.map((r) => `${r.repo} stale ${r.ageH}h, ${r.capSeen12h ?? "?"} dispatches on the workflow in 12h (${r.capUsed} of them mine, cap ${CAP_PER_12H})`).join("; ")} -- message Main now`
  );
}
const dealsBroken = out.filter((r) => r.action === "no-cards-for-today" || r.action === "unclaimed-card-type" || r.action === "poster-declined" || r.action === "promise-broken" || (r.promiseBroken && r.promiseBroken.length) || r.action === "owner-missed" || r.action === "dispatch-failed" || (r.check === "deals" && r.action === "error"));
if (dealsBroken.length) {
  console.log(
    `DEALS ALARM: ${dealsBroken.map((r) => `${r.action} ${JSON.stringify(r.broken || r.promiseBroken || r.error || r.dispatchStatus || "")}`).join("; ")} -- message Main now, a card was promised and not sent`
  );
}
const acted = out.filter((r) => (r.check === "ksaPrice" && ["dispatched", "dispatch-failed", "poster-declined", "error"].includes(r.action)) || (r.check === "goldCard" && ["dispatched", "dispatched-no-run", "dispatch-blocked-auth", "cap", "error"].includes(r.action)) || r.action === "dispatched" || r.action === "dispatched-no-run" || r.action === "cap" || r.action === "cap-stop" || r.action === "promise-broken" || (r.action === "deploy-stale" && r.newlyDetected) || (r.check === "deals" && (r.action === "dispatch-failed" || r.action === "error")) || (r.check === "siteQuality" && (r.action === "alarm" || r.action === "clear" || r.action === "error")));
// Main، 1 يناير 2027: الأربعاء الماضي أرسل الحارس أربع مرات وبدا مشغولًا بينما digest.json المُخدَّم كان
// مجمَّدًا سبع ساعات. كان يتحقق من أن تشغيلًا حدث، لا أن القارئ وصلته بايتات طازجة. السطر يحمل الآن
// ما يُخدَّم فعلًا وعمره، ويُعلن عطل تقديم حين يتجاوز 2.6 ساعة (أسوأ حالة موثقة) أو حين تتأخر نسخة الحافة
// عن النسخة الملتزَم بها.
const served = acted.map((r) => {
  const bits = [r.repo + ":" + r.action];
  if (r.served) bits.push("served " + r.served + (Number.isFinite(r.ageH) ? " (" + r.ageH + "h)" : ""));
  if (Number.isFinite(r.edgeBehindH) && r.edgeBehindH > 0) bits.push("edge " + r.edgeBehindH + "h behind the committed build");
  return bits.join(" ");
});
const servingFaults = acted.filter((r) => (Number.isFinite(r.ageH) && r.ageH > 2.6) || (Number.isFinite(r.edgeBehindH) && r.edgeBehindH > 0.25));
console.log(acted.length ? `ATTENTION: ${served.join(", ")}` : "nothing to report");
if (servingFaults.length) console.log(`SERVING FAULT: ${servingFaults.map((r) => r.repo + " reader got " + (r.served || "unknown") + (Number.isFinite(r.ageH) ? " (" + r.ageH + "h old)" : "") + (Number.isFinite(r.edgeBehindH) ? ", edge " + r.edgeBehindH + "h behind the committed build" : "")).join("; ")} - a dispatch is not a delivery`);
