// Main, 2 Jan 2027: price rows carry a send_at (the slot second, not the quote time) and a text_sha256
// like every other row. Nothing here reaches Telegram: the row is built from a card object, no send.
import assert from 'node:assert/strict';
import { priceRow, PRICE_SLOT } from '../ksa-price-row.mjs';
import { textSha, verdict } from '../ksa-deal-refusal.mjs';

const card = {
  text: 'سعر الذهب اليوم\nعيار 24: 431.25 ر.س\n🕒 1:12 م بتوقيت الرياض',
  prices: { 24: 431.25, 22: 399.25 },
  sourceAt: '2027-01-02T10:12:00Z',
};
const sentAt = '2027-01-02T10:12:44.144Z';
const row = priceRow({ day: '2027-01-02', card, messageId: 617, sentAt });

assert.equal(row.id, 'price-2027-01-02');
assert.equal(row.store, 'price');
assert.equal(row.template, 'T5');
assert.equal(row.status, 'sent');
assert.equal(row.message_id, 617);
assert.equal(row.sent_at, sentAt);
assert.equal(row.source_at, card.sourceAt, 'the quote time stays in source_at');

// send_at is the slot second, and it resolves to 10:00Z for 13:00 Riyadh.
assert.equal(row.send_at, '2027-01-02T' + PRICE_SLOT);
assert.equal(Date.parse(row.send_at), Date.parse('2027-01-02T10:00:00Z'), '13:00 Riyadh is 10:00Z');
assert.notEqual(Date.parse(row.send_at), Date.parse(row.source_at), 'due time and quote time are different fields');

// The hash is over the exact words that posted, and it verifies the same way a tip row does.
assert.equal(row.text, card.text);
assert.equal(row.text_sha256, textSha(card.text));
assert.equal(verdict(row).ok, true, 'the row passes the same pin check the sending path uses');
assert.notEqual(textSha(card.text + ' '), row.text_sha256, 'one changed character breaks the hash');

// A row that cannot be built is an error, not a row with a hole in it.
assert.throws(() => priceRow({ day: '2027-01-02', card: {}, messageId: 1, sentAt }), /card with text/);
assert.throws(() => priceRow({ day: '', card, messageId: 1, sentAt }), /Riyadh day/);
assert.throws(() => priceRow({ day: '2027-01-02', card, messageId: null, sentAt }), /message id/);

console.log('ksa-price-row: ok');
