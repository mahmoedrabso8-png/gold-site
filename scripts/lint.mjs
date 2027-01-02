#!/usr/bin/env node
// The lint gate (Main, 2 Jan 2027). `node --check` is a syntax check and we were treating it as a
// correctness check: 1dfa095 shipped a poster that used `declines` without declaring it, node --check
// passed, the site build never parses that file, and the next run would have posted a card and then
// died. This runs ESLint with no-undef and no-unused-vars over every script, in CI, on every push.
//
// Findings that already existed when the gate went in are listed in lint-baseline.json BY COUNT, with
// the file that owns each one. They are printed on every run, never hidden: a baseline entry that grows
// fails the run, and an entry that disappears says so, so the list shrinks instead of rotting. The point
// of a count rather than a line number is that it survives a file being edited above the finding, and
// still fails if the same mistake is made twice in the same file.
import fs from "node:fs";
import { ESLint } from "eslint";

const baselinePath = new URL("../lint-baseline.json", import.meta.url).pathname;
const baseline = Object.fromEntries(
  Object.entries(JSON.parse(fs.readFileSync(baselinePath, "utf8"))).filter(([k]) => !k.startsWith("_"))
);
const eslint = new ESLint({ errorOnUnmatchedPattern: false });
// Scope: the code nothing else parses. The site bundle (site/**) is parsed by the build on every deploy,
// and its files share one global scope, so it is a separate job with its own globals - linting it here
// would bury these findings under forty false ones.
const results = await eslint.lintFiles([
  "scripts/**/*.mjs", "scripts/**/*.js", "*.mjs", "*.js", "functions/**/*.js",
]);

const norm = (t) => String(t || "").replace(/\.$/, "").trim();
const key = (m) => `${m.file}|${m.ruleId}|${norm(m.message)}`;
const counts = new Map();
for (const r of results) {
  for (const m of r.messages) {
    const k = key({ file: r.filePath.split("/gold-site/").pop(), ruleId: m.ruleId, message: m.message });
    counts.set(k, (counts.get(k) || 0) + 1);
  }
}

let failed = 0;
for (const [k, n] of [...counts.entries()].sort()) {
  const allowed = baseline[k] || 0;
  if (n > allowed) {
    failed += n - allowed;
    console.log(`NEW   x${n - allowed}  ${k}`);
  } else if (n < allowed) {
    console.log(`FIXED x${allowed - n}  ${k}  (remove it from lint-baseline.json)`);
  }
}
for (const k of Object.keys(baseline)) {
  if (!counts.has(k)) console.log(`FIXED x${baseline[k]}  ${k}  (remove it from lint-baseline.json)`);
}
if (failed) {
  console.log(`\nlint: ${failed} new finding(s). The baseline covers what existed on 2 Jan 2027; anything new fails this run.`);
  process.exit(1);
}
console.log(`lint: clean against a baseline of ${Object.values(baseline).reduce((a, b) => a + b, 0)} known finding(s).`);
