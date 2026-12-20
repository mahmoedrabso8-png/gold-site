// التسمية يجب أن تسمّي المنطقة التي نُسِّق بها الختم فعلًا.
// بطاقة 8007 (20 ديسمبر 2026) نُسِّق ختمها بتوقيت الرياض وقالت «بتوقيت الخليج»، فقرأها من في
// الإمارات ساعة ناقصة: 04:09Z هي 07:09 في الرياض و08:09 في دبي. الخليج ليس منطقة واحدة.
// الفحص هنا على القيمة نفسها وعلى المصدر معًا: المنطقة واسمها من مصدر واحد، ولا نص يسمّي منطقة أخرى.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.env.TG_LIB = '1';
const { sendStamp, quoteCaption, CARD_ZONE } = await import('../telegram.mjs');

// المنطقة واسمها، كما يُطبعان في البطاقة
assert.equal(CARD_ZONE.id, 'Asia/Riyadh');
assert.equal(CARD_ZONE.ar, 'الرياض');

// لحظة بطاقة 8007: ختمها المنشور يقول 7:09 ص
const at = new Date('2026-12-20T04:09:18Z');
const fmt = tz => at.toLocaleString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz });
const stamp = sendStamp(at);
assert.equal(stamp.timeAr, fmt('Asia/Riyadh'));
assert.notEqual(fmt('Asia/Riyadh'), fmt('Asia/Dubai'), 'لو تطابقت المنطقتان هنا لما ظهر الخطأ أصلًا');
assert.match(stamp.timeAr, /7:09/);

// وقت المصدر في البطاقة يحمل نفس المنطقة ونفس الاسم
const cap = quoteCaption({ quoteAt: '2026-12-18T22:00:00.076Z', responseAt: '2026-12-20T04:09:00Z', usd: 4300 }, +at);
assert.match(cap.time, /بتوقيت الرياض$/);
assert.doesNotMatch(cap.time, /الخليج/);
assert.match(cap.time, /1:00/); // 22:00Z في الرياض

// ولا سطر في أي ملف يسمّي منطقة غير التي نُسِّق بها، ولا يُنسِّق بمنطقة مكتوبة بيدها.
// البطاقتان في القناة نفسها تقرآن الساعة الواحدة باسمين قبل اليوم، والاسم الآن من ثابت واحد.
const read = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const src = read('telegram.mjs');
assert.equal((src.match(/بتوقيت الخليج/g) || []).length, 0, 'لا تسمية بالخليج بعد اليوم');
assert.equal((src.match(/بتوقيت \$\{CARD_ZONE\.ar\}/g) || []).length, 1, 'ختم النشر من المصدر الواحد');
assert.equal((src.match(/' \+ CARD_ZONE\.ar/g) || []).length, 1, 'وقت المصدر من المصدر الواحد');
assert.equal((src.match(/timeZone: 'Asia\/Riyadh'/g) || []).length, 0, 'لا منطقة مكتوبة بيدها خارج الثابت');
assert.match(src, /import \{ CARD_ZONE \} from '\.\/card-zone\.mjs'/, 'البطاقة الإماراتية تأخذ الاسم من الثابت');

const ksa = read('ksa-price-card.mjs');
assert.equal((ksa.match(/بتوقيت السعودية/g) || []).length, 0, 'اسم واحد للساعة الواحدة في القناة');
assert.equal((ksa.match(/بتوقيت \$\{CARD_ZONE\.ar\}/g) || []).length, 1);
assert.equal((ksa.match(/timeZone: 'Asia\/Riyadh'/g) || []).length, 0, 'البطاقة السعودية تُنسِّق من الثابت نفسه');
assert.match(ksa, /import \{ CARD_ZONE \} from '\.\/card-zone\.mjs'/);
assert.equal((read('card-zone.mjs').match(/بتوقيت الخليج/g) || []).length, 0, 'لا نص قديم في الثابت');

console.log('telegram-zone-label: ok');
