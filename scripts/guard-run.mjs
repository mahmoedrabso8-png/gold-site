#!/usr/bin/env node
// guard-run.mjs - the one entry point the wakes call (Main, 31 Dec 2026).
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
process.exit(0);
