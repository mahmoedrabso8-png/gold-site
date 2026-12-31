// Guard copy sync check (Main, 31 Dec 2026).
//
// The pass my wakes run is a by-hand copy of the repo file, and a fix that lives in the repo but not
// in the file that runs is indistinguishable from no fix. This prints a plain line when the two
// differ, with both hashes, and prints nothing when they match. It never refuses to run: the pass
// still does its work, and the line is what a reader sees in the log.
import fs from "node:fs";
import crypto from "node:crypto";

export function sha1File(p) {
  try {
    return crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex").slice(0, 12);
  } catch {
    return null;
  }
}

export function syncWarning(ownPath, repoPath) {
  const mine = sha1File(ownPath);
  const repo = sha1File(repoPath);
  if (mine && repo && mine === repo) return null;
  if (!repo) {
    return `ATTENTION: guard sync unknown - running ${ownPath} sha ${mine || "unreadable"}, repo copy ${repoPath} unreadable`;
  }
  return `ATTENTION: guard copy out of sync - running ${ownPath} sha ${mine || "unreadable"} vs repo ${repoPath} sha ${repo}; the repo copy is the one that gets committed, so this pass is not running the committed guard`;
}

// The repo copy to compare against: the sibling checkout when this file is the by-hand copy, nothing
// when it already IS the repo copy (then there is nothing to compare and nothing to print).
export function repoCopyFor(ownPath) {
  const dir = ownPath.replace(/\/[^/]+$/, "");
  const candidates = [`${dir}/gold-site/scripts/dispatch-guard.mjs`, `${dir}/dispatch-guard.mjs`];
  return candidates.find((p) => {
    try {
      if (!fs.existsSync(p)) return false;
      return fs.realpathSync(p) !== fs.realpathSync(ownPath);
    } catch {
      return false;
    }
  }) || null;
}
