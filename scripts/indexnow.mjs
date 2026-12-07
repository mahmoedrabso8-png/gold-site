import fs from 'node:fs';

const HOST = 'www.maelumatii.com';
const SITEMAP = 'dist/sitemap.xml';
const KEY = 'e4a9f2c8b1d047e6a3c58f12d9e7b401';

try {
  const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const xml = fs.readFileSync(SITEMAP, 'utf8');
  // sitemap.xml is a sitemap index; the page URLs live in its child files.
  const urls = (/<sitemapindex/.test(xml)
    ? locs(xml).flatMap((u) => { try { return locs(fs.readFileSync('dist/' + new URL(u).pathname.replace(/^\//, ''), 'utf8')); } catch { return []; } })
    : locs(xml)).slice(0, 200);
  if (!urls.length) process.exit(0);
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls }),
    signal: AbortSignal.timeout(15000),
  });
  console.log(`IndexNow ${HOST}: HTTP ${res.status} (${urls.length} URLs)`);
} catch (e) {
  console.warn(`IndexNow skipped (${HOST}): ${e.message}`);
}
