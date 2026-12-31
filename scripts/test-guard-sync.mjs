// Proof for the guard sync line (Main, 31 Dec 2026). Pure: two temp files, no network, no dispatch.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncWarning, repoCopyFor, sha1File } from "./guard-sync.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sync-"));
const a = path.join(dir, "running.mjs");
const b = path.join(dir, "repo.mjs");
fs.writeFileSync(a, "same bytes\n");
fs.writeFileSync(b, "same bytes\n");

const cases = [];
cases.push(["identical copies print nothing", syncWarning(a, b), null]);
fs.writeFileSync(b, "different bytes\n");
const w = syncWarning(a, b);
cases.push(["different copies warn with both hashes", w, w && w.includes(sha1File(a)) && w.includes(sha1File(b)) && w.startsWith("ATTENTION: guard copy out of sync")]);
cases.push(["missing repo copy warns instead of passing silently", syncWarning(a, path.join(dir, "nope.mjs")), (() => { const m = syncWarning(a, path.join(dir, "nope.mjs")); return m && m.startsWith("ATTENTION: guard sync unknown"); })()]);
cases.push(["the repo copy has nothing to compare against itself", repoCopyFor(b), null]);

let failed = 0;
for (const [name, got, want] of cases) {
  const ok = want === null ? got === null : Boolean(want) && got !== null;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: got ${JSON.stringify(got)}`);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${failed} failing`);
process.exit(failed ? 1 : 0);
