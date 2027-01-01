// فتحة متجاوَزة: متى يجوز تسجيلها، وبأي طابع زمني.
//
// Main, 29 Dec 2026, بعد أن أمسك الفحص الذاتي خمسة صفوف كتبها المنشور في 28 Dec 22:13Z: «بطاقة 22:00Z
// تنتمي إلى يوم دبي التالي، فسجّل الكود القديم فتحات ذلك اليوم متجاوَزة قبل أن تحدث، وبطوابع من اليوم
// السابق». الشرطان هنا هما الشرطان اللذان طلبهما: لا تجاوز لفتحة لم يحن وقتها، والطابع الزمني هو لحظة
// الفتحة نفسها لا وقت التشغيل ناقص الفرق.
//
// The shape reproduced below is the real one, not a simplification: the 22:00Z slot whose Dubai day is
// the next day, the five earlier slots of that day walked, and the assertion that none of them is marked
// superseded before its own time. With the old code this file fails on the first case (five declines
// written for 29 December at 22:13Z on 28 December); with the fix it passes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.TG_LIB = '1';
const { plan, dueSlot, slotInstant } = await import('../telegram.mjs');

const posted = (key, slotIso, atIso, message_id = 8000) => ({ key, day: key.split(':')[0], slot: slotIso, at: atIso, message_id });

// ---- 1. ليلة 28 ديسمبر: بطاقة 22:00Z، ويومها في دبي هو 29 ----
const night = new Date('2026-12-28T22:13:16.282Z');
const nightSlot = dueSlot(night);
assert.equal(nightSlot.key, '2026-12-29:22:00', 'the 22:00Z slot belongs to the next Dubai day');
const nightState = { posts: [posted('2026-12-28:18:00', '2026-12-28T18:00:00.000Z', '2026-12-28T18:14:03.000Z', 8072)] };
const nightStep = plan(nightState, night);
assert.equal(nightStep.action, 'post');
assert.deepEqual(nightStep.superseded, [],
  'no slot of 29 December may be declined at 22:13Z on 28 December: none of them has happened yet');

// ولا فتحة من فتحات ذلك اليوم الخمس يُسمح لها بالظهور في أي صيغة
for (const s of ['02:00', '06:00', '10:00', '14:00', '18:00']) {
  assert.ok(!nightStep.superseded.some((r) => r.key === `2026-12-29:${s}`), `2026-12-29:${s} must not be superseded before its time`);
}

// ---- 2. الفتحة المتأخرة المشروعة: 10:00Z تُخدم 10:37Z، والفتحتان السابقتان مضتا فعلاً ----
const late = new Date('2026-12-15T10:37:00Z');
const lateSlot = dueSlot(late);
assert.equal(lateSlot.key, '2026-12-15:10:00');
const lateStep = plan({ posts: [] }, late);
assert.equal(lateStep.action, 'post');
assert.deepEqual(lateStep.superseded.map((r) => r.key), ['2026-12-15:02:00', '2026-12-15:06:00']);
assert.deepEqual(lateStep.superseded.map((r) => r.slot), ['2026-12-15T02:00:00.000Z', '2026-12-15T06:00:00.000Z'],
  'each declined row carries the instant of its own slot, not now minus an offset');

// ---- 3. فتحة لها صف بالفعل لا تُكتب مرتين ----
const withRow = { posts: [posted('2026-12-15:02:00', '2026-12-15T02:00:00.000Z', '2026-12-15T02:07:00.000Z')] };
assert.deepEqual(plan(withRow, late).superseded.map((r) => r.key), ['2026-12-15:06:00']);

// ---- 4. الفحص الذاتي: التجاوز المشروع يمر، والصف الذي يشير إلى يوم آخر يسقط ----
const dir = mkdtempSync(join(tmpdir(), 'telegram-supersede-'));
const selfcheck = fileURLToPath(new URL('../scripts/slot-selfcheck.mjs', import.meta.url));
const nowIso = new Date().toISOString();
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
const at = (slot) => slotInstant(day, slot).toISOString();
const runCheck = (rows) => {
  const file = join(dir, 'state.json');
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify({ posts: rows }));
  return spawnSync(process.execPath, [selfcheck, '--state', file, '--audit'], { encoding: 'utf-8', env: { ...process.env, TG_LIB: '1' } });
};

// مشروع: الفتحة السابقة تجاوزتها الفتحة التي خدمها المنشور، والبطاقة موجودة، والطابع الزمني هو لحظة الفتحة.
// الفحص الذاتي يحكم على الفتحات المستحقة في اللحظة التي يعمل فيها، فالاختبار يبني صفوفه من نفس الدالة
// (dueSlot) بدل يوم ثابت: الحالة التي كانت تُبنى على «اليوم» تنقلب حمراء بعد الظهر، لأن فتحات الصباح
// تصبح مستحقة بلا صفوف. اختبار يصير أحمر على سلوك صحيح يُعلّم الجميع تجاهل الأحمر (Main, 29 Dec 2026).
const nowMs = Date.now();
const served = dueSlot(new Date(nowMs));
// الفتحة السابقة تُحسب من لحظة الفتحة المخدومة لا من الساعة، وإلا صار الفارق صفرًا في الدقائق الاثنتي
// عشرة التي تسبق كل فتحة، فتنهار الحالة إلى صف واحد بدل صف متجاوَز وصف بطاقة.
const earlier = dueSlot(new Date(served.at.getTime() - 13 * 60000));
assert.notEqual(earlier.key, served.key, 'the fixture needs two different slots');
const servedHm = served.key.split(':').slice(1).join(':');
const goodRows = [
  { key: earlier.key, day: earlier.key.split(':')[0], slot: earlier.at.toISOString(), at: new Date(nowMs - 5 * 60000).toISOString(), status: 'skipped', reason: `superseded by ${servedHm}` },
  { key: served.key, day: served.key.split(':')[0], slot: served.at.toISOString(), at: new Date(nowMs - 6 * 60000).toISOString(), message_id: 8100 },
];
// الحارس الذي يمنع عودة العطل: الفحص الذاتي يطالب بصف لكل فتحة مستحقة في لحظته، فالاختبار يتحقق من أنه
// يغطي كل ما سيطالب به قبل أن يشغّله. بهذا يصير الاختبار مستقلاً عن ساعة اليوم بالبناء لا بالحظ.
const demanded = [dueSlot(new Date(nowMs)), dueSlot(new Date(nowMs - 12 * 60000 - 1000))];
for (const w of demanded) {
  assert.ok(goodRows.some((r) => r.key === w.key && Math.abs(Date.parse(r.slot) - w.at.getTime()) < 60000),
    `the fixture must cover ${w.key}, which the self-check will demand at this hour`);
}
const good = runCheck(goodRows);
assert.equal(good.status, 0, `a legitimate supersede must pass the self-check (${earlier.key} superseded by ${served.key}):\n${good.stdout}${good.stderr}`);

// الليلة الماضية: المفتاح يقول 29 ديسمبر والطابع الزمني من 28 ديسمبر
const lie = runCheck([
  { key: '2026-12-29:02:00', day: '2026-12-29', slot: '2026-12-28T02:00:00.000Z', at: nowIso, status: 'skipped', reason: 'superseded by 22:00' },
  { key: '2026-12-29:22:00', day: '2026-12-29', slot: '2026-12-28T22:00:00.000Z', at: nowIso, message_id: 8073 },
]);
assert.equal(lie.status, 1, 'a row that names one slot and is stamped with another must fail the self-check');
assert.match(lie.stderr, /DECLINE NOT PROVEN: 2026-12-29:02:00/);

// تجاوز بلا بطاقة أحدث: لا إثبات
const unproven = runCheck([
  { key: `${day}:02:00`, day, slot: at('02:00'), at: nowIso, status: 'skipped', reason: 'superseded by 10:00' },
]);
assert.equal(unproven.status, 1, 'a decline with no card for a later slot must fail');
assert.match(unproven.stderr, /no card exists for a later slot/);

// ---- 5. الليلة التي كشفها التشغيل 53045994282 (1 Jan 2027): فتحة 18:00Z من 31 ديسمبر تجاوزتها بطاقة
// 22:00Z التي مفتاحها يوم دبي التالي. هذا الاختبار يثبّت الساعة، لأن العطل لا يظهر إلا بعد 22:00Z وكان
// يمر أخضر بقية اليوم. الفحص القديم كان يطلب البطاقة في نفس اليوم فيسقط التجاوز المشروع.
const nightRun = (rows) => {
  const file = join(dir, 'night.json');
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify({ posts: rows }));
  return spawnSync(process.execPath, [selfcheck, '--state', file, '--audit', '--now', '2026-12-31T22:07:00.000Z'], { encoding: 'utf-8', env: { ...process.env, TG_LIB: '1' } });
};
const nightRows = [
  { key: '2026-12-31:18:00', day: '2026-12-31', slot: '2026-12-31T18:00:00.000Z', at: '2026-12-31T22:07:31.000Z', status: 'skipped', reason: 'superseded by 22:00' },
  { key: '2027-01-01:22:00', day: '2027-01-01', slot: '2026-12-31T22:00:00.000Z', at: '2026-12-31T22:13:56.000Z', message_id: 8091 },
];
const nightOk = nightRun(nightRows);
assert.equal(nightOk.status, 0, `a supersede by a card keyed to the next Dubai day must pass:\n${nightOk.stdout}${nightOk.stderr}`);

// ونفس الصف بلا تلك البطاقة يجب أن يبقى أحمر: الإثبات في الاتجاهين.
const nightBare = nightRun([nightRows[0]]);
assert.equal(nightBare.status, 1, 'a decline with no later card anywhere must still fail');
assert.match(nightBare.stderr, /no card exists for a later slot than/);

rmSync(dir, { recursive: true, force: true });
console.log('telegram-supersede: 6 cases, the nights of 28 and 31 Dec reproduced as they happened');
