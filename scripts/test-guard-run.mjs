// Red/green proof for the guard launcher (Main, 31 Dec 2026).
// Three cases, all against temp files, so nothing here can dispatch:
//   target exits 0 -> pass through, no ATTENTION
//   target missing -> ATTENTION naming the path, non-zero exit
//   target throws  -> ATTENTION naming the exit, non-zero exit
// --legacy runs the same three cases the old way (node <target> directly), which is the red side:
// a missing guard produces no ATTENTION line at all.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const legacy = process.argv.includes("--legacy");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guardrun-"));

const okFile = path.join(dir, "ok.mjs");
fs.writeFileSync(okFile, 'console.log("pass ran");\n');
const throwFile = path.join(dir, "throw.mjs");
fs.writeFileSync(throwFile, 'throw new Error("boom");\n');
const missing = path.join(dir, "absent.mjs");

function run(target) {
  const argv = legacy
    ? [target]
    : [path.join(here, "guard-run.mjs"), target];
  const r = spawnSync(process.execPath, argv, { encoding: "utf8" });
  return { status: r.status, out: `${r.stdout || ""}${r.stderr || ""}` };
}

const cases = [
  { name: "target exits 0 passes through", target: okFile, wantStatus: 0, wantAttention: false },
  { name: "target missing is loud and non-zero", target: missing, wantStatus: "nonzero", wantAttention: true, wantText: "guard missing" },
  { name: "target that throws is loud and non-zero", target: throwFile, wantStatus: "nonzero", wantAttention: true, wantText: "guard failed" },
];

let failed = 0;
for (const c of cases) {
  const r = run(c.target);
  const attention = r.out.includes("ATTENTION:");
  const statusOk = c.wantStatus === "nonzero" ? r.status !== 0 : r.status === c.wantStatus;
  const textOk = !c.wantText || r.out.includes(c.wantText);
  const ok = statusOk && attention === c.wantAttention && textOk;
  if (!ok) failed++;
  const line = (r.out.split("\n").find((l) => l.startsWith("ATTENTION:")) || "").slice(0, 110);
  console.log(`${ok ? "PASS" : "FAIL"} ${c.name}: exit ${r.status}, attention ${attention}${line ? ` | ${line}` : ""}`);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(legacy ? `\n${failed} failing the old way - that is the red side` : `\n${failed} failing`);
process.exit(failed ? 1 : 0);
