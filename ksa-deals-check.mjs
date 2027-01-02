// The poster's check record, written on every run for the slot guard and for a person reading the day
// afterwards (Main, 2 Jan 2027).
//
// Why this exists: a decline used to be printed and then overwritten. The price card's refusal was said
// once ("Price card not posted: <reason>") and the run carried on, and its closing line - "nothing due"
// or "posted less than 50 minutes ago, skipping" - replaced the record. So a slot where the poster ran
// and refused the card ended up recorded as a slot with nothing to post, and the run stayed green. That
// is the same confusion the poster's NOT POSTED line was added to fix for queue rows: "nothing to post"
// and "something to post that I am not posting" must not read the same from outside.
//
// Declines are carried in every record the run writes after them, so the last write of the run still
// says what was declined and why.
export function checkRecord({ checkedAt, due = null, posted = null, declines = [], lead = null, reason }) {
  const rec = { checked_at: checkedAt, due: due || null, posted: posted || null };
  if (declines && declines.length) rec.declined = declines;
  // The lead pass records which card it dispatched this run for (Main, 2 Jan 2027). Carried through here
  // so the record has one writer and the poster never assembles JSON by hand.
  if (lead) rec.lead = lead;
  rec.reason = reason;
  return rec;
}

// Main, 2 Jan 2027: "A decline is a decision, not a malfunction ... But a decline that repeats is not a
// decision any more, it is the slot not being served while everything reports success."
//
// So one decline stays green and is reported as declined. The same slot declining on three consecutive
// poster runs, or still declining an hour after its slot, fails the run with the reason in the failing
// line, because at that point somebody should look instead of the day passing as a quiet one.
export function declineEscalation({ declines = [], slot, now = Date.now(), maxRuns = 3, maxMinutes = 60 }) {
  // Only this slot's declines count: a record carried over from another day must not escalate today.
  const list = (Array.isArray(declines) ? declines : []).filter((d) => !d || !d.slot || d.slot === slot);
  if (!list.length) return { red: false, why: '' };
  const last = list[list.length - 1];
  const reason = (last && last.reason) || '(no reason recorded)';
  const slotT = Date.parse(slot);
  const minutesLate = Number.isFinite(slotT) ? (now - slotT) / 60000 : 0;
  if (list.length >= maxRuns) {
    return { red: true, why: 'price slot ' + slot + ' declined ' + list.length + ' times, last reason: ' + reason };
  }
  if (minutesLate >= maxMinutes) {
    return { red: true, why: 'price slot ' + slot + ' is ' + Math.round(minutesLate) + ' minutes past its slot and still declined, reason: ' + reason };
  }
  return { red: false, why: 'price slot ' + slot + ' declined once, reason: ' + reason };
}
