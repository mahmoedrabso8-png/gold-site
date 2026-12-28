// دمج أرشيف DGJG بعد تعارض rebase: الأرشيف يكتبه هذا الـworkflow وworkflow آخر في اللحظة نفسها،
// فـ`git pull --rebase` على ملف JSON يتعارض، والتعارض ليس عطلًا عابرًا — إعادة المحاولة لا تصلحه،
// والقراءة التي في هذا التشغيل كانت تُفقد (Main، 28 ديسمبر 2026).
//
// الدمج بالقيمة لا بالنص: لكل يوم فتحاته (am/pm/ev)، وفتحة هذا التشغيل تغلب نسخة origin لنفس
// الفتحة، لأنها الأحدث. هذا هو معنى addRead في dgjg-history.mjs، وهي idempotent لكل فتحة.
//
// الاستخدام: node scripts/merge-dgjg-archive.mjs <ours.json> <theirs.json>  → المدمج على stdout
// يخرج بـ1 إن لم تصل فتحة هذا التشغيل إلى الناتج: مسار دمج ينتهي والقراءة ما زالت غائبة أسوأ من
// الـrebase، لأنه يبدو معالَجًا.
import fs from 'node:fs';

const [oursPath, theirsPath] = process.argv.slice(2);
const read = (p) => {
  try { const d = JSON.parse(fs.readFileSync(p, 'utf8')); return Array.isArray(d.days) ? d : { days: [] }; }
  catch { return { days: [] }; }
};
const ours = read(oursPath), theirs = read(theirsPath);

const byDay = new Map();
for (const d of theirs.days) byDay.set(d.day, { day: d.day, slots: { ...(d.slots || {}) } });
for (const d of ours.days) {
  const cur = byDay.get(d.day) || { day: d.day, slots: {} };
  byDay.set(d.day, { day: d.day, slots: { ...cur.slots, ...(d.slots || {}) } });
}
const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
const merged = { days };

// أحدث فتحة عندنا يجب أن تكون في الناتج بنفس الطابع الزمني.
const newest = ours.days
  .flatMap((d) => Object.entries(d.slots || {}).map(([slot, s]) => ({ day: d.day, slot, at: s.at })))
  .filter((x) => x.at)
  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];

if (newest) {
  const got = merged.days.find((d) => d.day === newest.day)?.slots?.[newest.slot];
  if (!got || got.at !== newest.at) {
    console.error(`::error title=DGJG merge lost the reading::${newest.day} ${newest.slot} at ${newest.at} is not in the merged archive; refusing to commit a merge that dropped it.`);
    process.exit(1);
  }
  console.error(`merge-dgjg-archive: ${merged.days.length} days; kept ${newest.day} ${newest.slot} at ${newest.at}`);
}
process.stdout.write(JSON.stringify(merged, null, 1) + '\n');
