// Dispatch-auth alarm (Main, 31 Dec 2026).
//
// On 24 and 25 December every dispatch returned HTTP 401 for seven hours while the guard was present
// and naming it on every pass: "dispatch-blocked-auth" twelve times an hour into a log nobody reads
// at 3am. The guard's response was correct and useless. This turns the one failure with a proven
// seven-hour cost into a one-pass alarm, then silence for twelve hours, then one line when it clears.
//
// Kept pure and separate so the test can drive it with a stub 401 and assert the shape without a
// dispatch call being reachable at all.
export const AUTH_REALARM_MS = 12 * 36e5;

// blockedSince: ISO string or null. lastAlarmedAt: ISO string or null. refused: did this pass's
// dispatch return 401/403. now: Date.now().
export function authAlarmStep({ now, blockedSince, lastAlarmedAt, refused }) {
  if (refused) {
    if (!blockedSince) return { action: "alarm", blockedSince: new Date(now).toISOString(), lastAlarmedAt: new Date(now).toISOString() };
    const since = Date.parse(lastAlarmedAt || 0);
    if (!Number.isFinite(since) || now - since >= AUTH_REALARM_MS) {
      return { action: "alarm", blockedSince, lastAlarmedAt: new Date(now).toISOString() };
    }
    return { action: "quiet", blockedSince, lastAlarmedAt };
  }
  if (blockedSince) return { action: "clear", blockedSince: null, lastAlarmedAt: null };
  return { action: "none", blockedSince: null, lastAlarmedAt: null };
}
