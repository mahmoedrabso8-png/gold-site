// The sending path for one due row. It exists as its own function so the refusal can be tested the way
// Main asked for it: stub the dispatch call, assert on what it would have called, and never touch the
// channel. ksa-deals.mjs passes its own api, affiliate and stamp in; the test passes fakes.
import { verdict } from './ksa-deal-refusal.mjs';

export async function sendDue({ due, api, chat, affiliate, withPostTime, now = Date.now() }) {
  const v = verdict(due);
  if (!v.ok) {
    return { sent: false, refused: true, id: due.id, reason: v.why, stored: v.stored, recomputed: v.recomputed };
  }
  const sentAt = new Date(now);
  // The pin covers the row's own text. The stamp is added after it, on purpose: the stamp carries the
  // send time, so it cannot be part of what was pinned at queue time.
  const text = due.template === 'T6' ? withPostTime(affiliate(due.text), sentAt.getTime()) : affiliate(due.text);
  const j = await api('sendMessage', { chat_id: chat, text, disable_web_page_preview: false });
  if (!j.ok) throw new Error('Telegram error: ' + j.description);
  return { sent: true, id: due.id, text, message_id: j.result.message_id, sentAt, stored: v.stored, recomputed: v.recomputed };
}
