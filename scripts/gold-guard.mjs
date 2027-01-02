// gold-guard.mjs — the pass that watches the gold-site workflows GitHub's scheduler drops.
//
// Why: GitHub delivers a fraction of the configured fires on this account (12 Dec survey: 122
// configured, 15 delivered in 24h). The jobs digest and the two refresh workflows already have
// their own guards; this one covers the rest of gold-site in a single pass, and re-checks the two
// that have wakes of their own so that a broken wake is caught here rather than by a reader.
//
// Rules, all learned the hard way:
//  - Read the real surface, never the state file alone: the channel for the price card, the deals
//    card and the article posts, the live page for the build stamp, and the digest state only as a
//    cross-check. A state row that disagrees with the channel is a stale row; the channel wins.
//  - The allowlist below is exactly the six workflows Main named. A workflow is never dispatched
//    because something looked stale unless it is on this list.
//  - KSA deals is judged on the poster's own run clock, not on channel age and not on what the last
//    log line says. A card is due and no ksa-deals run has been created in the last 45 minutes means
//    the cron is not firing (13 Dec: scheduled fires stopped after 06:50Z and the 19:00 Riyadh card
//    sat 25 minutes until it was dispatched by hand). A run that posted a card and then logged a
//    skip is still a run, so the marker gate is deliberately not applied to this workflow.
//  - A failed read is not a missing post. On a read failure the check reports "unreadable", holds,
//    and dispatches nothing.
//  - At most one dispatch per workflow per pass, and never while a run of that workflow is queued
//    or in progress.
//  - 12h cap of 4 dispatches per workflow, so a broken check cannot turn into a dispatch loop.
//  - After any cancel or dispatch request, read the surface the run would have written to before
//    saying what happened. A 202 from the cancel API and a "cancelled" run status describe the
//    request and the run, never the channel: on 14 Dec run #14 was cancelled and still posted the
//    digest twelve seconds after being queued, and the cancel came after the post. For workflows
//    that post within seconds, the only real brake is the script refusing to post (mobiles-digest.mjs
//    now refuses before its 12:00Z window), not the cancel.
//
// Usage: node /home/sandbox/gold-guard.mjs [--dry]
// State: /home/sandbox/.state/gold-guard.json   Log: /home/sandbox/.state/gold-guard.log

import fs from "node:fs";
import { readStateJson } from "./state-read.mjs";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";

const DRY = process.argv.includes("--dry");
// The poster's own clock decides whether a due card is already being handled. Overridable so the
// 45-minute rule can be exercised in a dry run without waiting 45 minutes.
const DEALS_RUN_GAP_MIN = Number(process.env.DEALS_RUN_GAP_MIN || 45);
// Testability hook only: point the queue read at a fixture. Unset in every real pass.
const DEALS_QUEUE_URL = process.env.GOLD_DEALS_QUEUE_URL || "https://raw.githubusercontent.com/mahmoedrabso8-png/gold-site/main/data/ksa-deals-queue.json";
// The price card's own state row, the same record the poster writes. Checked before any backstop
// dispatch, so a card the primary already posted can never be posted twice by this pass.
const PRICE_STATE_URL = process.env.GOLD_PRICE_STATE_URL || "https://raw.githubusercontent.com/mahmoedrabso8-png/gold-site/main/data/telegram-price-state.json";
// The growth agent's half-hourly slot wake is the primary dispatcher for the price card. This pass is
// the net under it: it fires only once a slot has gone unposted for longer than the primary's own
// two-fire window, which is what a silent primary failure looks like from here.
const PRICE_BACKSTOP_MIN = Number(process.env.PRICE_BACKSTOP_MIN || 45);
// Guard liveness. Added 21 Dec 2026 on Main's instruction, after the freshness guard's */10 cron
// delivered four fires in 22 hours and the two gold hosts sat with nothing looking at them. The
// guard logs its own missed passes as guard-skip, but only when the next pass runs: a guard that has
// stopped cannot announce itself. So the stall is a named check in this pass, at the top of it, and
// it is an alarm rather than a line to notice. 90 minutes is nine missed fires of a */10 cron and
// less than this pass's own 2h interval, so a stall is caught on the pass after it starts.
const GUARD_LIVENESS_ALARM_MIN = Number(process.env.GUARD_LIVENESS_ALARM_MIN || 90);
const STATE_DIR = "/home/sandbox/.state";
const STATE = path.join(STATE_DIR, "gold-guard.json");
const LOG = path.join(STATE_DIR, "gold-guard.log");
const REPO = "mahmoedrabso8-png/gold-site";
const GOLD_DIR = "/home/sandbox/gold-site";
// Blind latch (Main, 22 Dec). A credential that died is a known condition, not a fault to announce on
// every pass: an alarm that repeats until someone else fixes it teaches its reader to ignore the one
// that matters. While the workflow list is unreadable because of auth, the pass holds (it cannot
// verify ids, so it dispatches nothing), says so once, and logs every pass so the blindness stays in
// the record. Any other verify failure - a mismatch, a 500, a network error - still fails loudly every
// time, because those can misdispatch and are not a known condition.
const BLIND = path.join(STATE_DIR, "gold-guard-blind.json");
function readBlind() {
  try { return JSON.parse(fs.readFileSync(BLIND, "utf8")); } catch { return null; }
}

// The poster's own rule, materialised from origin/main and imported, the way the dispatch guard runs
// mobiles' stale-check.mjs instead of re-deriving it. Why this exists: on 19 Dec 2026 a Saturday slot
// that telegram.mjs had correctly skipped under the one-card-per-closed-day rule was read by this pass
// as a missed slot. It dispatched at 18:39Z, the run went green, nothing was published - correctly,
// because nothing was due - and a green run with no publication was reported to Main as a late card.
// A guard cannot infer intent from an empty slot. It has to read the rule.
const RULES_DIR = path.join(STATE_DIR, "rules");
async function loadPriceStateRule() {
  fs.mkdirSync(RULES_DIR, { recursive: true });
  const file = path.join(RULES_DIR, "price-state.mjs");
  const res = await ghRead(`/repos/${REPO}/contents/price-state.mjs?ref=main`);
  if (res.status !== 200 || !res.body?.content) throw new Error(`price-state.mjs unreadable (HTTP ${res.status})`);
  fs.writeFileSync(file, Buffer.from(res.body.content, "base64").toString("utf8"));
  return import(`file://${file}?v=${Date.now()}`);
}
const TOKEN = fs.readFileSync("/home/sandbox/.vault/github-repo-push-token-a29db9/password", "utf8").trim();
const UA_BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const CAP_PER_12H = 4;

// The allowlist. Nothing outside this list is ever dispatched.
const GOLD = "mahmoedrabso8-png/gold-site";
const WORKFLOWS = {
  deploy: { id: 403409982, name: "Build & deploy", repo: GOLD, path: ".github/workflows/deploy.yml" },
  // telegram.yml. Not 403587261, which is twitter.yml ("Gold prices to X") and is parked on purpose.
  priceCard: { id: 403547630, name: "Telegram price card", repo: GOLD, path: ".github/workflows/telegram.yml" },
  deals: { id: 429984255, name: "KSA deals channel post", repo: GOLD, path: ".github/workflows/ksa-deals.yml" },
  // The daily producer appends the day's cards. It had never fired once as of 14 Dec, so it sits in
  // this list for the same reason the poster does: a workflow that has never run is not a scheduler
  // problem to wait out.
  dealsProducer: { id: 452078686, name: "KSA deals daily producer", repo: GOLD, path: ".github/workflows/ksa-deals-daily.yml" },
  mobiles: { id: 438040470, name: "Mobiles & Tools daily digest", repo: GOLD, path: ".github/workflows/mobiles-digest.yml" },
  // articles: removed 27 Dec 2026 - the owner deleted telegram-articles.yml when he stopped article
  // posts on the channel (workflow id 429360091 no longer exists, so the allowlist verify failed).
  jobsDigest: { id: 433556799, name: "Jobs digest post", repo: GOLD, path: ".github/workflows/jobs-digest.yml" },
  // qahwa-guide's only non-push deploy path. Weekly Monday 06:00Z; on 14 Dec the slot passed with no
  // run and the last scheduled fire was 7 Dec, so it sits in this list rather than getting a wake.
  qahwaDeploy: { id: 436939526, name: "qahwa-guide deploy", repo: "mahmoedrabso8-png/qahwa-guide", path: ".github/workflows/deploy.yml" },
  // gulftools builds and deploys tools.maelumatii.com and www.mawaqitak.tech. Private repo, two crons
  // (17 3 and 15 21) running the same two jobs twelve hours apart, so the second is a second attempt
  // rather than distinct work. No push trigger, so a commit alone deploys nothing.
  gulftools: { id: 433729952, name: "gulftools daily rebuild", repo: "mahmoedrabso8-png/gulftools", path: ".github/workflows/daily.yml" },
  // Not a dispatch target: this pass only reads its run clock. It is listed so verifyWorkflows
  // fails loudly if the guard's id or path ever stops resolving, which is the other way it can vanish.
  freshnessGuard: { id: 461557273, name: "Freshness guard", repo: GOLD, path: ".github/workflows/freshness-guard.yml" },
  // world-index widens the job corpus with the source expansion Ahmed approved on 12 Dec. Running
  // the approved daily indexer is covered by that approval; adding sources or changing what it
  // collects is Main's call, not this guard's. It runs from the separate daily wake, not the 2h pass.
  worldIndex: { id: 450550666, name: "world-index", repo: "mahmoedrabso8-png/gulf-jobs", path: ".github/workflows/world.yml" },
};

// The guard's own cron, read from the workflow file rather than remembered, so the pass count has a
// denominator that follows the file if the cron ever changes. Only the simple forms are computed; an
// unparsed cron prints without a ratio rather than guessing one.
async function guardCron() {
  // Read the workflow file from the API when it answers, and from the local checkout of origin/main
  // when it does not (Main, 23 Dec: the guard must still be able to say the cron is gone when the
  // credential is dead - a blind read that reports "unreadable" is the same failure mode as a monitor
  // that cannot see the thing it monitors).
  let text = null;
  let via = null;
  try {
    const { status, body } = await gh(`/repos/${WORKFLOWS.freshnessGuard.repo}/contents/${WORKFLOWS.freshnessGuard.path}?ref=main`);
    if (status === 200 && body?.content) {
      text = Buffer.from(body.content, "base64").toString("utf8");
      via = "api";
    }
  } catch {}
  if (!text) {
    try {
      execFileSync("git", ["-C", GOLD_DIR, "fetch", "-q", "origin", "main"], { timeout: 60000, stdio: "ignore" });
      text = execFileSync("git", ["-C", GOLD_DIR, "show", `origin/main:${WORKFLOWS.freshnessGuard.path}`], { encoding: "utf8", timeout: 60000 });
      via = "git";
    } catch (e) {
      return { cron: null, expected: null, via: null, error: e.message };
    }
  }
  const m = /-\s*cron:\s*['"]([^'"]+)['"]/.exec(text);
  if (!m) {
    // No cron line at all. The workflow's own header says why, and that reason is the answer: the
    // owner switched it off. Reporting a pass rate for a schedule that no longer exists would be a
    // number about nothing.
    const offNote = (/^#\s*(Off since[^\n]*)/m.exec(text) || [])[1] || null;
    return { cron: null, expected: 0, via, off: true, note: offNote };
  }
  const cron = m[1].trim();
  return { cron, expected: firesPerDay(cron), via };
}

function firesPerDay(cron) {
  const f = cron.split(/\s+/);
  if (f.length < 5) return null;
  const count = (field, max) => {
    if (field === "*") return max;
    const step = /^\*\/(\d+)$/.exec(field);
    if (step) return Math.floor(max / Number(step[1]));
    const list = field.split(",");
    if (list.every((v) => /^\d+$/.test(v))) return list.length;
    const range = /^(\d+)-(\d+)$/.exec(field);
    if (range) return Number(range[2]) - Number(range[1]) + 1;
    return null;
  };
  const mins = count(f[0], 60);
  const hours = count(f[1], 24);
  const dom = f[2] === "*" ? 1 : null;
  const dow = f[4] === "*" ? 1 : null;
  if (mins == null || hours == null || dom == null || dow == null) return null;
  return mins * hours;
}

const cairo = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const hoursBetween = (a, b) => (b - a) / 3600000;

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE, "utf8")); } catch { return { dispatches: [] }; }
}
function saveState(s) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(s, null, 1));
}
function log(rec) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify(rec) + "\n");
}

// Signature of a live page: status, title, and a hash of the normalised body. Used to tell "a run
// happened" from "the surface changed", which are not the same claim.
async function surfaceSignature(url) {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA_BROWSER } });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const html = await res.text();
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ""])[1].trim();
    const body = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const hash = crypto.createHash("sha256").update(`${res.status}|${title}|${body}`).digest("hex");
    return { ok: true, hash, bytes: body.length };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

async function gh(pathname, init = {}) {
  const res = await fetch(`https://api.github.com${pathname}`, {
    ...init,
    headers: { authorization: `Bearer ${TOKEN}`, accept: "application/vnd.github+json", "user-agent": "instinct-gold-guard/1.0", ...(init.headers || {}) },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, body };
}

// Public read fallback (Main, 25 Dec 20:25, executed 26 Dec). The repo is public, so the workflow list
// and the run lists read fine without the dead token. This is a READ path only: ghRead is used by the
// verification and the in-flight checks, never by dispatch(), so a write can never slip through
// unauthenticated and dispatch stays broken and visible instead of being worked around.
// Main's conditions: token path first, public only after a 401 (or bad credentials); no cadence change
// to save requests; a 403 rate limit falls back to the git copy with one clear line, never to silence.
let publicReadUsed = false;
async function ghPublic(pathname) {
  const res = await fetch(`https://api.github.com${pathname}`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "instinct-gold-guard/1.0" },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, body, public: true };
}
async function ghRead(pathname) {
  const first = await gh(pathname);
  const badCreds = first.status === 401 || (first.status === 403 && /bad credentials/i.test(JSON.stringify(first.body || "")));
  if (!badCreds) return first;
  const pub = await ghPublic(pathname);
  if (pub.status === 403 && /rate limit/i.test(JSON.stringify(pub.body || ""))) {
    console.error("PUBLIC READ RATE-LIMITED (403): this pass reads what the git copy can give it. Not retrying, not reducing precision.");
    return pub;
  }
  if (!publicReadUsed) {
    publicReadUsed = true;
    console.error(`PUBLIC READ FALLBACK: the token returned ${first.status}, so ${pathname} was read unauthenticated. Visibility only - dispatch is still broken.`);
  }
  return pub;
}

// Every id above is re-resolved against the live workflow list on every pass and must still resolve
// to the path this list expects. The reason is specific: the priceCard entry carried id 403587261,
// taken from a note, and that id is twitter.yml ("Gold prices to X") rather than telegram.yml. The
// check read the Telegram channel and dispatched the parked X poster. An id that is verified against
// its path before anything is dispatched cannot do that again. A failed lookup holds the pass; a
// mismatch fails it, loudly, with no dispatch.
async function verifyWorkflows() {
  const repos = [...new Set(Object.values(WORKFLOWS).map((w) => w.repo || REPO))];
  const byRepo = {};
  for (const repo of repos) {
    const { status, body, public: viaPublic } = await ghRead(`/repos/${repo}/actions/workflows?per_page=100`);
    // gulftools is private, so the public read answers 404 for it. That repo cannot be verified while
    // the token is dead. Carry on with the repos that can be, and say plainly which ids went unchecked:
    // dispatch is 401, so an unverified id cannot misdispatch anything, but a run read for that repo is
    // unverified and must not be reported as a fact.
    if (status === 404 && viaPublic) {
      byRepo[repo] = null;
      console.error(`UNVERIFIABLE: ${repo} is private and the public read answers 404. Its workflow ids are unchecked this pass; dispatch is 401 so nothing can be misdispatched, but any run read from it is unverified.`);
      continue;
    }
    if (status !== 200 || !body || !Array.isArray(body.workflows)) {
      return { ok: false, reason: `workflow list unreadable for ${repo} (HTTP ${status})` };
    }
    byRepo[repo] = body.workflows;
  }
  const bad = [];
  const unverified = [];
  for (const [key, wf] of Object.entries(WORKFLOWS)) {
    const list = byRepo[wf.repo || REPO];
    if (!list) { unverified.push(key); continue; }
    const live = list.find((w) => w.id === wf.id);
    if (!live) bad.push(`${key}: id ${wf.id} is not a workflow in ${wf.repo || REPO}`);
    else if (live.path !== wf.path) bad.push(`${key}: id ${wf.id} resolves to ${live.path}, expected ${wf.path}`);
  }
  return bad.length ? { ok: false, mismatch: bad } : { ok: true, ...(unverified.length ? { unverified } : {}) };
}

// The queue both deals checks read. Top-level array in the file today, but tolerate the wrapped
// shapes a rewrite would use.
async function readDealsQueue() {
  // Through the cache-busted reader: this file lives on a CDN with a five-minute window, and a stale
  // queue is a wrong verdict about whether a card went out (Main, 1 Jan 2027).
  const q = await readStateJson(fetch, DEALS_QUEUE_URL);
  return Array.isArray(q) ? q : (q.items || q.queue || []);
}

async function inflight(workflowId, repo) {
  const { body } = await ghRead(`/repos/${repo}/actions/workflows/${workflowId}/runs?per_page=5`);
  const runs = (body && body.workflow_runs) || [];
  return runs.find((r) => r.status === "queued" || r.status === "in_progress") || null;
}

function dispatchedIn12h(state, key) {
  const cutoff = Date.now() - 12 * 3600000;
  return state.dispatches.filter((d) => d.workflow === key && new Date(d.ts).getTime() >= cutoff).length;
}

async function dispatch(key, reason, state, sinceWhen, markerTTLmin = null, stale = null) {
  const wf = WORKFLOWS[key];
  const ntd = await nothingToDo(key);
  // Five minutes of margin: a run that posts and then logs a skip line lands within seconds of the
  // post itself (article #263 posted 07:06:00 and logged at 07:06:16), and a 16-second margin read
  // that as nothing-to-do and suppressed a real dispatch.
  // markerTTLmin: some skip lines carry their own expiry. The article workflow logs "Posted less
  // than 100 minutes ago, skipping." — a claim that is true only for those 100 minutes. The gate
  // below compares timestamps alone, so on 14 Dec that one line at 06:13Z suppressed every later
  // pass and the channel stayed dark from the 04:42Z post until 12:42Z. When a TTL is given, the
  // marker stops speaking once its own claim has expired. The article threshold is 3.5h (raised from 3h
  // on 15 Dec because 3h collided with the 4-per-12h cap).
  const markerExpired = markerTTLmin && ntd && (Date.now() - new Date(ntd.at).getTime()) > markerTTLmin * 60000;
  if (ntd && sinceWhen && !markerExpired && new Date(ntd.at).getTime() > new Date(sinceWhen).getTime() + 5 * 60000) {
    return { workflow: key, action: "nothing-due", run: ntd.run, at: ntd.at, marker: ntd.marker, reason };
  }
  const used = dispatchedIn12h(state, key);
  // Cap bypass, added 15 Dec on Main's instruction after the cap kept an articles post dark for six hours.
  // A cap exists to catch a dispatch loop, not to hold a single late post: when the surface is stale beyond
  // twice its own threshold, dispatch anyway and record the staleness that justified it, so a burst of
  // bypasses still reads as the loop the cap was there to catch. Only workflows whose check knows both an
  // age and a threshold can bypass; the rest keep the plain cap.
  const bypass = stale && Number.isFinite(stale.ageH) && Number.isFinite(stale.thresholdH) && stale.ageH >= 2 * stale.thresholdH;
  if (used >= CAP_PER_12H && !bypass) return { workflow: key, action: "cap", used, reason };
  const busy = await inflight(wf.id, wf.repo || REPO);
  if (busy) return { workflow: key, action: "skip-busy", run: `#${busy.run_number} ${busy.status}`, reason };
  if (DRY) return { workflow: key, action: "would-dispatch", reason };
  const { status, body } = await gh(`/repos/${wf.repo || REPO}/actions/workflows/${wf.id}/dispatches`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ref: "main" }),
  });
  const rec = { ts: new Date().toISOString(), workflow: key, reason, dispatch_status: status };
  if (bypass && used >= CAP_PER_12H) {
    rec.capBypassed = { used, ageH: Number(stale.ageH.toFixed(2)), thresholdH: stale.thresholdH };
    console.warn(`CAP BYPASSED for ${key}: ${stale.ageH.toFixed(1)}h stale against a ${stale.thresholdH}h threshold, ${used} of ${CAP_PER_12H} dispatches already used in 12h`);
  }
  state.dispatches.push(rec);
  saveState(state);
  log({ ...rec, kind: "dispatch" });
  if (status !== 204) return { workflow: key, action: "error", status, reason };
  await new Promise((r) => setTimeout(r, 1500));
  const { body: after } = await gh(`/repos/${wf.repo || REPO}/actions/workflows/${wf.id}/runs?per_page=1`);
  const run = after && after.workflow_runs && after.workflow_runs[0];
  return { workflow: key, action: "dispatched", run: run ? `#${run.run_number} (${run.id})` : "no run visible yet", reason };
}

// ---- live surfaces -------------------------------------------------------

async function readChannel(channel) {
  const res = await fetch(`https://t.me/s/${channel}`, { headers: { "user-agent": UA_BROWSER } });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  const html = await res.text();
  const posts = [];
  const re = /data-post="[^"/]+\/(\d+)"[\s\S]*?<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>[\s\S]*?<time datetime="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    posts.push({ id: Number(m[1]), text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), ts: new Date(m[3]) });
  }
  if (!posts.length) return { ok: false, error: "no messages parsed" };
  return { ok: true, posts, latest: posts[posts.length - 1] };
}

async function readBuildStamp() {
  const res = await fetch("https://www.maelumatii.com/", { headers: { "user-agent": UA_BROWSER } });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  const html = await res.text();
  // The stamp sits in the page's own text with tags around it, so strip tags before matching.
  const text = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const m = text.match(/وقت بناء الصفحة\s*(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/) || text.match(/(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s*وقت بناء الصفحة/);
  if (m) return { ok: true, at: new Date(m[1]), source: "page-stamp" };
  // 27 Dec 2026: the owner replaced the gold site with a UAE-only generator (commit 970eb6f2b5) and the
  // Arabic build sentence left the page. The page now carries schema.org dateModified with a DATE only,
  // which cannot show a 45-minute gap, so freshness is read from the deploy workflow's last successful
  // run instead - the thing that actually publishes - and the date-only stamp is kept as corroboration.
  const dm = html.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})"/);
  const runs = await gh(`/repos/mahmoedrabso8-png/gold-site/actions/workflows/deploy.yml/runs?per_page=5`);
  const ok = (runs.body?.workflow_runs || []).find((x) => x.conclusion === "success");
  if (!ok) return { ok: false, error: `no build stamp on the page${dm ? ` (dateModified ${dm[1]})` : ""} and no successful deploy run readable (HTTP ${runs.status})` };
  return { ok: true, at: new Date(ok.updated_at || ok.created_at), source: "deploy-run", pageDate: dm ? dm[1] : null };
}

// 14 Dec: this read the local checkout, which is only as fresh as the last time someone pulled it. It
// reported the mobiles state as 2026-12-13 while origin/main already held 2026-12-14, which is the
// exact failure of reading a remembered value instead of a live one. It now reads origin/main first,
// with a cache-buster, and falls back to the checkout only when the fetch fails. The source is kept on
// the object so a pass can say which one it read.
async function stateFile(name) {
  const url = `https://raw.githubusercontent.com/mahmoedrabso8-png/gold-site/main/data/${name}?t=${Date.now()}`;
  try {
    const res = await fetch(url, { headers: { "user-agent": UA_BROWSER, "cache-control": "no-cache" } });
    if (res.ok) { const j = await res.json(); j.__source = "origin/main"; return j; }
  } catch {}
  try { const j = JSON.parse(fs.readFileSync(path.join("/home/sandbox/gold-site/data", name), "utf8")); j.__source = "local-checkout"; return j; } catch { return null; }
}

// ---- world-index mode ----------------------------------------------------
// Run from the daily wake only. Dispatches the approved daily indexer when it has not run in 24h,
// with the same in-flight check and cap as the gold pass, and reports the corpus size, because the
// number is what says whether the run did anything useful.
async function worldIndexPass(state) {
  const out = { at: new Date().toISOString(), mode: "world-index", cairo: cairo(), checks: [], actions: [] };
  const wf = WORKFLOWS.worldIndex;

  const { body } = await gh(`/repos/${wf.repo}/actions/workflows/${wf.id}/runs?per_page=10`);
  const runs = (body && body.workflow_runs) || [];
  if (!body) out.checks.push({ check: "worldIndex", status: "unreadable", error: "Actions API returned nothing" });
  else {
    const last = runs[0];
    const ageH = last ? hoursBetween(new Date(last.created_at), new Date()) : null;
    // The slot rule, not a 24h window (Main, 14 Dec). world.yml runs once a day at 01:41Z and its
    // output feeds the per-country files behind jobs.maelumatii.com/api/v1/ that the Job Search AI app
    // reads. A daily build that feeds an API should not sit nineteen hours old because a 24h threshold
    // still calls it fine: on 14 Dec the 01:41Z slot produced no run and the old rule said "current".
    const now = new Date();
    const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 1, 41, 0, 0));
    const slotPassed = now >= slot;
    // A run since the slot is not coverage: a failed world-index writes nothing and a cancelled one
    // never started. Only a successful run counts, and a run still in flight holds the pass rather
    // than racing it (Main, 28 Dec - the same rule as the gold card).
    const sinceSlot = runs.filter((r) => new Date(r.created_at) >= slot);
    const busySinceSlot = sinceSlot.filter((r) => ["in_progress", "queued", "pending", "waiting", "requested"].includes(r.status));
    const failedSinceSlot = sinceSlot.filter((r) => ["failure", "cancelled", "timed_out", "startup_failure"].includes(r.conclusion));
    const ranSinceSlot = sinceSlot.some((r) => r.conclusion === "success");
    out.checks.push({
      check: "worldIndex",
      last_run: last ? `${last.created_at} #${last.run_number} ${last.event} ${last.status} ${last.conclusion || ""}`.trim() : "never",
      ageH: ageH === null ? null : Number(ageH.toFixed(1)),
      slot: slot.toISOString(),
      slot_passed: slotPassed,
      ran_since_slot: ranSinceSlot,
      busy_since_slot: busySinceSlot.map((r) => `#${r.run_number}:${r.status}`),
      failed_since_slot: failedSinceSlot.map((r) => `#${r.run_number}:${r.conclusion}`),
    });
    if (!slotPassed) out.checks.push({ check: "worldIndex", status: "not-due-yet", opens_at: slot.toISOString() });
    else if (busySinceSlot.length) out.checks.push({ check: "worldIndex", status: "in-flight", run: `#${busySinceSlot[0].run_number} ${busySinceSlot[0].status}` });
    else if (!ranSinceSlot) out.actions.push(await dispatch("worldIndex", `daily slot ${slot.toISOString()} passed with no successful run since${failedSinceSlot.length ? ` (${failedSinceSlot.length} failed)` : ""}; last was ${last ? last.created_at : "never"}`, state));
  }

  try {
    const jobs = JSON.parse(fs.readFileSync("/home/sandbox/gulf-jobs/data/jobs.json", "utf8"));
    out.corpus = Array.isArray(jobs) ? jobs.length : (jobs.jobs ? jobs.jobs.length : null);
  } catch { out.corpus = null; }
  try {
    const ser = JSON.parse(fs.readFileSync("/home/sandbox/gulf-jobs/data/new-jobs-series.json", "utf8"));
    const rows = Array.isArray(ser) ? ser : (ser.days || ser.series || []);
    out.series = rows.slice(-2).map((r) => ({ date: r.date, first_seen: r.first_seen, first_seen_new16: r.first_seen_new16, max_batch: r.max_batch }));
  } catch { out.series = null; }

  const flat = Array.isArray(out.series) && out.series.length === 2 && out.series.every((r) => !r.first_seen);
  if (flat) out.growth = "flat: two consecutive days with first_seen 0";

  const sent = out.actions.filter((a) => ["dispatched", "error", "cap"].includes(a.action));
  const busy = out.actions.filter((a) => a.action === "skip-busy");
  log({ ts: out.at, kind: "world-index-pass", checks: out.checks, actions: out.actions, corpus: out.corpus });
  console.log(JSON.stringify(out, null, 1));
  if (busy.length) console.log(`NOTE: skipped, run already in flight (${busy.map((a) => a.workflow).join(", ")})`);
  if (DRY && sent.length) console.log("DRY RUN: would dispatch, nothing sent");
  else if (sent.length) {
    // A dispatch that comes back 401 is not a dispatch. Saying "dispatched" for it is how a dead
    // credential reads as a working pass (Main, 26 Dec: the pass sees real gaps again, so this line
    // has to tell the two apart).
    const failed = sent.filter((a) => a.action === "error" || Number(a.status) >= 400);
    const done = sent.filter((a) => !(a.action === "error" || Number(a.status) >= 400));
    if (done.length) console.log(`ATTENTION: dispatched (${done.map((a) => `${a.workflow}:${a.action}`).join(", ")})`);
    if (failed.length) console.log(`BLOCKED: dispatch FAILED for ${failed.map((a) => `${a.workflow} (HTTP ${a.status})`).join(", ")} - the pass saw a real gap and could not close it. That is the dead credential, not a quiet pass.`);
  }
  else console.log("world-index is current");
}


// A workflow that runs and exits because it had nothing to do is not broken, and dispatching it again
// is a loop rather than a repair. Every poster in this repo says so in its log ("Nothing due.",
// "nothing to do", "no price drops in feed", "Posted less than ... skipping"), so when a surface looks
// stale, read the last completed run's log before dispatching. Markers are per workflow on purpose:
// a loose match across all of them would read a real failure as "nothing to do".
const NOTHING_TO_DO = {
  deals: ["Nothing due.", "Posted less than", "Worker already posted"],
  priceCard: ["nothing to do", "already posted"],
  mobiles: ["already posted", "no price drops in feed", "drops feed unavailable"],
  articles: ["Posted less than", "Skipping"],
};

async function lastRun(workflowKey) {
  const wf = WORKFLOWS[workflowKey];
  const { body } = await gh(`/repos/${wf.repo || REPO}/actions/workflows/${wf.id}/runs?per_page=5`);
  const runs = (body && body.workflow_runs) || [];
  return runs.find((r) => r.status === "completed") || null;
}

async function markerInRun(workflowKey, run) {
  const markers = NOTHING_TO_DO[workflowKey];
  if (!markers || !run) return null;
  const wf = WORKFLOWS[workflowKey];
  const { body: jobsBody } = await gh(`/repos/${wf.repo || REPO}/actions/runs/${run.id}/jobs`);
  const job = ((jobsBody && jobsBody.jobs) || [])[0];
  if (!job) return null;
  const res = await fetch(`https://api.github.com/repos/${wf.repo || REPO}/actions/jobs/${job.id}/logs`, {
    headers: { authorization: `Bearer ${TOKEN}`, "user-agent": "instinct-gold-guard/1.0" },
    redirect: "follow",
  });
  if (!res.ok) return null;
  const text = await res.text();
  return markers.find((m) => text.includes(m)) || null;
}

async function nothingToDo(workflowKey) {
  if (!NOTHING_TO_DO[workflowKey]) return null;
  const run = await lastRun(workflowKey);
  if (!run) return null;
  const hit = await markerInRun(workflowKey, run);
  return hit ? { marker: hit, run: `#${run.run_number}`, at: run.created_at } : null;
}

// The poster's run history, newest first. A queued or running run counts as "already handling it",
// and so does a completed run created inside the gap window.
async function dealsPosterState(gapMinutes) {
  const { body } = await gh(`/repos/${GOLD}/actions/workflows/${WORKFLOWS.deals.id}/runs?per_page=10`);
  const runs = ((body && body.workflow_runs) || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const busy = runs.find((r) => r.status === "queued" || r.status === "in_progress");
  if (busy) return { busy: `#${busy.run_number} ${busy.status}`, mins: (Date.now() - new Date(busy.created_at).getTime()) / 60000 };
  const newest = runs[0];
  if (!newest) return { mins: Infinity, run: null };
  const mins = (Date.now() - new Date(newest.created_at).getTime()) / 60000;
  const out = { mins, run: `#${newest.run_number}`, conclusion: newest.conclusion, recent: mins < gapMinutes };
  // Only when suppressing: the marker is reported so a run that posted and then skipped is visible
  // as such, but it never decides the dispatch. See the header note.
  if (out.recent) out.marker = await markerInRun("deals", newest);
  return out;
}

// ---- deals slot ledger (Main, 2 Jan 2027) ---------------------------------
// The backstop firing means the primary path missed, so the count of backstop dispatches is a defect
// count, not a success count. It could not be read without remembering it, and a pass could not tell
// "the on-slot wake never fired" from "it fired and the dispatch call failed". One line per deals slot,
// written once, at the start of a pass and therefore BEFORE this pass can dispatch anything:
//   guard-dispatched   a run exists and a guard dispatch is on record within 60s of its creation
//   run-within-10min   the primary dispatched on time
//   run-late           a run exists, but only this many seconds after the slot, and no guard record
//   no-run-by-30min    nothing created the run; the primary did not dispatch
// The ledger never decides anything. It is evidence, so the question has an answer next time.
const LEDGER = process.env.SLOT_LEDGER || "/home/sandbox/.state/slot-ledger.jsonl";
const BACKSTOP = process.env.BACKSTOP_LOG || "/home/sandbox/.state/backstop-dispatches.jsonl";
const DEALS_SLOTS_UTC = [8, 10, 14, 16];

function readJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

async function dealsRuns(n = 20) {
  const { body } = await gh(`/repos/${GOLD}/actions/workflows/${WORKFLOWS.deals.id}/runs?per_page=${n}`);
  return ((body && body.workflow_runs) || []);
}

function writeSlotLedger(runs, now = new Date()) {
  const seen = new Set(readJsonl(LEDGER).map((r) => r.slot));
  const backstops = readJsonl(BACKSTOP);
  const rows = [];
  for (const h of DEALS_SLOTS_UTC) {
    const slot = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, 0, 0);
    if (slot + 12 * 60000 > now.getTime()) continue;            // this pass runs ~12 min after a slot
    const key = new Date(slot).toISOString();
    if (seen.has(key)) continue;
    const hit = runs
      .map((r) => ({ r, t: Date.parse(r.created_at) }))
      .filter(({ t }) => t >= slot && t <= slot + 30 * 60000)
      .sort((a, b) => a.t - b.t)[0];
    if (!hit) { rows.push({ slot: key, pass_at: now.toISOString(), verdict: "no-run-by-30min" }); continue; }
    const guardHit = backstops.find((b) => Math.abs(Date.parse(b.backstop_at) - hit.t) <= 60000);
    rows.push({
      slot: key,
      pass_at: now.toISOString(),
      verdict: guardHit ? "guard-dispatched" : (hit.t - slot <= 10 * 60000 ? "run-within-10min" : "run-late"),
      run: `#${hit.r.run_number}`,
      run_id: hit.r.id,
      event: hit.r.event,
      created_at: hit.r.created_at,
      seconds_after_slot: Math.round((hit.t - slot) / 1000),
    });
  }
  if (rows.length) {
    try { fs.appendFileSync(LEDGER, rows.map((r) => JSON.stringify(r)).join("\n") + "\n"); } catch (e) { console.log(`ATTENTION: slot-ledger-unwritable - ${e.message}`); }
  }
  return rows;
}

// ---- checks --------------------------------------------------------------

async function main() {
  const state = loadState();
  const verified = await verifyWorkflows();
  if (!verified.ok) {
    const rec = { at: new Date().toISOString(), kind: "verify-failed", ...verified };
    // Auth death is a known condition: hold the pass, say it once, then keep it in the log only.
    const auth = /HTTP (401|403)\b/.test(verified.reason || "");
    if (auth) {
      const prev = readBlind();
      const since = prev?.since || rec.at;
      fs.writeFileSync(BLIND, JSON.stringify({ since, reason: verified.reason, lastPass: rec.at }, null, 1));
      log({ ...rec, kind: "blind-pass", since });
      if (!prev) {
        console.error(
          `BLIND: ${verified.reason} -- blind since ${since}. The pass is holding and dispatching nothing, which is correct; this line will not repeat until the workflow list reads again.`
        );
      }
      process.exit(0);
    }
    log(rec);
    console.error(`VERIFY FAILED: ${JSON.stringify(rec)}`);
    process.exit(1);
  }
  {
    const was = readBlind();
    if (publicReadUsed) {
      // The token is still dead; this pass is only readable because of the public fallback. Record
      // that, rather than clearing the blind marker as if the credential had come back (Main, 26 Dec).
      const since = was?.since || new Date().toISOString();
      fs.writeFileSync(
        BLIND,
        JSON.stringify({ since, reason: "token still 401 - pass carried by the public read fallback (visibility only, dispatch still broken)", lastPass: new Date().toISOString() }, null, 1)
      );
      log({ at: new Date().toISOString(), kind: "public-read-fallback", since, note: "token 401; workflow list and run lists read unauthenticated. Visibility only - dispatch still 401." });
      console.error(`BLIND BUT READABLE: the token is still 401 and the public read fallback is carrying the pass since ${since}. Dispatch is still broken.`);
    } else if (was) {
      try { fs.unlinkSync(BLIND); } catch {}
      console.error(`BLIND CLEARED: the workflow list reads again, was blind since ${was.since}`);
    }
  }
  if (process.argv.includes("--world-index")) return worldIndexPass(state);
  let passNo = 1;
  try {
    passNo = fs.readFileSync(LOG, "utf8").split("\n").filter((l) => l.includes('"kind":"pass"')).length + 1;
  } catch { passNo = 1; }
  const out = { at: new Date().toISOString(), cairo: cairo(), passNo, checks: [], actions: [] };

  // Written before any dispatch in this pass, so a run this pass creates cannot be mistaken for the primary.
  try { const ledger = writeSlotLedger(await dealsRuns()); if (ledger.length) out.slotLedger = ledger; } catch (e) { console.log(`ATTENTION: slot-ledger-failed - ${e.message}`); }

  // 0. Guard liveness. First check in the pass, on purpose: the freshness guard is the mechanism
  // that dispatches the two gold builds, so if it has stopped, every other line in this pass is
  // reading a page that nothing is maintaining.
  // Alarm on the transition, not on the state (Main, 21 Dec): an alarm that repeats on every dead
  // pass teaches its reader to ignore it, which protects nothing. It fires once when the gap first
  // crosses the line, then stays quiet and re-arms only after a real pass and a fresh stall.
  // Liveness counts SCHEDULED runs only (Main, 21 Dec, after the 18:40Z hand dispatch closed the very
  // gap this check was measuring): a run we dispatched ourselves proves the workflow works, not that
  // the cron does, so it must never reset the latch. Dispatch-triggered runs are counted and reported
  // on their own line so the ratio stays honest and a manual test cannot make a dead cron look alive.
  // The chronic fact stays visible as one line of pass count, so a dead cron reads as "3 of 144".
  {
    const g = WORKFLOWS.freshnessGuard;
    const { status, body } = await gh(`/repos/${g.repo}/actions/workflows/${g.id}/runs?per_page=100`);
    const runs = (body && body.workflow_runs) || [];
    if (!state.guardLiveness) state.guardLiveness = { latched: false };
    const lv = state.guardLiveness;
    const cron = await guardCron();
    if (cron.off) {
      // Precedence (23 Dec): a workflow with no schedule cannot have a liveness problem, whatever the
      // API says. Say the owner switched it off rather than reporting an unreadable surface.
      out.checks.push({ check: "guardLiveness", status: "off-by-owner", expected24h: 0, cron: null, via: cron.via, note: cron.note || "no schedule declared in freshness-guard.yml" });
      if (lv.latched) { lv.latched = false; lv.lastAlarmAt = null; }
    } else if (status !== 200 || !body) {
      out.checks.push({ check: "guardLiveness", status: "unreadable", error: `Actions API HTTP ${status}` });
    } else {
      const cutoff = Date.now() - 24 * 3600000;
      const in24 = runs.filter((r) => new Date(r.created_at).getTime() >= cutoff);
      const scheduled = runs.filter((r) => r.event === "schedule");
      const dispatched = runs.filter((r) => r.event !== "schedule");
      const counts = {
        scheduled24h: in24.filter((r) => r.event === "schedule").length,
        dispatched24h: in24.filter((r) => r.event !== "schedule").length,
        expected24h: cron.expected,
        cron: cron.cron || null,
        lastScheduled: scheduled[0] ? scheduled[0].created_at : null,
        lastDispatched: dispatched[0] ? dispatched[0].created_at : null,
        lastDispatchedRun: dispatched[0] ? `#${dispatched[0].run_number}` : null,
        atLeast: runs.length === 100 && in24.length === 100 ? 100 : undefined,
      };
      const now = Date.now();
      if (!scheduled.length) {
        out.checks.push({ check: "guardLiveness", status: lv.latched ? "dead-quiet" : "alarm", minsSince: null, alarmMin: GUARD_LIVENESS_ALARM_MIN, ...counts, note: "the guard has no scheduled run on record; only dispatched ones" });
        if (!lv.latched) { lv.latched = true; lv.lastAlarmAt = new Date(now).toISOString(); }
      } else {
        const newest = scheduled[0];
        const mins = Math.round((now - new Date(newest.created_at).getTime()) / 60000);
        const rec = {
          check: "guardLiveness",
          minsSince: mins,
          last: newest.created_at,
          lastRun: `#${newest.run_number} ${newest.event} ${newest.conclusion || newest.status}`,
          alarmMin: GUARD_LIVENESS_ALARM_MIN,
          ...counts,
        };
        // A queued or running SCHEDULED pass is a pass: judge the stall on the newest scheduled run
        // of any status. A dispatch-triggered run never enters this decision.
        const passing = newest.status === "queued" || newest.status === "in_progress";
        if (passing) {
          if (lv.latched) { lv.latched = false; lv.lastReArmAt = new Date(now).toISOString(); }
          out.checks.push({ ...rec, status: "fresh", inFlight: `#${newest.run_number} ${newest.status}` });
        } else if (mins > GUARD_LIVENESS_ALARM_MIN) {
          if (!lv.latched) {
            lv.latched = true;
            lv.lastAlarmAt = new Date(now).toISOString();
            out.checks.push({ ...rec, status: "alarm", note: `the guard has not passed on its cron in ${mins} minutes against a ${GUARD_LIVENESS_ALARM_MIN}-minute alarm line; the two gold builds are running on whatever else is dispatching them` });
          } else {
            out.checks.push({ ...rec, status: "dead-quiet", alarmedAt: lv.lastAlarmAt, note: `still dead, ${mins} minutes since the last scheduled pass; already alarmed at ${lv.lastAlarmAt}, silent until it passes and stalls again` });
          }
        } else {
          if (lv.latched) { lv.latched = false; lv.lastReArmAt = new Date(now).toISOString(); }
          out.checks.push({ ...rec, status: "fresh" });
        }
      }
    }
    if (out.checks.some((c) => c.check === "guardLiveness" && c.status === "alarm")) {
      log({ ts: out.at, kind: "guard-liveness-alarm", detail: out.checks.find((c) => c.check === "guardLiveness") });
    }
  }

  const jobsChannel = await readChannel("emaratijob");
  const dealsChannel = await readChannel("uaejobsss");
  const stamp = await readBuildStamp();

  // 1. Build & deploy — every 3h at :17. Visible proof is the build stamp on the live page.
  if (!stamp.ok) out.checks.push({ check: "deploy", status: "unreadable", error: stamp.error });
  else {
    const age = hoursBetween(stamp.at, new Date());
    if (age > 4) out.actions.push(await dispatch("deploy", `build stamp ${stamp.at.toISOString()} is ${age.toFixed(1)}h old`, state, stamp.at, null, { ageH: age, thresholdH: 4 }));
    else out.checks.push({ check: "deploy", status: "fresh", ageH: Number(age.toFixed(2)), stamp: stamp.at.toISOString() });
  }

  // 2. Gold price card — backstop, not a peer. Main's decision, 13 Dec: the growth agent's
  //    half-hourly slot wake (wakeschedule-01M9NKWRMJC33C72FVAQRYBESF) is the primary dispatcher
  //    because the slots are three-hourly and readers expect the card near the slot. But that wake
  //    dropped a slot silently at 16:05Z the same day, so a slow net sits under it: this pass fires
  //    only when a slot has been unposted for more than 45 minutes, which in the normal case the
  //    primary has already covered.
  //
  //    The id here was wrong for months' worth of notes and is worth remembering: it was 403587261,
  //    which is twitter.yml ("Gold prices to X"), not telegram.yml (403547630). The check read the
  //    Telegram channel and dispatched the parked X poster; it fired once at 16:35Z and failed.
  //    Never take a workflow id from a note: resolve it against /actions/workflows and match the path.
  if (!jobsChannel.ok) out.checks.push({ check: "priceCard", status: "unreadable", error: jobsChannel.error });
  else {
    const now = new Date();
    // Six slots, the same list telegram.mjs runs (02:00/06:00/10:00/14:00/18:00/22:00 UTC).
    // This was hardcoded to [4,10,16] - the old three-slot schedule - so from 20:04Z to 04:03Z
    // it computed no slot at all and reported "no slot passed yet today": blind to the 02:00Z
    // slot on 28 Dec, which is why the backstop said nothing while the card was missing.
    const slot = ["02:00", "06:00", "10:00", "14:00", "18:00", "22:00"]
      .map((s) => { const [h, mi] = s.split(":").map(Number); const d = new Date(now); d.setUTCHours(h, mi, 0, 0); return d; })
      .filter((d) => d <= now)
      .pop() || (() => { const d = new Date(now); d.setUTCDate(d.getUTCDate() - 1); d.setUTCHours(22, 0, 0, 0); return d; })();
    const cards = jobsChannel.posts.filter((p) => p.text.includes("أسعار الذهب اليوم"));
    const last = cards[cards.length - 1];
    let row = null;
    let closedRow = null;
    let stateRead = "ok";
    let statePosts = [];
    let slotKey = null;
    if (slot) {
      // The poster keys the row by the Dubai date of the slot, so a 22:00Z slot is the next day there.
      slotKey = `${slot.toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" })}:${slot.toISOString().slice(11, 16)}`;
      try {
        // Cache-busted: raw.githubusercontent.com serves a five-minute-old copy otherwise, and this read
        // decides whether a backstop dispatch is needed at all.
        const body = await readStateJson(fetch, PRICE_STATE_URL);
        statePosts = body.posts || [];
        // Only a row with no status is a card (telegram.mjs plan). A "skipped / superseded" row is
        // a decision, not a send, and reading it as one is what hid the missing 02:00Z card.
        const anyRow = statePosts.find((p) => p.key === slotKey) || null;
        row = anyRow && !anyRow.status ? anyRow : null;
        if (anyRow && anyRow.status === "skipped" && /closed day/i.test(anyRow.reason || "")) closedRow = anyRow;
      } catch (e) {
        stateRead = `unreadable: ${e.message}`;
      }
    }
    const onChannel = Boolean(last && slot && last.ts >= slot);
    let duty = null;
    let dutyError = null;
    if (slot && !onChannel && !row && stateRead === "ok") {
      try {
        const rule = await loadPriceStateRule();
        duty = rule.slotDuty(statePosts, slot.toISOString().slice(0, 10), slotKey, slot.toISOString());
      } catch (e) {
        dutyError = e.message;
      }
    }
    if (!slot) out.checks.push({ check: "priceCard", status: "no slot passed yet today" });
    else if (closedRow) out.checks.push({ check: "priceCard", status: "not-due", slot: slot.toISOString(), reason: closedRow.reason });
    else if (onChannel || row) {
      out.checks.push({ check: "priceCard", status: "fresh", slot: slot.toISOString(), state_message: row ? row.message_id : null, last: last ? last.ts.toISOString() : null, stateRead });
    } else if (duty && duty.duty === "not-due") {
      // Intentionally skipped, not missed. Dispatching here would burn a run to publish nothing and
      // would flatter the covered count with a green run that posted no card.
      out.checks.push({ check: "priceCard", status: "not-due", slot: slot.toISOString(), reason: duty.reason });
    } else if (stateRead !== "ok" || dutyError) {
      // Without the state or the rule there is no way to tell a skip from a hole, so this pass holds
      // rather than guessing. A held pass is visible; a wrong dispatch is not.
      out.checks.push({ check: "priceCard", status: "held", slot: slot.toISOString(), reason: stateRead !== "ok" ? stateRead : `rule unreadable: ${dutyError}` });
    } else {
      const mins = (now - slot) / 60000;
      if (mins < PRICE_BACKSTOP_MIN) {
        out.checks.push({ check: "priceCard", status: "backstop-waiting", slot: slot.toISOString(), minsSinceSlot: Math.round(mins), stateRead });
      } else {
        out.actions.push(await dispatch("priceCard", `slot ${slot.toISOString()} unposted for ${Math.round(mins)} min; state row has no entry (${stateRead})`, state));
      }
    }
  }

  // 3. KSA deals — hourly at :07 with a 50-minute minimum gap, posting to @uaejobsss.
  //    A quiet channel is not a fault: ksa-deals.mjs posts only from data/ksa-deals-queue.json when a
  //    card's send_at is due and has not expired, and prints "Nothing due." otherwise. On 13 Dec the
  //    channel had been quiet 15.5h and run #134's log said exactly that, so treating channel age as
  //    staleness dispatched a workflow that had nothing to post. Judge on the queue instead.
  if (!dealsChannel.ok) out.checks.push({ check: "deals", status: "unreadable", error: dealsChannel.error });
  else {
    const age = hoursBetween(dealsChannel.latest.ts, new Date());
    let due = null;
    try {
      const items = await readDealsQueue();
      const now = new Date();
      // Main, 26 Dec: the poster's own rule is the only definition of "due" that matters, and the
      // poster reads `status === "queued"` and nothing else (ksa-deals.mjs line 61). This filter used
      // "not sent" instead, which counted a card the owner had explicitly SKIPPED as still due: the
      // 11:00 Riyadh tip marked skipped on 26 Dec kept its send_at and its next-day expiry, so every
      // pass saw one card due and dispatched a poster that answered "Nothing due." - the dispatch was
      // wrong, not the poster. Canceled and expired cards were in the same bucket. Mirror the poster:
      // queued only, and keep the expiry test so a queued card past validity is the promise alarm's job.
      due = items.filter((it) => {
        if (it.status !== "queued" || it.sent_at) return false;
        const sendAt = it.send_at ? new Date(it.send_at) : null;
        const expireAt = it.expire_at ? new Date(it.expire_at) : null;
        return sendAt && sendAt <= now && (!expireAt || expireAt >= now);
      });
      const now2 = new Date();
      const unsent = items.filter((it) => !(it.status === "sent" || it.sent_at));
      const expired = unsent.filter((it) => it.expire_at && new Date(it.expire_at) < now2);
      const future = unsent
        .filter((it) => it.send_at && new Date(it.send_at) > now2)
        .sort((a, b) => new Date(a.send_at) - new Date(b.send_at));
      out.dealsQueue = {
        total: items.length,
        sent: items.length - unsent.length,
        due: due.length,
        expired: expired.length,
        future: future.length,
        next_at: future.length ? future[0].send_at : null,
      };
    } catch (e) {
      out.checks.push({ check: "deals", status: "unreadable", error: `deals queue: ${e.message}`, ageH: Number(age.toFixed(2)) });
      due = null;
    }
    if (due === null) { /* recorded as unreadable; dispatch nothing */ }
    else if (!due.length) out.checks.push({ check: "deals", status: "nothing-due", ageH: Number(age.toFixed(2)), queue: out.dealsQueue, last: dealsChannel.latest.ts.toISOString() });
    else {
      // A due card is the work signal; channel age is not. What decides whether to dispatch is the
      // poster's own clock: a run inside the gap window either posted the card or hit the anti-flood
      // gap, and firing again would only race it. Past the window, a card still due means the cron is
      // not firing, which is the failure this check exists to repair.
      const newestDue = Math.max(...due.map((it) => Date.parse(it.send_at)));
      const poster = await dealsPosterState(DEALS_RUN_GAP_MIN);
      const minsTxt = Number.isFinite(poster.mins) ? `${Math.round(poster.mins)} min` : "no run on record";
      if (poster.busy) {
        out.checks.push({ check: "deals", status: "poster-running", run: poster.busy, minsSinceRun: Math.round(poster.mins), queue: out.dealsQueue });
      } else if (poster.recent) {
        out.checks.push({ check: "deals", status: "poster-ran-recently", run: poster.run, minsSinceRun: Math.round(poster.mins), marker: poster.marker || undefined, queue: out.dealsQueue });
      } else {
        // No sinceWhen on purpose: the nothing-to-do marker gate must not decide this one, because a
        // run that posted a card and then logged a skip would suppress every later dispatch.
        out.actions.push(await dispatch("deals", `${due.length} queued card(s) due (newest send_at ${new Date(newestDue).toISOString()}) and no ksa-deals run in ${minsTxt} (last ${poster.run || "none"} ${poster.conclusion || ""})`, state));
      }
    }
  }

  // 3b. KSA deals producer — appends the day's cards at 05:20 Riyadh (02:20Z). Its cron had never
  //     fired once as of 14 Dec, so this asks the queue instead of the run list: does today's Riyadh
  //     date hold any card at all? Before 06:00 Riyadh the answer is supposed to be no, which is a
  //     different fact from "the producer did not run" and is reported as not-due-yet, because a run
  //     list shows those two as the same thing.
  {
    const now = new Date();
    const riyadh = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const riyadhToday = riyadh(now);
    const opens = new Date(`${riyadhToday}T06:00:00+03:00`);
    let todayCards = null;
    try {
      const items = await readDealsQueue();
      todayCards = items.filter((it) => it.send_at && riyadh(new Date(it.send_at)) === riyadhToday);
    } catch (e) {
      out.checks.push({ check: "dealsProducer", status: "unreadable", error: `deals queue: ${e.message}` });
    }
    if (todayCards !== null) {
      if (todayCards.length) {
        out.checks.push({ check: "dealsProducer", status: "cards-queued", riyadhDate: riyadhToday, cards: todayCards.map((c) => c.id) });
      } else if (now < opens) {
        out.checks.push({ check: "dealsProducer", status: "not-due-yet", riyadhDate: riyadhToday, opens_at: opens.toISOString() });
      } else {
        out.actions.push(await dispatch("dealsProducer", `no card queued for ${riyadhToday} and it is past 06:00 Riyadh`, state));
      }
    }
  }

  // 4. Mobiles & Tools daily digest — slots 12:00-14:30Z for a 15:00 Cairo target.
  //    The channel is the truth; the state row is only a cross-check.
  //
  //    The Cairo date rolls over at 22:00Z, so between then and 12:00Z the new day's digest does not
  //    exist yet and must not be dispatched. Without this gate the check fired at 00:42 Cairo on 14 Dec
  //    for a digest due 15:00 that day; mobiles-digest.mjs would not have skipped it either, because
  //    its own guard only compares the Cairo date, so it would have posted the day's digest 14 hours
  //    early and then the real 15:00 slot would have skipped as already posted. The run was cancelled.
  // 4. Mobiles & Tools daily digest — RULE REMOVED 27 Dec 2026 (Main, 10:40).
  // The channel it posts to became the UAE-gold channel and the owner stopped this post. A dispatch
  // bypasses a commented-out cron step, so a rule here would put the digest back on the channel every
  // time it went stale. Reported for visibility, never dispatched.
  out.checks.push({ check: "mobiles", status: "disabled-by-owner", note: "mobiles-digest.yml posting step commented out by the owner; the guard must not dispatch it" });

  // 5. Telegram article post — RULE REMOVED 27 Dec 2026 (Main, 10:40).
  // The owner stopped articles on this channel; telegram-articles.yml's schedule is off by his decision.
  // On 27 Dec this rule dispatched it at 08:39Z and the post went out as message 8066, because
  // workflow_dispatch bypasses a disabled cron. Reported for visibility, never dispatched.
  out.checks.push({ check: "articles", status: "disabled-by-owner", note: "telegram-articles.yml stopped by the owner; the guard must not dispatch it" });

// Same check for the mobiles digest (Main, 26 Dec 12:45): mobiles-digest.mjs formats the post from
// https://mobiles.maelumatii.com/drops.json, so compare that feed's updatedAt with the last commit that
// touched mobiles-digest.mjs. Unreadable holds; a feed older than the code holds, with both timestamps.
async function mobilesBuildVsCode() {
  try {
    const [c, feed] = await Promise.all([
      ghRead("/repos/mahmoedrabso8-png/gold-site/commits?path=mobiles-digest.mjs&per_page=1"),
      fetch("https://mobiles.maelumatii.com/drops.json", { headers: { "cache-control": "no-cache" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const commit = Array.isArray(c.body) ? c.body[0] : null;
    const codeAt = commit && commit.commit && (commit.commit.committer || commit.commit.author) && (commit.commit.committer || commit.commit.author).date;
    const builtAt = feed && (feed.updatedAt || feed.generated_at);
    if (!codeAt) return { ok: false, error: `mobiles-digest.mjs commit unreadable (HTTP ${c.status})` };
    if (!builtAt) return { ok: false, error: "drops.json has no updatedAt" };
    return { ok: true, codeAt, builtAt, stale: Date.parse(builtAt) < Date.parse(codeAt) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

// The digest the poster would send, against the code that writes it. Main, 26 Dec 12:44: never decide
// "no digest" on a build older than the code. On 26 Dec the pass dispatched jobsDigest at 10:42:24Z
// against a digest.json built at 10:06:24Z, two minutes before the digest.mjs fix landed at 10:08Z, so
// the post went out with the old picker and no source count. If the served build predates the last
// commit that touched digest.mjs, hold and say so - do not dispatch.
async function digestBuildVsCode() {
  try {
    const [c, dres] = await Promise.all([
      ghRead("/repos/mahmoedrabso8-png/gulf-jobs/commits?path=digest.mjs&per_page=1"),
      fetch("https://jobs.maelumatii.com/digest.json", { headers: { "cache-control": "no-cache" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const commit = Array.isArray(c.body) ? c.body[0] : null;
    const codeAt = commit && commit.commit && (commit.commit.committer || commit.commit.author) && (commit.commit.committer || commit.commit.author).date;
    const builtAt = dres && dres.generated_at;
    if (!codeAt) return { ok: false, error: `digest.mjs commit unreadable (HTTP ${c.status})` };
    if (!builtAt) return { ok: false, error: "digest.json has no generated_at" };
    return { ok: true, codeAt, builtAt, stale: Date.parse(builtAt) < Date.parse(codeAt) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

  // 6. Jobs digest — RULE REMOVED 27 Dec 2026 (Main, 10:40).
  // jobs-digest.yml's posting step is commented out on origin by the owner's decision, and a dispatch
  // bypasses that. Reported for visibility, never dispatched.
  out.checks.push({ check: "jobsDigest", status: "disabled-by-owner", note: "jobs-digest.yml posting step commented out by the owner; the guard must not dispatch it" });

  // 7. qahwa-guide weekly deploy — cron 0 6 * * 1 (Monday 06:00Z). Pushes deploy the site several
  //    times a day, so this is not about a dark site: the weekly rebuild is the only deploy path that
  //    is not push-driven. Dispatch once when the most recent Monday slot has passed and no run of
  //    the workflow has been created since it. Any run counts, push or schedule, because a push
  //    deploy already rebuilt the site.
  {
    const now = new Date();
    const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    slot.setUTCDate(slot.getUTCDate() - ((now.getUTCDay() + 6) % 7));
    slot.setUTCHours(6, 0, 0, 0);
    if (now < slot) {
      out.checks.push({ check: "qahwaDeploy", status: "not-due-yet", opens_at: slot.toISOString() });
    } else {
      const { body } = await ghRead(`/repos/${WORKFLOWS.qahwaDeploy.repo}/actions/workflows/${WORKFLOWS.qahwaDeploy.id}/runs?per_page=20`);
      if (!body || !Array.isArray(body.workflow_runs)) {
        out.checks.push({ check: "qahwaDeploy", status: "unreadable", error: "run list unreadable" });
      } else {
        const since = body.workflow_runs.filter((x) => new Date(x.created_at) >= slot);
        if (since.length) {
          const newest = since.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
          // 14 Dec: counting a run says nothing about the surface. Hash the live page and compare it
          // with the hash stored at the previous pass; unchanged after a run is "unchanged-run", and a
          // fetch that fails is "unverified". Neither is reported as fresh.
          const sig = await surfaceSignature("https://qahwa.maelumatii.com/");
          const prevSig = state.qahwaSurface && state.qahwaSurface.hash;
          const base = { check: "qahwaDeploy", slot: slot.toISOString(), run: `#${newest.run_number} ${newest.event}`, at: newest.created_at };
          if (!sig.ok) out.checks.push({ ...base, status: "unverified", error: `surface unreadable: ${sig.error}` });
          else if (!prevSig) out.checks.push({ ...base, status: "unverified", note: "first hash recorded, nothing to compare against yet", hash: sig.hash.slice(0, 12) });
          else if (sig.hash === prevSig) out.checks.push({ ...base, status: "unchanged-run", note: "a run happened but the live page is byte-identical to the last pass", hash: sig.hash.slice(0, 12) });
          else out.checks.push({ ...base, status: "fresh", note: "live page changed since the last pass", hash: sig.hash.slice(0, 12) });
          if (sig.ok) state.qahwaSurface = { hash: sig.hash, at: new Date().toISOString() };
        } else {
          out.actions.push(await dispatch("qahwaDeploy", `weekly slot ${slot.toISOString()} passed with no run of the workflow since`, state));
        }
      }
    }
  }

  // 8. gulftools daily rebuild - 17 3 and 15 21 UTC, both firing the same two build-and-deploy jobs.
  //    The day is done when the workflow's own marker .last-build holds today's UTC date; the 21:15
  //    slot is the second attempt and needs no rule of its own. .last-build is the weakest kind of
  //    surface, because it says the job ran rather than that the sites built, so it is paired with a
  //    cheap live read of both sites and a disagreement is reported rather than resolved by choosing.
  {
    const now = new Date();
    const todayUtc = now.toISOString().slice(0, 10);
    const slot = new Date(`${todayUtc}T03:17:00Z`);
    const live = {};
    for (const [key, url] of [["tools", "https://tools.maelumatii.com/"], ["mawaqitak", "https://www.mawaqitak.tech/"]]) {
      try {
        const res = await fetch(url, { headers: { "user-agent": UA_BROWSER } });
        const body = await res.text();
        const m = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const title = ((m && m[1]) || "").trim();
        live[key] = { status: res.status, title: title.slice(0, 60) };
      } catch (e) {
        live[key] = { error: e.message };
      }
    }
    const liveBad = Object.entries(live).filter(([, v]) => v.error || v.status !== 200 || !v.title).map(([k]) => k);
    let marker = null;
    let markerErr = null;
    try {
      // A private repo, so the plain raw URL answers 404. The contents API with the raw media type is
      // the same file, authenticated.
      const res = await fetch(`https://api.github.com/repos/${WORKFLOWS.gulftools.repo}/contents/.last-build`, {
        headers: { authorization: `Bearer ${TOKEN}`, accept: "application/vnd.github.raw", "user-agent": "instinct-gold-guard/1.0" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      marker = (await res.text()).trim();
    } catch (e) {
      markerErr = e.message;
    }
    if (markerErr) out.checks.push({ check: "gulftools", status: "unreadable", error: `.last-build: ${markerErr}`, live });
    else if (marker === todayUtc && liveBad.length) out.checks.push({ check: "gulftools", status: "disagreement", marker, today: todayUtc, bad: liveBad, live, note: "marker says today is built, live site is not answering cleanly" });
    else if (marker !== todayUtc && now >= slot && liveBad.length) out.checks.push({ check: "gulftools", status: "disagreement", marker, today: todayUtc, bad: liveBad, live, note: "not built today and the live site is already bad; a rebuild may not be the fix" });
    else if (marker === todayUtc) out.checks.push({ check: "gulftools", status: "fresh", marker, live });
    else if (now < slot) out.checks.push({ check: "gulftools", status: "not-due-yet", marker, opens_at: slot.toISOString(), live });
    else out.actions.push(await dispatch("gulftools", `.last-build holds ${marker || "nothing"} but today is ${todayUtc} and the 03:17Z slot has passed`, state));
  }

  const sent = out.actions.filter((a) => ["dispatched", "error", "cap"].includes(a.action));
  const busy = out.actions.filter((a) => a.action === "skip-busy");
  const unreadable = out.checks.filter((c) => c.status === "unreadable");
  // 14 Dec: a count of checks cannot answer "what stayed stale across three passes". The pass now
// stores every check with its status and the reason string that produced it.
log({ ts: out.at, kind: "pass", dry: DRY || undefined, checks: out.checks.map((c) => ({ check: c.check, status: c.status, reason: c.reason || c.note || c.error || undefined, at: c.at || undefined })), actions: out.actions });
// State is written every pass, not only on a dispatch: the qahwa surface hash is only useful if the
// next pass can compare against it.
saveState(state);
  console.log(JSON.stringify(out, null, 1));
  const alarms = out.checks.filter((c) => c.status === "alarm");
  if (!out.actions.length && !unreadable.length && !alarms.length) console.log("nothing to report");
  if (alarms.length) console.log(`ALARM: ${alarms.map((c) => `${c.check}${Number.isFinite(c.minsSince) ? ` ${c.minsSince}m since the last pass` : " no run on record"}`).join(", ")} - report to Main on this pass, whatever else it found`);
  // The chronic fact, every pass, alarm or not: a dead cron should read as a number, not as a gap
  // in the output that somebody has to notice.
  const gl = out.checks.find((c) => c.check === "guardLiveness");
  if (gl && gl.status !== "unreadable") {
    const of = Number.isFinite(gl.expected24h) ? ` of ${gl.expected24h}` : "";
    const cronTxt = gl.cron ? ` (cron ${gl.cron})` : "";
    const lastSched = gl.lastScheduled ? `, last scheduled pass at ${gl.lastScheduled} (${gl.minsSince}m ago)` : ", no scheduled pass on record";
    const lastDisp = gl.lastDispatched ? `; last dispatch-triggered run ${gl.lastDispatchedRun} at ${gl.lastDispatched} (${gl.dispatched24h} in 24h, not counted as passes)` : "; no dispatch-triggered run";
    // scheduled24h is absent when liveness settles on off-by-owner (no cron to count). Printing
    // "undefined" there is a bug that was invisible while the pass exited early on the 401.
    const n24 = Number.isFinite(gl.scheduled24h) ? gl.scheduled24h : 0;
    console.log(`GUARD: ${n24}${gl.atLeast ? "+" : ""} scheduled passes in the last 24h${of}${cronTxt}${lastSched}${lastDisp}`);
  }
  const deadQuiet = out.checks.find((c) => c.status === "dead-quiet");
  if (deadQuiet) console.log(`NOTE: guard still dead (${deadQuiet.minsSince}m), already alarmed at ${deadQuiet.alarmedAt} - quiet by design until it passes and stalls again`);
  if (unreadable.length) console.log(`ATTENTION: unreadable-surface (${unreadable.map((c) => c.check).join(", ")}) - held, nothing dispatched for those`);
  const disagree = out.checks.filter((c) => c.status === "disagreement");
  if (disagree.length) console.log(`ATTENTION: disagreement (${disagree.map((c) => c.check).join(", ")}) - two surfaces disagree, nothing dispatched on a guess`);
  if (busy.length) console.log(`NOTE: skipped, run already in flight (${busy.map((a) => a.workflow).join(", ")})`);
  if (DRY && sent.length) console.log("DRY RUN: would dispatch, nothing sent");
  else if (sent.length) {
    // A dispatch that comes back 401 is not a dispatch. Saying "dispatched" for it is how a dead
    // credential reads as a working pass (Main, 26 Dec: the pass sees real gaps again, so this line
    // has to tell the two apart).
    const failed = sent.filter((a) => a.action === "error" || Number(a.status) >= 400);
    const done = sent.filter((a) => !(a.action === "error" || Number(a.status) >= 400));
    if (done.length) console.log(`ATTENTION: dispatched (${done.map((a) => `${a.workflow}:${a.action}`).join(", ")})`);
    if (failed.length) console.log(`BLOCKED: dispatch FAILED for ${failed.map((a) => `${a.workflow} (HTTP ${a.status})`).join(", ")} - the pass saw a real gap and could not close it. That is the dead credential, not a quiet pass.`);
  }
}

main().catch((e) => {
  console.error("gold-guard failed:", e && e.message);
  process.exit(1);
});
