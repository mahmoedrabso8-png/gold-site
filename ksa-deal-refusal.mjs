// Main, 1 Jan 2027: "THE REFUSAL HAS TO LIVE IN THE SENDING PATH."
//
// A row's words are pinned when the row is queued: text_sha256 is the first 16 hex of sha256 over the
// row's exact text. Immediately before the send the same hash is recomputed over the same field. If the
// two disagree, something changed the words between queueing and sending, so the row does not go out.
// A row with no text_sha256 cannot be pinned at all; that is treated as a mismatch rather than a pass,
// because "no hash" and "hash did not change" are different statements and only one of them is safe.
import crypto from 'node:crypto';

export function textSha(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 16);
}

// The verdict on one row, before anything is sent. Pure: no network, no clock, no file.
export function verdict(row) {
  const recomputed = textSha(row && row.text != null ? row.text : '');
  const stored = row && row.text_sha256 ? String(row.text_sha256) : null;
  if (!stored) return { ok: false, why: 'no text_sha256 on the row', stored: null, recomputed };
  if (stored !== recomputed) return { ok: false, why: 'text_sha256 does not match the row text', stored, recomputed };
  return { ok: true, stored, recomputed };
}

// Attach the pin to a row a producer is about to queue. Producers call this instead of spelling out
// textSha themselves so the two ends can never drift apart.
export function pin(row) {
  return { ...row, text_sha256: textSha(row && row.text != null ? row.text : '') };
}
