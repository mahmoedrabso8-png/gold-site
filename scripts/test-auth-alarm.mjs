// Red/green proof for the dispatch-auth alarm (Main, 31 Dec 2026).
// Drives the pure step function with a stub 401 sequence; nothing here can dispatch.
//   node scripts/test-auth-alarm.mjs            -> the new shape
//   node scripts/test-auth-alarm.mjs --legacy   -> the shape as it shipped this morning (one line
//                                                  ever, no re-arm, no clear line)
import { authAlarmStep, AUTH_REALARM_MS } from "./auth-alarm.mjs";

const legacy = process.argv.includes("--legacy");
const T0 = Date.parse("2026-12-24T13:22:00Z");

// The old behaviour, modelled from the code as it shipped: print once when blockedSince is first
// set, never again, and never a line on recovery.
function legacyStep(state, refused) {
  if (refused) {
    if (!state.blockedSince) return { action: "alarm", blockedSince: new Date(T0).toISOString(), lastAlarmedAt: null };
    return { action: "quiet", blockedSince: state.blockedSince, lastAlarmedAt: null };
  }
  if (state.blockedSince) return { action: "none", blockedSince: null, lastAlarmedAt: null };
  return { action: "none", blockedSince: null, lastAlarmedAt: null };
}

// (no selection variable: the loop below picks the step inline for each call, and a `step` bound here
// was dead - it was left behind by a refactor and lint found it.)
let state = { blockedSince: null, lastAlarmedAt: null };
const seq = [];
const push = (label, now, refused) => {
  const want = legacy ? (legacyStep(state, refused).action) : authAlarmStep({ now, ...state, refused }).action;
  state = { blockedSince: (legacy ? legacyStep(state, refused) : authAlarmStep({ now, ...state, refused })).blockedSince,
            lastAlarmedAt: (legacy ? legacyStep(state, refused) : authAlarmStep({ now, ...state, refused })).lastAlarmedAt };
  seq.push([label, want]);
};

// Six consecutive refused passes inside the first minutes: one alarm, five silences.
for (let i = 0; i < 6; i++) push(`refused pass ${i + 1}`, T0 + i * 30 * 60e3, true);
// Twelve hours later, still refused: alarm again.
push("refused after 12h", T0 + AUTH_REALARM_MS + 60e3, true);
// A dispatch that works: one clear line.
push("first success", T0 + AUTH_REALARM_MS + 2 * 36e5, false);
// Further successes: nothing.
push("later success", T0 + AUTH_REALARM_MS + 3 * 36e5, false);

const want = ["alarm", "quiet", "quiet", "quiet", "quiet", "quiet", "alarm", "clear", "none"];
let failed = 0;
seq.forEach(([label, got], i) => {
  const ok = got === want[i];
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: want ${want[i]}, got ${got}`);
});
console.log(legacy ? `\n${failed} failing under the shipped rule - that is the red side` : `\n${failed} failing under the new rule`);
process.exit(failed ? 1 : 0);
