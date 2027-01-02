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
export function checkRecord({ checkedAt, due = null, posted = null, declines = [], reason }) {
  const rec = { checked_at: checkedAt, due: due || null, posted: posted || null };
  if (declines && declines.length) rec.declined = declines;
  rec.reason = reason;
  return rec;
}
