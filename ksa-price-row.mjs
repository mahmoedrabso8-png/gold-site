// The price card's queue row, in the same shape as every other row (Main, 2 Jan 2027).
//
// Why: the price row used to be written with no send_at and no text_sha256, so of the four daily slots
// only three could be read off the queue by due time, and the price card's identity could not be checked
// against what posted the way a tip row's can. One queue, four slots, one shape.
//
// send_at is the slot second the card is DUE - 13:00 Riyadh - and not the quote time. The quote time is
// source_at, and conflating the two is a mistake we already made once: a card that says "as of now" when
// the number is from an hour ago is worse than no card.
import { textSha } from './ksa-deal-refusal.mjs';

export const PRICE_SLOT = '13:00:00+03:00'; // 10:00Z, the 13:00 Riyadh slot

// Pure: no clock, no network, no file. The poster builds the row from the card it just sent.
export function priceRow({ day, card, messageId, sentAt }) {
  if (!day) throw new Error('priceRow needs the Riyadh day');
  if (!card || !card.text) throw new Error('priceRow needs a card with text');
  if (messageId == null) throw new Error('priceRow needs the message id it posted');
  return {
    id: 'price-' + day,
    store: 'price',
    template: 'T5',
    text: card.text,
    text_sha256: textSha(card.text),
    send_at: day + 'T' + PRICE_SLOT,
    status: 'sent',
    sent_at: sentAt,
    message_id: messageId,
    source_at: card.sourceAt,
    prices: card.prices,
  };
}
