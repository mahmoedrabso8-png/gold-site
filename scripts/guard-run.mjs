#!/usr/bin/env node
// guard-run.mjs - the launcher for an interactive or ad-hoc pass.
//
// THE WAKES NO LONGER RUN THIS FILE (Main, 1 Jan 2027). They run /home/sandbox/guard/run.mjs, which
// lives outside every repository, refreshes a dedicated tree at /home/sandbox/guard/tree from
// origin/main before each pass, and then runs this launcher from there. The reason is in that file:
// while the wakes pointed here, the guard judged with whatever branch the interactive working tree had
// checked out, and on 1 Jan it ran a review branch for eleven minutes. This file stays as the thing the
// stable launcher calls, and for running a pass by hand when you know which tree you are in.
//
// Until today the wakes ran a by-hand copy of dispatch-guard.mjs sitting beside them, so a fix that
// was committed to the repo was not the fix that ran, and only a sync line stood between the two
// states. The wakes now run the committed file by path and this launcher makes a broken guard loud
// on the first pass instead of quiet: a missing target, a target that throws, or a pass that exits
// non-zero each print one ATTENTION line naming the error and exit non-zero, so a guard that stops
// working shows up as an alarm in the log rather than as a digest that quietly stops refreshing.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const first = process.argv[2];
const hasTarget = first && !first.startsWith("-");
const target = hasTarget ? path.resolve(first) : path.join(here, "dispatch-guard.mjs");
const args = process.argv.slice(hasTarget ? 3 : 2);

function loud(message, code) {
  console.log(`ATTENTION: ${message}`);
  process.exit(code);
}

if (!fs.existsSync(target)) {
  loud(`guard missing - ${target}: no such file, so no pass ran`, 3);
}

let r;
try {
  r = spawnSync(process.execPath, [target, ...args], { stdio: "inherit" });
} catch (e) {
  loud(`guard failed to start - ${target}: ${e.message}`, 4);
}
if (r.error) loud(`guard failed to start - ${target}: ${r.error.message}`, 4);
if (r.signal) loud(`guard killed by ${r.signal} - ${target}: no pass completed`, 5);
if (r.status !== 0) {
  loud(`guard failed - ${target}: exit ${r.status}, so this pass produced no result`, r.status || 6);
}
// Every pass that wrote state commits it to the repo before it ends (Main, 2 Jan 2027: /home/sandbox
// reverts to a snapshot, and a measurement that loses rows reports a smaller number as if it were the
// whole). The sync is additive and never blocks the pass; a failure prints and still exits 0.
try {
  spawnSync(process.execPath, [path.join(here, "state-sync.mjs")], { stdio: "inherit" });
} catch (e) {
  console.log(`ATTENTION: state-sync-failed - ${e.message}`);
}
process.exit(0);
