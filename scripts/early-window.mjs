// Early dispatch inside the free window (Main, 31 Dec 2026).
//
// Why this exists: the jobs refresh shares the concurrency group gulf-jobs-main-writes with
// world-index, and the guard will not dispatch into a busy group (a dispatch there is a pending run
// the next arrival replaces - three of them were cancelled in a row on 17 Dec). On 30 Dec that rule
// met a 53-minute world-index run: the last free pass saw the digest at 1.65h, world-index took the
// group at 08:33:52, the digest crossed 2h at 08:34:32, and every pass after the threshold found the
// lock busy. The digest sat 2h59m. Waiting for the threshold can lose the whole free window.
//
// So for a repo whose dispatch shares a group, a pass inside the lead before the threshold, with the
// group free, dispatches now. The lead is 30 minutes because the guard's own cadence is 30 minutes:
// with a shorter lead a cycle can fall entirely outside the window and the guard never gets a free
// look before the digest crosses. The cost is a slightly shorter refresh cadence on days the cron
// drops fires, and it is bounded by the same cap.
//
// Kept in its own module so the test harness can import it and assert on it without a dispatch call
// being reachable at all (Main's test rule, 29 Dec).
export const EARLY_LEAD_MIN = { jobs: 30 };

// Cap-aware fallback (Main, 31 Dec 2026): the early window makes dispatches more frequent, so with
// the 12h cap nearly spent the guard stops reaching for it. The last dispatch in the cap is then
// spent on a genuinely stale digest instead of an early one.
export const CAP_NEAR_MARGIN = 1;

export function earlyWindowAction({ ageH, maxAgeH, leadMin, staleSkip, held, nearCap }) {
  const heldCount = Array.isArray(held) ? held.length : Number(held) || 0;
  // A surface the stale-check owns (mobiles) never early-dispatches: its rule is the 6h line.
  if (staleSkip === true) return "skip-fresh";
  const pastThreshold = !(staleSkip === null && Number.isFinite(ageH) && ageH <= maxAgeH);
  if (pastThreshold) return heldCount ? "held" : "dispatch";
  if (!leadMin) return "skip-fresh";
  const inLead = Number.isFinite(ageH) && ageH >= maxAgeH - leadMin / 60;
  if (!inLead) return "skip-fresh";
  if (nearCap) return "skip-near-cap";
  return heldCount ? "held-early" : "dispatch-early";
}
