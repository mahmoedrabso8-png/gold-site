// Red/green proof for the early-window rule (Main, 31 Dec 2026).
// The harness is incapable of acting: it imports a pure function and never touches gh() or dispatch().
//   node scripts/test-early-window.mjs           -> asserts the new rule
//   node scripts/test-early-window.mjs --legacy  -> asserts the rule as it shipped this morning,
//                                                   which is how the red side is produced
import { earlyWindowAction, EARLY_LEAD_MIN } from "./early-window.mjs";

const legacy = process.argv.includes("--legacy");
const jobsLead = EARLY_LEAD_MIN.jobs;

// The decision path as it stood before this change (dispatch-guard.mjs, the skip-fresh branch):
// fresh by age or by the stale-check -> skip-fresh, with no lock read and no early dispatch.
function legacyDecision({ ageH, maxAgeH, staleSkip }) {
  if (staleSkip === true || (staleSkip === null && ageH <= maxAgeH)) return "skip-fresh";
  return "past-threshold";
}

const cases = [
  { name: "inside the lead, group free (30 Dec 08:13: 1.65h of 2h)", input: { ageH: 1.65, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: [] }, want: "dispatch-early" },
  { name: "inside the lead, group busy (30 Dec 08:46: 2.2h held)", input: { ageH: 1.65, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: ["world.yml #41:in_progress"] }, want: "held-early" },
  { name: "outside the lead, group free (1.4h of 2h)", input: { ageH: 1.4, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: [] }, want: "skip-fresh" },
  { name: "past the threshold, free (unchanged)", input: { ageH: 2.2, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: [] }, want: "dispatch", wantLegacy: "past-threshold" },
  { name: "past the threshold, busy (unchanged)", input: { ageH: 2.2, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: ["world.yml #41:in_progress"] }, want: "held", wantLegacy: "past-threshold" },
  { name: "stale-check surface inside the lead never early-dispatches", input: { ageH: 5.9, maxAgeH: 6, leadMin: jobsLead, staleSkip: true, held: [] }, want: "skip-fresh" },
  { name: "repo with no lock peers (lead 0) inside the lead", input: { ageH: 1.9, maxAgeH: 2, leadMin: 0, staleSkip: null, held: [] }, want: "skip-fresh" },
  // Cap-aware fallback (Main, 31 Dec): with the 12h cap nearly spent the early window is closed, so
  // the last dispatch is kept for a genuinely stale digest rather than an early one.
  { name: "inside the lead, group free, 7 of 8 in the cap", input: { ageH: 1.9, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: [], nearCap: true }, want: "skip-near-cap" },
  { name: "past the threshold, 7 of 8 in the cap (the cap itself decides)", input: { ageH: 2.2, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: [], nearCap: true }, want: "dispatch" },
  { name: "inside the lead, group free, cap not near (unchanged)", input: { ageH: 1.9, maxAgeH: 2, leadMin: jobsLead, staleSkip: null, held: [], nearCap: false }, want: "dispatch-early" },
];

let failed = 0;
for (const c of cases) {
  const got = legacy ? legacyDecision(c.input) : earlyWindowAction(c.input);
  const want = legacy && c.wantLegacy ? c.wantLegacy : c.want;
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${c.name}: want ${want}, got ${got}`);
}
console.log(legacy
  ? `\n${failed} failing under the shipped rule${failed ? " - that is the red side" : ""}`
  : `\n${failed} failing under the new rule`);
process.exit(failed ? 1 : 0);
