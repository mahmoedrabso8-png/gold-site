// Site quality alarm (Main, 1 Jan 2027).
//
// Why this exists. On 1 January the Site quality checks suite went red at 22:07Z on a real defect -
// the slot self-check refused a legitimate supersede - and stayed red for a day. The deploy on the
// same commit went green, because nothing depends on the suite, so a red check sat beside a green
// deploy and nobody read it. Main: "a red check nobody reads is not a check." This turns the suite's
// conclusion into one line when it fails, twelve hours of silence, and one line when it clears.
//
// It is an alarm, not a gate: a test defect must not block a site deploy, which is the opposite
// failure from the one we are guarding against.
//
// Kept pure and separate so the test can drive it with a stub run list and assert the shape without
// a network call or a dispatch being reachable at all.
export const QUALITY_REALARM_MS = 12 * 36e5;

// What counts as "the suite failed". A cancelled or skipped run is not a verdict about the code: it
// says the run did not happen, and alarming on it would train us to ignore the line. A timed-out or
// startup-failed run did not check anything, so it does count - the suite is not protecting anything
// in either case.
export const FAILING_CONCLUSIONS = ["failure", "timed_out", "startup_failure"];

// The newest run that actually reached a conclusion. A run still in progress is not a verdict, and
// treating the newest row as the answer would silence a real failure every time a re-run started.
export function newestCompletedRun(runs) {
  const done = (Array.isArray(runs) ? runs : [])
    .filter((r) => r && r.status === "completed" && r.conclusion)
    .filter((r) => Number.isFinite(Date.parse(r.created_at)));
  if (!done.length) return null;
  return done.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
}

export function qualityLine(run, since) {
  const sha = String(run.head_sha || "").slice(0, 9);
  const url = run.html_url ? ` ${run.html_url}` : "";
  return `ALARM: site-quality-failed - Site quality checks run ${run.id} concluded ${run.conclusion} on ${sha} at ${run.created_at}, failing since ${since}. Nothing depends on the suite, so a green deploy beside it says nothing; this alarm repeats at most every 12 hours and prints one line when it clears.${url}`;
}

export function qualityClearLine(run, since) {
  const sha = String(run.head_sha || "").slice(0, 9);
  return `SITE QUALITY CLEARED: Site quality checks run ${run.id} concluded ${run.conclusion} on ${sha} at ${run.created_at}, after failing since ${since}; this line prints once.`;
}

// The step, in the same shape as the dispatch-auth alarm so there is one pattern to read.
// state: { failingSince: ISO|null, lastAlarmedAt: ISO|null }
export function qualityStep({ now, failingSince, lastAlarmedAt, failing, run }) {
  if (failing) {
    const since = failingSince || (run && run.created_at) || new Date(now).toISOString();
    if (!failingSince) {
      return { action: "alarm", state: { failingSince: since, lastAlarmedAt: new Date(now).toISOString() } };
    }
    const last = Date.parse(lastAlarmedAt || 0);
    if (!Number.isFinite(last) || now - last >= QUALITY_REALARM_MS) {
      return { action: "alarm", state: { failingSince: since, lastAlarmedAt: new Date(now).toISOString() } };
    }
    return { action: "quiet", state: { failingSince: since, lastAlarmedAt: lastAlarmedAt || null } };
  }
  if (failingSince) {
    return { action: "clear", state: { failingSince: null, lastAlarmedAt: null } };
  }
  return { action: "none", state: { failingSince: null, lastAlarmedAt: null } };
}

// One call the guard makes: a run list in, a decision and at most one line out.
export function qualityVerdict({ now, runs, state }) {
  const prev = state || {};
  const run = newestCompletedRun(runs);
  if (!run) {
    // No completed run at all. That is not a pass: it is an absence, and it must not clear an alarm
    // that was already raised, because the suite is still not protecting anything.
    return { action: "no-run", state: { failingSince: prev.failingSince || null, lastAlarmedAt: prev.lastAlarmedAt || null }, run: null, line: "" };
  }
  const failing = FAILING_CONCLUSIONS.includes(String(run.conclusion));
  const step = qualityStep({ now, failingSince: prev.failingSince || null, lastAlarmedAt: prev.lastAlarmedAt || null, failing, run });
  let line = "";
  if (step.action === "alarm") line = qualityLine(run, step.state.failingSince);
  else if (step.action === "clear") line = qualityClearLine(run, prev.failingSince);
  return { action: step.action, state: step.state, run: { id: run.id, conclusion: run.conclusion, head_sha: run.head_sha, created_at: run.created_at }, line };
}
