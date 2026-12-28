// slot-tally.mjs — how many scheduled fires GitHub actually delivered, per workflow, per day.
//
// Why: on 19 Dec 2026 three slots were lost to GitHub's scheduler in one day and every one was
// invisible until a guard dispatched it. Main's ask: a count, not a feeling.
//
// WHAT IS COUNTED, AND WHAT IS DELIBERATELY NOT (corrected 19 Dec, after Main caught the first
// version counting a skipped card slot as a miss):
//
// This tallies only the workflows whose every scheduled fire is meant to publish something: a refresh,
// a build, an index. For those, a fire that did not happen is work that did not happen, and the number
// is honest at face value.
//
// Poster workflows are NOT counted here: the gold card, the two digests, the KSA deals poster and the
// article post. A poster asks for many fires to catch one slot (24 hourly fires for four cards, 28 for
// one digest), so counting its fires measures the retry machinery, not the promise. On 18 Dec the
// poster workflows' fire line read "61 missed" while every due slot that day was delivered - and on
// 19 Dec one of those "misses" was a slot the poster had correctly skipped because the market was
// closed. Their promise is checked where it can be seen: the card guard reads the poster's own state
// and rule, the deals guard reads the queue, and the digest guards read the posted state. A green run
// that published nothing must never be counted as a delivery, and a fire that was never needed must
// never be counted as a loss.
//
// Per workflow per UTC day:
//   expected  from the workflow's own cron lines, parsed here (nothing hardcoded)
//   own       runs GitHub started itself (event=schedule)
//   dispatch  runs started by a dispatch, with the guard's own share shown separately
//   missed    expected - own - dispatch, floored at zero
// "dispatch" counts every workflow_dispatch, including ones another workflow started (gold deploy is
// dispatched by content workflows dozens of times a day), so the guard's share is counted from the
// guard's own records. A number that silently credits the guard for someone else's run is the kind of
// number that wins an argument it should not win.

import crypto from "node:crypto";

const WORKFLOWS = [
  { repo: "mahmoedrabso8-png/gulf-jobs", file: "refresh.yml", label: "jobs refresh" },
  { repo: "mahmoedrabso8-png/gulf-jobs", file: "world.yml", label: "jobs world index" },
  { repo: "mahmoedrabso8-png/maelumatii-mobiles", file: "refresh.yml", label: "mobiles refresh" },
  { repo: "mahmoedrabso8-png/uae-jobs-site", file: "deploy.yml", label: "uaejobs deploy" },
  { repo: "mahmoedrabso8-png/gold-site", file: "deploy.yml", label: "gold deploy" },
  { repo: "mahmoedrabso8-png/gold-site", file: "saudigold.yml", label: "saudi gold build" },
  { repo: "mahmoedrabso8-png/gold-site", file: "uaegold.yml", label: "uae gold build" },
  { repo: "mahmoedrabso8-png/gold-site", file: "ksa-deals-daily.yml", label: "ksa deals producer" },
];

// Count the values a single cron field expands to: *, */n, a,b,c, a-b, a-b/n. Day, month and weekday
// are ignored: every one of these fires daily.
function countField(field, min, max) {
  let total = 0;
  for (const part of String(field).split(",")) {
    let step = 1;
    let range = part;
    if (part.includes("/")) {
      const [r, s] = part.split("/");
      range = r;
      step = Number(s);
      if (!Number.isFinite(step) || step < 1) return null;
    }
    let lo;
    let hi;
    if (range === "*") {
      lo = min;
      hi = max;
    } else if (range.includes("-")) {
      const [a, b] = range.split("-").map(Number);
      lo = a;
      hi = b;
    } else {
      lo = Number(range);
      hi = lo;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo < min || hi > max || hi < lo) return null;
    total += Math.floor((hi - lo) / step) + 1;
  }
  return total;
}

export function firesPerDay(cron) {
  const parts = String(cron).trim().split(/\s+/);
  if (parts.length < 5) return null;
  const minutes = countField(parts[0], 0, 59);
  const hours = countField(parts[1], 0, 23);
  if (minutes === null || hours === null) return null;
  return minutes * hours;
}

async function expectedPerDay(gh, repo, file) {
  const res = await gh(`https://api.github.com/repos/${repo}/contents/.github/workflows/${file}?ref=main`);
  if (res.status !== 200 || !res.body?.content) return { expected: null, note: `workflow file unreadable (${res.status})` };
  const text = Buffer.from(res.body.content, "base64").toString("utf8");
  // Only real cron entries: a commented-out schedule is not a schedule (twitter.yml carries three).
  const crons = [...text.matchAll(/^\s*-\s*cron:\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  let expected = 0;
  const unparsed = [];
  for (const c of crons) {
    const n = firesPerDay(c);
    if (n === null) unparsed.push(c);
    else expected += n;
  }
  return { expected, crons, unparsed };
}

async function dayRuns(gh, repo, file, day) {
  const own = { schedule: 0, workflow_dispatch: 0, other: 0, total: 0 };
  for (let page = 1; page <= 6; page++) {
    const res = await gh(`https://api.github.com/repos/${repo}/actions/workflows/${file}/runs?created=${day}&per_page=100&page=${page}`);
    const list = res.body?.workflow_runs || [];
    for (const r of list) {
      own.total++;
      if (r.event === "schedule") own.schedule++;
      else if (r.event === "workflow_dispatch") own.workflow_dispatch++;
      else own.other++;
    }
    if (list.length < 100) break;
  }
  return own;
}

// Tally one complete UTC day. Returns { day, lines, totals } and mutates nothing.
export async function tallyDay(gh, day) {
  const lines = [];
  const totals = { expected: 0, own: 0, dispatch: 0, missed: 0 };
  // The cron strings as they stand right now. "Expected" is read from the current schedule, so a day
  // that ran under different crons is not comparable with one that did not; the hash travels with the
  // day so a mixed day can be recognised instead of quietly averaged in. The schedules were cut on
  // 19 Dec 2026 (724 fires/day -> 173), so 18 and 19 Dec are mixed and 20 Dec is the first clean day.
  const cronList = [];
  for (const w of WORKFLOWS) {
    const { expected, unparsed, note, crons } = await expectedPerDay(gh, w.repo, w.file);
    if (crons) cronList.push(...crons);
    if (expected === null) {
      lines.push({ label: w.label, repo: w.repo, error: note });
      continue;
    }
    const runs = await dayRuns(gh, w.repo, w.file, day);
    const missed = Math.max(0, expected - runs.schedule - runs.workflow_dispatch);
    lines.push({
      label: w.label,
      repo: w.repo,
      file: w.file,
      expected,
      own: runs.schedule,
      dispatch: runs.workflow_dispatch,
      other: runs.other,
      missed,
      ...(unparsed && unparsed.length ? { unparsed } : {}),
    });
    totals.expected += expected;
    totals.own += runs.schedule;
    totals.dispatch += runs.workflow_dispatch;
    totals.missed += missed;
  }
  const schedulesHash = crypto.createHash("sha1").update(cronList.slice().sort().join("|")).digest("hex").slice(0, 12);
  return { day, lines, totals, schedulesHash, crons: cronList };
}

export function formatLines(t) {
  return t.lines
    .filter((r) => !r.error)
    .map((r) => `${r.label}: ${r.expected} scheduled, ${r.own} on its own, ${r.dispatch} by dispatch${r.guard !== undefined ? ` (${r.guard} by the guard)` : ""}, ${r.missed} missed`)
    .concat(t.lines.filter((r) => r.error).map((r) => `${r.label}: unreadable (${r.error})`));
}
