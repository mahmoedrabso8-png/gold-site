// How late was each gold card, and what put it there?
//
// Main, 28 Dec 2026: the guard's punctuality is bounded by wake delivery, not by its :12 offset - his own
// scheduled wakes that day arrived 72 and 54 minutes late, and the keeper's slot-anchored pass was 7
// minutes late. So the honest promise is: if the poster's own run lands, the card is on time; if it does
// not, the card is as late as the wake. This prints the evidence for that sentence, one line per card, so
// the claim can be checked rather than remembered.
//
// It also answers the question Main asked next: is the :55 fire landing inside the 12-minute lead and
// serving the coming slot a pattern or luck? That shows up as a NEGATIVE delta from a schedule event.
//
// Usage: node scripts/slot-lateness.mjs [--hours 48]
import fs from 'node:fs';

const argi = process.argv.indexOf('--hours');
const HOURS = argi > -1 ? Number(process.argv[argi + 1]) : 48;
const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY || 'mahmoedrabso8-png/gold-site';
const H = { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'slot-lateness' };

const state = JSON.parse(fs.readFileSync('data/telegram-price-state.json', 'utf8'));
const since = Date.now() - HOURS * 3600e3;
const posts = (state.posts || [])
  .filter((p) => !p.status && Date.parse(p.at) >= since)
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

let runs = [];
try {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/telegram.yml/runs?per_page=40`, { headers: H });
  runs = (await r.json()).workflow_runs || [];
} catch { console.error('run list unreadable; lateness only, no attribution'); }

const pad = (s, n) => String(s).padEnd(n);
console.log(pad('slot', 20) + pad('posted', 9) + pad('delta', 9) + pad('msg', 7) + 'what posted it');
for (const p of posts) {
  const at = Date.parse(p.at);
  const slotAt = Date.parse(p.slot);
  const delta = Math.round((at - slotAt) / 60000);
  const run = runs
    .filter((r) => Date.parse(r.created_at) <= at + 5000 && at - Date.parse(r.created_at) < 10 * 60000)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const what = run ? `${run.event} run #${run.run_number} created ${run.created_at}` : 'no run within 10 min (unknown)';
  console.log(pad(p.key, 20) + pad(new Date(at).toISOString().slice(11, 19) + 'Z', 9) + pad((delta >= 0 ? '+' : '') + delta + 'm', 9) + pad(p.message_id || '-', 7) + what);
}
if (!posts.length) console.log(`no posted cards in the last ${HOURS}h`);
