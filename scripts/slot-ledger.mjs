// Deals slot ledger (Main, 2 Jan 2027), two-phase since 2 Jan 12:13.
//
// The guard dispatching a deals card means the primary path missed, so the count of guard dispatches is a
// defect count, not a success count. Two things were missing: a number anyone could read, and a record that
// tells "the on-slot wake never fired" from "it fired and its dispatch call failed".
//
// It is written in two phases, and the reason is a bug it caused on its first day: a single line written at
// the start of a pass committed to a verdict before the pass had acted, and on 2 Jan it wrote
// "no-run-by-30min" for the 10:00Z slot eleven seconds before that same pass dispatched the price card for
// it. The file the measurement is read from said the opposite of what happened.
//
//   ledgerStart()          one line per slot this pass is about to judge: no verdict, just that the pass saw
//                          the slot. Written BEFORE the pass can dispatch, so a run the pass creates can
//                          never be read back as the primary working.
//   ledgerFinish(runs)     one line per slot, at the end of the pass, carrying the verdict it has earned:
//
//     guard-dispatched            a run exists and a guard dispatch is on record within 60s of its creation
//     run-within-10min            the primary dispatched on time
//     run-late                    a run exists, later than ten minutes after the slot, with no guard record
//     no-run-by-30min             nothing created a run, so the primary did not dispatch
//
// 08:00, 14:00 and 16:00 are the tip/store slots. 10:00 is the KSA price card, which the guard dispatches at
// slot+12 by design (its own ten-minute grace, which Main has told me not to touch), so it gets its own
// verdicts and is never counted as a missed tip.
//
// Corrections are appended, never rewritten (Main, 2 Jan 12:13). A measurement file that can be edited in
// place is one whose numbers have to be trusted rather than checked.
import fs from "node:fs";

const LEDGER = process.env.SLOT_LEDGER || "/home/sandbox/.state/slot-ledger.jsonl";
const BACKSTOP = process.env.BACKSTOP_LOG || "/home/sandbox/.state/backstop-dispatches.jsonl";
export const DEALS_SLOTS_UTC = [8, 10, 14, 16];
const isPriceSlot = (h) => h === 10;
// The jobs digest (Main, 2 Jan 14:13): its own cron is hourly at :17 and fires about three times a day, so
// the guard's refresh is the refresh mechanism there too. Same question as the cards, so the same ledger:
// one line per hourly slot, so "cron served it" and "the guard served it" are counted rather than assumed.
const JOBS_MINUTE = 17;
const JOBS_LOOKBACK_H = 6;

function readJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim())
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

function append(rows) {
  if (!rows.length) return rows;
  try { fs.appendFileSync(LEDGER, rows.map((r) => JSON.stringify(r)).join("\n") + "\n"); }
  catch (e) { console.log(`ATTENTION: slot-ledger-unwritable - ${e.message}`); }
  return rows;
}

function slotsFor(now) {
  const out = [];
  for (const h of DEALS_SLOTS_UTC) {
    const slot = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, 0, 0);
    if (slot + 12 * 60000 > now.getTime()) continue;   // a pass runs about 12 minutes after a slot
    out.push({ slot, key: new Date(slot).toISOString(), kind: isPriceSlot(h) ? "price" : "tip", workflow: "ksa-deals", from: slot - 60000, to: slot + 30 * 60000 });
  }
  for (let i = 1; i <= JOBS_LOOKBACK_H; i++) {
    const d = new Date(now.getTime() - i * 3600e3);
    const slot = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), JOBS_MINUTE, 0);
    if (slot + 12 * 60000 > now.getTime()) continue;
    // A jobs slot is an hour, not an instant: the hourly cron may fire a minute early, and a refresh that
    // lands anywhere in the hour still serves that hour's readers. Anything later belongs to the next hour.
    out.push({ slot, key: new Date(slot).toISOString(), kind: "jobs", workflow: "refresh", from: slot - 5 * 60000, to: slot + 55 * 60000 });
  }
  return out;
}

export function ledgerStart(now = new Date()) {
  const rows = readJsonl(LEDGER);
  const started = new Set(rows.filter((r) => r.phase === "start").map((r) => r.slot));
  const judged = new Set(rows.filter((r) => r.phase !== "start").map((r) => r.slot));
  const out = [];
  for (const s of slotsFor(now)) {
    if (started.has(s.key) || judged.has(s.key)) continue;
    out.push({ slot: s.key, kind: s.kind, workflow: s.workflow, phase: "start", pass_at: now.toISOString() });
  }
  return append(out);
}

export function ledgerFinish(runs, now = new Date()) {
  // runs may be a plain array (deals only, the older call shape) or { deals, jobs }.
  const byWorkflow = Array.isArray(runs) ? { "ksa-deals": runs, refresh: [] } : (runs || {});
  const rows = readJsonl(LEDGER);
  const judged = new Set(rows.filter((r) => r.phase !== "start").map((r) => r.slot));
  const started = new Set(rows.filter((r) => r.phase === "start").map((r) => r.slot));
  const backstops = readJsonl(BACKSTOP);
  const out = [];
  for (const s of slotsFor(now)) {
    if (judged.has(s.key) || !started.has(s.key)) continue;
    const hit = (byWorkflow[s.workflow] || [])
      .map((r) => ({ r, t: Date.parse(r.created_at) }))
      .filter(({ t }) => t >= s.from && t <= s.to)
      .sort((a, b) => a.t - b.t)[0];
    if (!hit) {
      out.push({ slot: s.key, kind: s.kind, workflow: s.workflow, phase: "verdict", pass_at: now.toISOString(), verdict: s.kind === "price" ? "price-no-run-by-30min" : "no-run-by-30min" });
      continue;
    }
    const backstopTarget = s.workflow === "ksa-deals" ? "deals" : "jobs";
    const guardHit = backstops.find((b) => String(b.target) === backstopTarget && Math.abs(Date.parse(b.backstop_at) - hit.t) <= 60000);
    out.push({
      slot: s.key,
      kind: s.kind,
      workflow: s.workflow,
      phase: "verdict",
      pass_at: now.toISOString(),
      verdict: guardHit
        ? (s.kind === "price" ? "price-dispatched-by-guard" : "guard-dispatched")
        : (hit.t - s.slot <= 10 * 60000 ? "run-within-10min" : "run-late"),
      run: `#${hit.r.run_number}`,
      run_id: hit.r.id,
      event: hit.r.event,
      created_at: hit.r.created_at,
      seconds_after_slot: Math.round((hit.t - s.slot) / 1000),
    });
  }
  return append(out);
}
