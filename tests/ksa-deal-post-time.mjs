// ختم وقت النشر على بطاقة العرض: قبل سطر ℹ️ مباشرة، من لحظة الإرسال لا من send_at، بصيغة بطاقة الذهب.
import assert from 'node:assert/strict';
import { withPostTime, postLabel } from '../ksa-deal-stamp.mjs';

const card = [
  '🟡 نون السعودية | LG 100 Inch QNED86',
  'السعر على صفحة نون: 5,999 ر.س بدل 24,699 ر.س — خصم 75% (نسبة نون على الصفحة)',
  '📉 أقل سعر في 90 يوم (شارة نون على الصفحة)',
  '🔗 https://www.noon.com/saudi-en/x/N70000001V/p/',
  '⏳ قرأناه من صفحة نون في 28 ديسمبر في 12:26 م، وصلاحيته المعلنة في بيانات الصفحة حتى 29 ديسمبر في 02:59 ص.',
  'ℹ️ الأسعار والعروض بتتغير، تأكد من صفحة المتجر.',
].join('\n');

// 5:22 مساءً الرياض = 14:22Z في 28 ديسمبر.
const sent = Date.parse('2026-12-28T14:22:59Z');
const out = withPostTime(card, sent);
const lines = out.split('\n');

assert.equal(lines[lines.length - 1], 'ℹ️ الأسعار والعروض بتتغير، تأكد من صفحة المتجر.');
assert.equal(lines[lines.length - 2], 'وقت النشر: 5:22 م بتوقيت الرياض');
// السطر ⏳ لم يُمس: هو يجيب سؤال المصدر والعمر، لا وقت النشر.
assert.ok(lines.some((l) => l.startsWith('⏳ قرأناه من صفحة نون في 28 ديسمبر في 12:26 م')));
// الوقت من لحظة الإرسال لا من الفتحة: الفتحة كانت 14:00Z (5:00 م) والنشر 14:22Z.
assert.ok(!out.includes('5:00 م'));
assert.equal(postLabel(sent), 'وقت النشر: 5:22 م');
// صيغة واحدة مع بطاقة الذهب: أرقام لاتينية، بلا صفر بادئ.
assert.match(postLabel(Date.parse('2026-12-28T07:07:00Z')), /^وقت النشر: 10:07 ص$/);
// بلا سطر ℹ️ يُضاف في الآخر بدل أن يضيع.
assert.ok(withPostTime('نص بلا إخلاء', sent).endsWith('وقت النشر: 5:22 م بتوقيت الرياض'));
console.log('ksa-deal-post-time: 8 assertions passed, no send');
