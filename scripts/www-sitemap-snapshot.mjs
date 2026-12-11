// www-sitemap-snapshot.mjs — يحفظ قائمة روابط sitemap الموقع www.maelumatii.com يوميًا، ويطبع الفرق
// عن اللقطة السابقة (روابط ظهرت / اختفت). الغرض: إذا تغيّر عدد الصفحات في Search Console نعرف بالضبط
// أي صفحات ظهرت أو اختفت، بدل التخمين.
import fs from 'node:fs';

const OUT = 'data/www-sitemap-urls.json';
const FILES = ['https://www.maelumatii.com/sitemap-1.xml', 'https://www.maelumatii.com/sitemap-2.xml'];

const urls = [];
for (const f of FILES) {
  const res = await fetch(f, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; maelumatii-snapshot/1.0)' } });
  if (!res.ok) { console.error('fetch failed', f, res.status); process.exit(1); }
  const xml = await res.text();
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) urls.push(m[1].trim());
}
const now = new Date().toISOString();
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
const set = [...new Set(urls)].sort();

const snap = { taken_at: now, count: set.length, urls: set };
fs.writeFileSync(OUT, JSON.stringify(snap, null, 0));

if (!prev) {
  console.log(JSON.stringify({ first_snapshot: true, count: set.length }));
} else {
  const before = new Set(prev.urls || []);
  const after = new Set(set);
  const added = set.filter((u) => !before.has(u));
  const removed = (prev.urls || []).filter((u) => !after.has(u));
  console.log(JSON.stringify({ count: set.length, previous: prev.count, added, removed, taken_at: now }));
}
