// Holds a lead-dispatched run until its slot second, then exits so the step after it (a git pull, which
// re-reads the queue) happens at or after the slot. It never skips the re-read: when the slot has already
// passed - a run created at slot+8s, which is today's common case - it says so and continues, because the
// pull after it is still a read taken at or after the slot. A card posted from a read taken before the
// slot is the failure this whole path exists to remove (Main, 2 Jan 2027).
const raw = process.env.SLOT_SECOND || "";
const at = Date.parse(raw);
if (!Number.isFinite(at)) {
  console.log(`hold-to-slot: no usable slot_second (${raw || "unset"}), not holding and not re-reading specially`);
  process.exit(0);
}
const now = Date.now();
if (at <= now) {
  console.log(`hold-to-slot: slot ${new Date(at).toISOString()} passed ${Math.round((now - at) / 1000)}s ago; not holding, and NOT skipping the re-read - the pull after this step is taken now, at or after the slot`);
  process.exit(0);
}
const waitMs = at - now;
// A ceiling, because nothing else stops a mis-set slot_second from parking a runner for hours and posting
// a card at the wrong hour (Main, 2 Jan 2027). A wrong input should cost one red run.
const MAX_HOLD_MIN = 30;
if (waitMs > MAX_HOLD_MIN * 60000) {
  console.error(`hold-to-slot: refusing to hold ${Math.round(waitMs / 60000)} min for slot ${new Date(at).toISOString()}, which is more than the ${MAX_HOLD_MIN}-minute ceiling; nothing posted`);
  process.exit(1);
}
console.log(`hold-to-slot: holding ${Math.round(waitMs / 1000)}s until ${new Date(at).toISOString()}`);
const until = Date.now() + waitMs;
while (Date.now() < until) await new Promise((r) => setTimeout(r, Math.min(1000, Math.max(1, until - Date.now()))));
console.log(`hold-to-slot: released ${Date.now() - at}ms after the slot second`);
