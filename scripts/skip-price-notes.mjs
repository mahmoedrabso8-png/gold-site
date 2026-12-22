// Adds google-anno-skip to every page title, and to every heading, label, paragraph, list item or table
// cell that states a price, so an ad intent chip cannot land inside copy a reader has to be able to read. Runs over the built dist/ after
// build.mjs, before the deploy. The rule is the owner's: no chip inside any element whose text talks
// about a price. Elements that already carry the class are left alone.
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'dist';
const CUR = /سعر|أسعار|مصنعية|رسوم|تكلفة|\bpric(?:e|es|ed|ing)\b|\brates?\b|\bcharg(?:e|es|ed|ing)\b|\bcosts?\b|\bfees?\b|[$€£]\s?\d|\b(?:USD|SAR|AED|EGP|EUR|GBP|KWD|QAR|BHD|OMR|JOD|IQD)\b\s?\d|(\d[\d,.]*\s*(?:ريال|درهم|جنيه|دولار|ر\.س|ج\.م|د\.إ|SAR|AED|EGP|USD|KWD|QAR|BHD|OMR|JOD|IQD|EUR|GBP|CHF|JPY|CNY))/i;
const TAG = /<(p|li|td|h1|h2|h3|label)(\s[^>]*)?>([\s\S]*?)<\/\1>/g;

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

let files = 0, marked = 0;
for (const f of walk(OUT)) {
  const s = fs.readFileSync(f, 'utf8');
  let pos = 0, changed = false;
  const parts = [];
  for (const m of s.matchAll(TAG)) {
    const attrs = m[2] || '';
    const inner = m[3];
    if (attrs.includes('google-anno-skip')) continue;
    const text = inner.replace(/<[^>]+>/g, ' ');
    if (m[1] !== 'h1' && !CUR.test(text)) continue;
    marked++;
    const newAttrs = /class="/.test(attrs)
      ? attrs.replace(/class="([^"]*)"/, (_, c) => `class="${c} google-anno-skip"`)
      : attrs + ' class="google-anno-skip"';
    parts.push(s.slice(pos, m.index));
    parts.push(`<${m[1]}${newAttrs}>${inner}</${m[1]}>`);
    pos = m.index + m[0].length;
    changed = true;
  }
  if (changed) {
    parts.push(s.slice(pos));
    fs.writeFileSync(f, parts.join(''));
    files++;
  }
}
console.log(`skip-price-notes: ${marked} elements in ${files} files`);
