// Draws the share picture, the app icons and favicon.ico from site/art.html. Run it by hand after changing that file:
//   npm i --no-save playwright-core && node scripts/art.mjs      (uses the Chrome that is installed)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, channel: process.env.CHROME ? undefined : 'chrome', args: ['--allow-file-access-from-files'] });
async function shot(name, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(pathToFileURL('site/art.html') + '#' + name);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const png = await page.screenshot({ omitBackground: name === 'fav' });
  await page.close();
  return png;
}
fs.mkdirSync('site/icons', { recursive: true });
fs.writeFileSync('site/icons/og-uae.png', await shot('og', 1200, 630));
for (const n of [96, 192, 512]) fs.writeFileSync(`site/icons/icon-${n}x${n}.png`, await shot('icon', n, n));

// favicon.ico holds three PNG pictures: a 6-byte header, a 16-byte entry for each, then the pictures.
const sizes = [16, 32, 48], pics = [];
for (const n of sizes) pics.push(await shot('fav', n, n));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((n, i) => { const o = 6 + 16 * i; head[o] = n; head[o + 1] = n; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(pics[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += pics[i].length; });
fs.writeFileSync('favicon.ico', Buffer.concat([head, ...pics]));
await browser.close();
