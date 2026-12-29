// بطاقة عرض نون: النص يقول ما تقوله صفحة نون نفسها، وينسب النسبة المئوية إليها.
// الفحص هنا على النص الذي يبنيه المنتج، لا على أي إرسال: التشغيل كله بـ --dry ولا يكتب قائمة.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'noon-produce-'));
const valid = new Date(Date.now() + 24 * 3600e3).toISOString();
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
const run = (cands) => {
  const f = join(dir, 'c.json');
  writeFileSync(f, JSON.stringify(cands));
  const r = spawnSync(process.execPath, ['noon-deals-produce.mjs', '--candidates', f, '--dry', '--slot', '17:00'], { encoding: 'utf8' });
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

rmSync(dir, { recursive: true, force: true });
console.log('noon-deals-produce: 18 assertions passed, no card written, no send');
