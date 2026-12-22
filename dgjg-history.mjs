// Our archive of the Dubai Jewellery Group (DGJG) suggested retail price.
// The source answers every date with today's price, so past days cannot be fetched: the archive only holds
// prices this site read itself. Shape: {days:[{day, slots:{am|pm|ev:{at,k24,k22,k21,k18}}}]}
import fs from 'node:fs/promises';

const FILE = 'data/dgjg-history.json';
const KS = [24, 22, 21, 18];
const KEEP_DAYS = 800;

export function dubaiSlot(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const local = new Date(t + 4 * 3600000);   // the UAE has no daylight saving
  const h = local.getUTCHours();
  // Before 9:00 the page can still carry the previous evening's price, so that read belongs to no day.
  if (h < 9) return null;
  return { day: local.toISOString().slice(0, 10), slot: h < 13 ? 'am' : h < 18 ? 'pm' : 'ev' };
}

export function addRead(hist, retail) {
  const at = retail && dubaiSlot(retail.readAt);
  if (!at || !KS.every(k => retail.karats[k] > 0)) return hist;
  const days = hist.days.slice();
  let i = days.findIndex(d => d.day === at.day);
  if (i < 0) { days.push({ day: at.day, slots: {} }); i = days.length - 1; }
  days[i] = { day: at.day, slots: { ...days[i].slots, [at.slot]: { at: retail.readAt, ...Object.fromEntries(KS.map(k => ['k' + k, Number(retail.karats[k])])) } } };
  days.sort((a, b) => a.day.localeCompare(b.day));
  return { days: days.slice(-KEEP_DAYS) };
}

export async function recordDgjg(retail) {
  let hist = { days: [] };
  try { const d = JSON.parse(await fs.readFile(FILE, 'utf8')); if (Array.isArray(d.days)) hist = d; }
  catch (e) { if (e.code !== 'ENOENT') { console.warn('dgjg history unreadable, not overwritten:', e.message); return hist; } }
  const next = addRead(hist, retail);
  if (next !== hist) await fs.writeFile(FILE, JSON.stringify(next, null, 1) + '\n');
  return next;
}

const last = d => d && (d.slots.ev || d.slots.pm || d.slots.am);

// Shown once there is something to compare: two readings, on one day or across days.
export function dgjgTable(hist, L) {
  const days = (hist && hist.days) || [], en = L === 'en';
  if (days.reduce((n, d) => n + Object.keys(d.slots).length, 0) < 2) return '';
  const f = v => v > 0 ? v.toFixed(2) : '—';
  const today = days[days.length - 1], prev = days[days.length - 2];
  const date = d => new Intl.DateTimeFormat(en ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(d + 'T00:00:00Z'));
  const week = days.slice(-8, -1).reverse();
  return `<section class="card-section"><h2>${en ? 'Dubai shop price: morning, afternoon and evening' : 'سعر محلات دبي صباحاً وظهراً ومساءً'}</h2><div class="table-wrap"><table class="data-table">
<thead><tr><th>${en ? 'Karat' : 'العيار'}</th><th>${en ? 'Morning' : 'صباحاً'}</th><th>${en ? 'Afternoon' : 'ظهراً'}</th><th>${en ? 'Evening' : 'مساءً'}</th><th>${prev ? date(prev.day) : (en ? 'Previous day' : 'اليوم السابق')}</th></tr></thead><tbody>
${KS.map(k => `<tr><td><strong>${en ? k + 'K' : 'عيار ' + k}</strong></td>${['am', 'pm', 'ev'].map(s => `<td class="n">${f(today.slots[s] && today.slots[s]['k' + k])}</td>`).join('')}<td class="n">${f(last(prev) && last(prev)['k' + k])}</td></tr>`).join('')}
</tbody></table></div><p class="note" data-nosnippet>${en ? `Prices for ${date(today.day)}, AED per gram. Each column is the last DGJG price this site read in that part of the day (Dubai time).` : `أسعار ${date(today.day)} بالدرهم للغرام. كل عمود هو آخر سعر DGJG قرأه الموقع في تلك الفترة بتوقيت دبي.`}</p>${week.length > 1 ? `
<details class="faq"><summary>${en ? 'Previous days' : 'الأيام السابقة'}</summary><div class="table-wrap"><table class="data-table"><thead><tr><th>${en ? 'Day' : 'اليوم'}</th>${KS.map(k => `<th>${en ? k + 'K' : 'عيار ' + k}</th>`).join('')}</tr></thead><tbody>${week.map(d => `<tr><td>${date(d.day)}</td>${KS.map(k => `<td class="n">${f(last(d)['k' + k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : ''}</section>`;
}
