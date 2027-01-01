// بطاقة عرض نون: النص يقول ما تقوله صفحة نون نفسها، وينسب النسبة المئوية إليها.
// الفحص هنا على النص الذي يبنيه المنتج، لا على أي إرسال: التشغيل كله بـ --dry ولا يكتب قائمة.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import crypto from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'noon-produce-'));
// Pinned instants, not the wall clock. Main, 1 Jan 2027: a deals producer is exactly where a
// day-boundary bug lives, and a fixture built from the real clock exercises a different branch
// depending on the hour it runs - it reports green over the branch it never reached. NOW is 09:00
// Riyadh on 15 December, so the 17:00 slot is still ahead and the store's validity runs to that
// Riyadh day's end.
const NOW = '2026-12-15T09:00:00+03:00';
const valid = '2026-12-15T23:59:00+03:00';
const base = {
  url: 'https://www.noon.com/saudi-en/test-tv/N70000001V/p/',
  name: 'Test TV 100 Inch QNED86 MiniLED',
  price: 5999,
  strike: 24699,
  avail: 'https://schema.org/InStock',
  valid,
  seller: 'noon',
};
const parse = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
const run = (cands, now = NOW, extra = []) => {
  const f = join(dir, 'c.json');
  writeFileSync(f, JSON.stringify(cands));
  const r = spawnSync(process.execPath, ['noon-deals-produce.mjs', '--candidates', f, '--dry', '--slot', '17:00', '--now', now, ...extra], { encoding: 'utf8' });
  assert.equal(r.status, 0, 'the producer must exit clean: ' + (r.stderr || ''));
  return parse(r.stdout);
};

// 1) النسبة تُنسب إلى الصفحة، لا تُقدَّم كتأكيد منّا.
const plain = run([base]);
assert.equal(plain.produced, 1);
assert.match(plain.card.text, /خصم 75% \(نسبة نون على الصفحة\)/);
assert.doesNotMatch(plain.card.text, /خصم 75%\)\n/, 'a bare percentage is not allowed');
// 2) الرقم المذكور هو سعر JSON-LD، لا سعر «مع العروض».
assert.match(plain.card.text, /5,999 ر\.س/);
assert.doesNotMatch(plain.card.text, /5,899/);
// 3) شارة «أقل سعر في 90 يوم» تظهر فقط حين تكون الصفحة تعرضها.
assert.doesNotMatch(plain.card.text, /أقل سعر في 90 يوم/);
assert.equal(plain.card.facts.lowest_90_days, false);
const corroborated = run([{ ...base, lowest90: true, offersPrice: 5899 }]);
assert.match(corroborated.card.text, /أقل سعر في 90 يوم/);
assert.equal(corroborated.card.facts.lowest_90_days, true);
// 4) حين تعرض الصفحة سعرًا أقل «مع العروض»، البطاقة تقول إن رقمها قبل تلك العروض.
assert.match(corroborated.card.text, /5,999 ر\.س \(قبل عروض الخصم\)/);
assert.equal(corroborated.card.facts.offers_price, 5899);
// 5) بلا سعر مشطوب لا بطاقة، والسبب مذكور بالعدد.
const noStrike = run([{ ...base, strike: null }]);
assert.equal(noStrike.produced, 0);
assert.equal(noStrike.rejected.no_strike, 1);

// 6) سعر مشطوب ينتهي بعُشر يظهر بخانتين عشريتين: «484.4 ر.س» يُقرأ كخطأ مطبعي في الرقم الثاني
// الذي تُصدَّق به البطاقة. السعر الصحيح يبقى بلا كسور.
const tenth = run([{ ...base, price: 244.35, strike: 484.4 }]);
assert.match(tenth.card.text, /484\.40 ر\.س/);
assert.doesNotMatch(tenth.card.text, /484\.4 ر\.س/);
assert.match(tenth.card.text, /244\.35 ر\.س/);
const whole = run([{ ...base }]);
assert.match(whole.card.text, /5,999 ر\.س/);

// 7) الوزن وزن لا بوابة: ملحق ألعاب بخصم 70% يغلب جهازًا منزليًا بخصم 20%.
const controller = { ...base, url: 'https://www.noon.com/saudi-en/test-gamepad/N70000002V/p/', name: 'Wireless Game Controller For Console - Black', price: 150, strike: 500 };
const fridge = { ...base, url: 'https://www.noon.com/saudi-en/test-fridge/N70000003V/p/', name: 'Refrigerator 500 L No Frost Silver', price: 1600, strike: 2000 };
const bigOnAccessory = run([controller, fridge]);
assert.match(bigOnAccessory.card.facts.name, /Game Controller/, 'a much larger genuine discount must still be able to win');
assert.equal(bigOnAccessory.card.facts.fit_kind, 'accessory');
// 8) وفي الحالة العادية يرجّح الوزن: غسالة بخصم 41% تغلب ذراع تحكم بخصم 49%.
const washer = { ...base, url: 'https://www.noon.com/saudi-en/test-washer/N70000004V/p/', name: 'Front Load Fully Automatic Washing Machine 12 kg', price: 1999, strike: 3408.45 };
const smallOnAccessory = run([{ ...controller, price: 244.35, strike: 484.4 }, washer]);
assert.match(smallOnAccessory.card.facts.name, /Washing Machine/, 'the household item must win when the discounts are close');
assert.equal(smallOnAccessory.card.facts.fit_kind, 'full');

// 9-11) إعادة القراءة قبل النشر: النص يُعاد بناؤه من قراءة واحدة، فإن تغيّر السعر تغيّر النص، وإن
// اختفى العرض أو انتهت صلاحيته حُذف الصف بدل نشر شيء لم يعد صحيحًا.
const qf = join(dir, 'queue.json');
const seed = (facts) => {
  writeFileSync(qf, JSON.stringify([{ id: 'noon-deal-test', store: 'noon', template: 'T6', status: 'queued', text: 'old text', link: base.url, send_at: NOW, expire_at: valid, facts }], null, 1) + '\n');
};
const verify = (cands, id = 'noon-deal-test') => {
  const f = join(dir, 'v.json');
  writeFileSync(f, JSON.stringify(cands));
  const r = spawnSync(process.execPath, ['noon-deals-produce.mjs', '--candidates', f, '--verify', id, '--file', qf, '--now', NOW], { encoding: 'utf8' });
  assert.equal(r.status, 0, 'verify must exit clean: ' + (r.stderr || ''));
  return parse(r.stdout);
};
seed({ price: 5999, strikethrough: 24699, discount_pct: 75 });
const held = verify([base]);
assert.equal(held.verified, true);
assert.equal(held.changed, false);
assert.match(held.text, /5,999 ر\.س/, 'the text is rebuilt from the fresh read');
const moved = verify([{ ...base, price: 5499 }]);
assert.equal(moved.changed, true);
assert.match(moved.text, /5,499 ر\.س بدل 24,699 ر\.س/);
const qAfter = JSON.parse(readFileSync(qf, 'utf8'));
assert.equal(qAfter[0].facts.price, 5499);
assert.equal(qAfter[0].facts.price_changed_from.price, 5999);
seed({ price: 5999, strikethrough: 24699, discount_pct: 75 });
const gone = verify([{ ...base, price: 24699 }]);
assert.equal(gone.dropped, true);
const qDrop = JSON.parse(readFileSync(qf, 'utf8'));
assert.equal(qDrop[0].status, 'dropped');

// 12) خيار النشر الفوري: بعد إعادة القراءة يصبح وقت الإرسال لحظة القراءة، ويُسجَّل الطلب مع القراءة
// التي بُني عليها، حتى يمكن تتبّع بطاقة تبدو مبكرة أو متأخرة.
seed({ price: 5999, strikethrough: 24699, discount_pct: 75 });
const f12 = join(dir, 'v12.json');
writeFileSync(f12, JSON.stringify([base]));
const r12 = spawnSync(process.execPath, ['noon-deals-produce.mjs', '--candidates', f12, '--verify', 'noon-deal-test', '--send-at-now', '--file', qf, '--now', NOW], { encoding: 'utf8' });
assert.equal(r12.status, 0, r12.stderr || '');
const q12 = JSON.parse(readFileSync(qf, 'utf8'))[0];
const readMs = Date.parse(q12.dispatch.read_at);
assert.ok(Math.abs(Date.parse(q12.send_at) - readMs) < 2000, 'send_at becomes the read instant');
assert.equal(q12.dispatch.based_on, 'verify re-read');

// 13-15) حدّ اليوم. التشغيل بعد منتصف الليل بتوقيت الرياض يخصّ اليوم الجديد، والتشغيل قبل منتصف الليل
// بثلاث عشرة دقيقة وقد فات slot اليوم يرسل البطاقة عند أول تشغيل بعد الآن، أي في اليوم التالي - وهذا
// هو السلوك المكتوب في المنتج نفسه ("never held for tomorrow"), لا شيء اخترعناه هنا. الغرض من الحالتين
// أن يكون الحدّ مقروءًا في أي ساعة يعمل فيها هذا الملف، بدل أن يعتمد على ساعة الحائط.
const nextValid = '2026-12-16T23:59:00+03:00';
const justAfterMidnight = run([{ ...base, valid: nextValid }], '2026-12-16T00:05:00+03:00');
assert.equal(justAfterMidnight.produced, 1);
assert.equal(justAfterMidnight.card.send_at, '2026-12-16T14:00:00.000Z', '00:05 Riyadh takes the new day\'s 17:00 slot');
assert.equal(justAfterMidnight.card.id, 'noon-deal-2026-12-16');
const beforeMidnight = run([{ ...base, valid: nextValid }], '2026-12-15T23:50:00+03:00');
assert.equal(beforeMidnight.produced, 1);
assert.equal(beforeMidnight.card.send_at, '2026-12-15T21:00:00.000Z', 'the passed slot sends ten minutes from now, which is midnight in Riyadh');
assert.equal(beforeMidnight.card.id, 'noon-deal-2026-12-16', 'and the card is keyed to the day it will actually be posted');
// واليوم المثبّت نفسه يعطي مفتاح اليوم المثبّت، لا مفتاح يوم التشغيل.
assert.equal(plain.card.send_at, '2026-12-15T14:00:00.000Z');
assert.equal(plain.card.id, 'noon-deal-2026-12-15');

// 16) أرضية السعر. مضخة ماء بـ14 ر.س بخصم 72% كانت تغلب تابلتًا بـ1,099 ر.س بخصم 45%، فالقاعدة
// (Main، 23 ديسمبر 2026) أن ما دون 150 ر.س يُرفض قبل الترتيب. الفحص لا يقول «الأرضية موجودة» بل يثبت
// أنها هي التي أخرجت المضخة: بالتشغيل نفسه وبلا أرضية تفوز المضخة، فحين تفوز الأرضية يعني أن الرقم
// هو السبب لا ترتيب آخر.
const pump = { ...base, url: 'https://www.noon.com/saudi-en/test-pump/N70000005V/p/', name: 'Water Pump 1.5 HP Automatic', price: 14, strike: 50 };
const tablet = { ...base, url: 'https://www.noon.com/saudi-en/test-tablet/N70000006V/p/', name: 'Tablet 10.1 inch 128 GB WiFi', price: 1099, strike: 1999 };
const floored = run([pump, tablet]);
assert.equal(floored.rejected.below_floor, 1, 'the cheap item is rejected by the floor, and counted');
assert.match(floored.card.facts.name, /Tablet/, 'the card is the item above the floor');
assert.ok(floored.card.facts.price >= 150, 'nothing below the floor can reach the queue');
const noFloor = run([pump, tablet], NOW, ['--min-price', '0']);
assert.match(noFloor.card.facts.name, /Water Pump/, 'with the floor off the pump wins, so the floor is what excluded it');

// 17) هوية البطاقة التي تُعتمد: معرّف الصف وبصمة نصّه. في 1 يناير انفصلت نسختان - نص في رسالة
// الاعتماد وصف في القائمة - بفارق دقيقتين في سطر وقت القراءة، ولم يربط بينهما شيء. البصمة تجعل
// «نفس الأرقام» فحصًا لا حجة: الاعتماد يسمّي البصمة، والناشر يجب أن يرفض الإرسال إن تغيّر النص.
const sha = (t) => crypto.createHash('sha256').update(String(t), 'utf8').digest('hex').slice(0, 16);
const hashed = run([base]);
assert.equal(hashed.card.text_sha256, sha(hashed.card.text), 'the row carries the hash of exactly the text it holds');
assert.notEqual(sha(hashed.card.text + ' '), hashed.card.text_sha256, 'one changed character breaks the hash');
// وإعادة القراءة قبل النشر تعيد حساب البصمة على النص الجديد، لا على القديم.
seed({ price: 5999, strikethrough: 24699, discount_pct: 75 });
const rehash = verify([{ ...base, price: 5499 }]);
const qHash = JSON.parse(readFileSync(qf, 'utf8'))[0];
assert.equal(qHash.text_sha256, sha(qHash.text), 'the re-read restates the hash with the text');
assert.notEqual(qHash.text_sha256, sha(rehash.text.replace('5,499', '5,999')), 'the hash follows the rebuilt text');

rmSync(dir, { recursive: true, force: true });
console.log('noon-deals-produce: 44 assertions passed, no card written, no send');
