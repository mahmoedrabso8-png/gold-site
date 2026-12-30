// Why the KSA poster posted nothing, in words and in data.
//
// Until 30 Dec 2026 the poster printed one line, "Nothing due.", whether the next card was not yet due
// or the queue was empty, and wrote nothing down. The slot guard then had to guess, and it guessed from
// the existence of the run: on that day a scheduled run printed "Nothing due." 78 seconds before its
// card was due, finished green, and the guard took it as a decline and stopped asking for the card.
// So the poster now says which it was, and records it (data/ksa-deals-last-check.json) for the guard
// to read. See scripts/guard-decision.mjs for the other half of that rule.

// The next queued card that could post, and when it is due.
export function nextQueued(queue, nowMs) {
  return (
    (queue || [])
      .filter((p) => p.status === 'queued' && p.text && (p.link || p.template === 'T4'))
      .filter((p) => Date.parse(p.send_at) > nowMs)
      .sort((a, b) => Date.parse(a.send_at) - Date.parse(b.send_at))[0] || null
  );
}

export function nothingDueReason(queue, nowMs) {
  const next = nextQueued(queue, nowMs);
  if (next) return `Nothing due yet: next ${next.id} at ${new Date(Date.parse(next.send_at)).toISOString()}.`;
  const queued = (queue || []).filter((p) => p.status === 'queued');
  if (!queued.length) return 'Nothing due: no queued items.';
  const postable = queued.filter((p) => p.text && (p.link || p.template === 'T4'));
  // A postable row that is past its slot and still queued should have been posted by the loop above.
  // If it reaches here the caller's filter and this one disagree, which is worth saying out loud.
  if (postable.length) return `Nothing due: ${postable.length} queued item(s) are past their slot and were not posted.`;
  return `Nothing due: ${queued.length} queued item(s) are not postable (no text, or no link and not a tip).`;
}
