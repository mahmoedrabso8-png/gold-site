// Deals slot ledger (Main, 2 Jan 2027).
//
// The guard dispatching a deals card means the primary path missed, so the count of guard dispatches is a
// defect count, not a success count. Two things were missing: a number anyone could read, and a record that
// tells "the on-slot wake never fired" from "it fired and its dispatch call failed". This writes one line per
// deals slot, once, at the start of a pass and therefore BEFORE that pass can dispatch anything:
//
//   guard-dispatched   a run exists and a guard dispatch is on record within 60s of its creation
//   run-within-10min   the primary dispatched on time
//   run-late           a run exists but only this many seconds after the slot, with no guard record
//   no-run-by-30min    nothing created a run, so the primary did not dispatch
//
// The ledger never decides anything. It is evidence.
import fs from "node:fs";

const LEDGER = process.env.SLOT_LEDGER || "/home/sandbox/.state/slot-ledger.jsonl";
const BACKSTOP = process.env.BACKSTOP_LOG || "/home/sandbox/.state/backstop-dispatches.jsonl";
export const DEALS_SLOTS_UTC = [8, 10, 14, 16];

function readJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim())
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

export function writeSlotLedger(runs, now = new Date()) {
  const seen = new Set(readJsonl(LEDGER).map((r) => r.slot));
  const backstops = readJsonl(BACKSTOP);
  const rows = [];
  for (const h of DEALS_SLOTS_UTC) {
    const slot = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, 0, 0);
    if (slot + 12 * 60000 > now.getTime()) continue;          // a pass runs about 12 minutes after a slot
    const key = new Date(slot).toISOString();
    if (seen.has(key)) continue;
    const hit = (runs || [])
      .map((r) => ({ r, t: Date.parse(r.created_at) }))
      .filter(({ t }) => t >= slot && t <= slot + 30 * 60000)
      .sort((a, b) => a.t - b.t)[0];
    if (!hit) { rows.push({ slot: key, pass_at: now.toISOString(), verdict: "no-run-by-30min" }); continue; }
    const guardHit = backstops.find((b) => Math.abs(Date.parse(b.backstop_at) - hit.t) <= 60000);
    rows.push({
      slot: key,
      pass_at: now.toISOString(),
      verdict: guardHit ? "guard-dispatched" : (hit.t - slot <= 10 * 60000 ? "run-within-10min" : "run-late"),
      run: `#${hit.r.run_number}`,
      run_id: hit.r.id,
      event: hit.r.event,
      created_at: hit.r.created_at,
      seconds_after_slot: Math.round((hit.t - slot) / 1000),
    });
  }
  if (rows.length) {
    try { fs.appendFileSync(LEDGER, rows.map((r) => JSON.stringify(r)).join("\n") + "\n"); }
    catch (e) { console.log(`ATTENTION: slot-ledger-unwritable - ${e.message}`); }
  }
  return rows;
}
