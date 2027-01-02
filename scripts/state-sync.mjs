#!/usr/bin/env node
// Durable home for the keeper's state (Main, 2 Jan 2027, after growth found that /home/sandbox is
// restored from a snapshot when the sandbox pauses: writes since the snapshot are lost, and a lost row
// does not announce itself - the file simply reports a smaller number as if it were the whole).
//
// So the ledger, the timing recorder, the pass log, the backstop record and the latches are COMMITTED
// here, at state/ in this repo, on every pass that writes them. The copy in /home/sandbox/.state is a
// cache: it is what the running code appends to, and it is never allowed to shrink the committed file.
//
// The merge is additive on purpose. If the sandbox reverts, the local file loses rows and a plain copy
// would overwrite the committed rows with the shorter local one - the exact silent loss this exists to
// prevent. So: lines already committed are kept, local lines not yet present are appended, and nothing
// is ever removed. A JSON state file merges by key, with the local value winning for keys it has.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const STATE_DIR = "/home/sandbox/.state";
const CLONE = "/home/sandbox/state-repo";
const REPO = "https://github.com/mahmoedrabso8-png/gold-site.git";
const TOKEN = (() => { try { return fs.readFileSync("/home/sandbox/.vault/github-repo-push-token-a29db9/password", "utf8").trim(); } catch { return ""; } })();
const FILES = [
  "slot-ledger.jsonl",
  "slot-pass-timing.jsonl",
  "guard-passes.jsonl",
  "backstop-dispatches.jsonl",
  "night-tally.json",
  "deals-guard.json",
  "slot-landing-times.md",
];
// Records as well as instruments (Main, 2 Jan 2027): a GSC snapshot re-read tomorrow is not the same
// record, because the report's window and data date move. Today's read is the only copy of today.
const GLOBS = [/^gsc-.*\.(json|md)$/, /^.*report.*\.md$/, /^saudi-gold-pages-retired.*\.md$/, /^slot-landing-times\.md$/];
for (const name of fs.readdirSync(STATE_DIR)) {
  if (!FILES.includes(name) && GLOBS.some((re) => re.test(name))) FILES.push(name);
}

function git(args, opts = {}) {
  return execFileSync("git", args, { cwd: CLONE, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000, ...opts });
}

function ensureClone() {
  if (!fs.existsSync(`${CLONE}/.git`)) {
    fs.mkdirSync(CLONE, { recursive: true });
    execFileSync("git", ["clone", "--depth", "1", "--branch", "main", REPO, CLONE], { stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
  }
  git(["fetch", "--depth", "1", "origin", "main"]);
  git(["reset", "--hard", "FETCH_HEAD"]);
}

function mergeLines(committed, local) {
  const have = new Set(committed.map((l) => l.trim()).filter(Boolean));
  const added = local.filter((l) => l.trim() && !have.has(l.trim()));
  return { lines: [...committed.filter((l) => l.trim()), ...added], added: added.length };
}

function mergeJson(base, over) {
  if (Array.isArray(base) && Array.isArray(over)) {
    const seen = new Set(base.map((x) => JSON.stringify(x)));
    return [...base, ...over.filter((x) => !seen.has(JSON.stringify(x)))];
  }
  if (base && over && typeof base === "object" && typeof over === "object" && !Array.isArray(base) && !Array.isArray(over)) {
    const out = { ...base };
    for (const [k, v] of Object.entries(over)) out[k] = k in base ? mergeJson(base[k], v) : v;
    return out;
  }
  return over === undefined ? base : over;
}

const summary = [];
try {
  ensureClone();
  fs.mkdirSync(path.join(CLONE, "state"), { recursive: true });
  for (const name of FILES) {
    const localPath = path.join(STATE_DIR, name);
    if (!fs.existsSync(localPath)) continue;
    const repoPath = path.join(CLONE, "state", name);
    const local = fs.readFileSync(localPath, "utf8");
    const committed = fs.existsSync(repoPath) ? fs.readFileSync(repoPath, "utf8") : "";
    if (name.endsWith(".jsonl") || name.endsWith(".md")) {
      const m = mergeLines(committed.split("\n"), local.split("\n"));
      fs.writeFileSync(repoPath, m.lines.join("\n") + (m.lines.length ? "\n" : ""));
      summary.push(`${name}+${m.added}`);
    } else {
      let base = {};
      let over = {};
      try { base = JSON.parse(committed || "{}"); } catch { base = {}; }
      try { over = JSON.parse(local); } catch { continue; }
      const merged = mergeJson(base, over);
      const next = JSON.stringify(merged, null, 1) + "\n";
      fs.writeFileSync(repoPath, next);
      summary.push(`${name}${next === committed ? "=" : "~"}`);
    }
  }
  git(["add", "state"]);
  let changed = true;
  try { git(["diff", "--cached", "--quiet"]); changed = false; } catch { changed = true; }
  if (!changed) {
    console.log(`state-sync: nothing new (${summary.join(" ")})`);
    process.exit(0);
  }
  git(["-c", "user.email=keeper@maelumatii.com", "-c", "user.name=jobs keeper", "commit", "-q", "-m", `state: keeper snapshot ${new Date().toISOString()}`]);
  const sha = git(["rev-parse", "--short", "HEAD"]).trim();
  const url = TOKEN ? REPO.replace("https://", `https://x-access-token:${TOKEN}@`) : REPO;
  for (let i = 1; i <= 3; i++) {
    try {
      git(["pull", "--rebase", "-q", url, "main"]);
      git(["push", "-q", url, "HEAD:main"]);
      console.log(`state-sync: committed state/ at ${sha} (${summary.join(" ")})`);
      process.exit(0);
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, i * 2000));
    }
  }
} catch (e) {
  console.log(`ATTENTION: state-sync-failed - ${String(e.stderr || e.message || "").trim().split("\n").slice(-1)[0].slice(0, 200)}; the sandbox copy is unsynced`);
  process.exit(0); // a state sync failure must not turn a good guard pass into a failed one
}
