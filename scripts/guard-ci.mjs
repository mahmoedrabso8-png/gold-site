// Slot guard, run by Actions rather than by an agent's session (Main, 28 Dec 2026).
//
// Why it exists: on 28 Dec the 11:00 Riyadh KSA tip was 34 minutes late because the keeper's guard
// pass is a command an agent runs on a wake, and the wake landed while that agent was inside a long
// build. A guard that depends on an agent being free is one long build away from a missing card.
// This one runs on GitHub's clock instead, so a busy session cannot block it.
//
// What it does NOT do: fix the scheduler. GitHub drops most scheduled fires on this repo (measured
// 2%-21% of declared fires, lateness from minutes to nineteen hours). This is a second, independent
// dispatcher on a scheduler that drops fires - better than one dispatcher on a bad scheduler, not a
// repair for the scheduler. Do not read a green run here as "the problem is closed".
//
// Rules it obeys, all of them Main's:
// - dispatch only. It never posts to a channel; the poster decides whether a card may post. On the KSA
//   cards a covering run that recorded that it did not post gets ONE retry, not a loop (30 Dec 2026:
//   a permanent per-card latch meant one wrong read cost a card for good). The gold slot keeps the
//   poster's answer as final, because a retry there risks a second post on the gold channel.
// - the gold card's grace is 12 minutes past the slot, the deals grace is 10 minutes past send_at.
// - one issue, updated, never a new one per pass.
// - a slot it can see is missed and cannot dispatch is said in that issue and fails the run, rather
//   than staying quiet.
import fs from 'node:fs';
import { dueSlot } from '../telegram.mjs';
import { decideSlot } from './guard-decision.mjs';

const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY;
const API = 'https://api.github.com';
const STATE = 'data/guard-ci-state.json';
const ISSUE_TITLE = 'Slot guard';
const GOLD = { workflow: 'telegram.yml', state: 'data/telegram-price-state.json', graceMs: 12 * 60e3 };
const DEALS = { workflow: 'ksa-deals.yml', queue: 'data/ksa-deals-queue.json', lastCheck: 'data/ksa-deals-last-check.json', graceMs: 10 * 60e3 };

const H = {
  authorization: `Bearer ${TOKEN}`,
  accept: 'application/vnd.github+json',
  'user-agent': 'gold-site-slot-guard',
  'x-github-api-version': '2022-11-28',
};
async function gh(path, init = {}) {
  const r = await fetch(API + path, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const text = await r.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: r.status, body };
}

const state = (() => {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return {}; }
})();
state.attempts = state.attempts || {};
state.reported = state.reported || [];
let stateChanged = false;
function saveState() { fs.writeFileSync(STATE, JSON.stringify(state, null, 1)); }

const now = new Date();
const attention = [];
const acted = [];
const notes = [];

async function runsFor(workflow) {
  const r = await gh(`/repos/${REPO}/actions/workflows/${workflow}/runs?per_page=20`);
  if (r.status !== 200) {
    notes.push(`${workflow}: run list unreadable (http ${r.status}); cannot tell a missed slot from a sent one, so this pass will not dispatch on a guess`);
    return null;
  }
  return r.body.workflow_runs || [];
}

async function dispatch(workflow, why, key) {
  const r = await gh(`/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (r.status === 204) {
    acted.push(`${workflow} - ${why}`);
    state.attempts[key] = now.toISOString();
    stateChanged = true;
    return true;
  }
  attention.push(`${workflow} could not be dispatched (http ${r.status}) - ${why}. A card is promised and nothing has asked for it.`);
  return false;
}

// The queue comes from the API, not the checkout: a run that starts a few seconds after the poster
// commits would otherwise read a stale file and report a card missing that has just been sent.
async function readQueue() {
  const r = await gh(`/repos/${REPO}/contents/${DEALS.queue}?ref=main`);
  if (r.status === 200 && r.body && r.body.content) {
    try { return JSON.parse(Buffer.from(r.body.content, 'base64').toString('utf8')); } catch {}
  }
  try { return JSON.parse(fs.readFileSync(DEALS.queue, 'utf8')); } catch { return null; }
}

// The poster writes what its check found (data/ksa-deals-last-check.json): when it looked, which card
// it was about, whether it posted (with the id and message id), and the words it printed. The guard
// reads that record instead of reading the existence of a run, which is what a green run that did
// nothing used to look like. One read per pass.
let lastCheckCache;
async function readLastCheck() {
  if (lastCheckCache !== undefined) return lastCheckCache;
  const r = await gh(`/repos/${REPO}/contents/${DEALS.lastCheck}?ref=main`);
  if (r.status === 200 && r.body && r.body.content) {
    try { lastCheckCache = JSON.parse(Buffer.from(r.body.content, 'base64').toString('utf8')); return lastCheckCache; } catch {}
  }
  try { lastCheckCache = JSON.parse(fs.readFileSync(DEALS.lastCheck, 'utf8')); } catch { lastCheckCache = null; }
  return lastCheckCache;
}

// One place that turns a decision into an action, so the three cards cannot drift apart again.
async function actOn(decision, { workflow, key }) {
  if (decision.action === 'dispatch') return dispatch(workflow, decision.why, key);
  if (decision.action === 'attention') attention.push(decision.why);
  else notes.push(decision.why);
  return false;
}

// ---- gold card (telegram.yml) ------------------------------------------------
try {
  const slot = dueSlot(now);
  const posts = (JSON.parse(fs.readFileSync(GOLD.state, 'utf8')).posts) || [];
  const row = posts.find((p) => p.key === slot.key);
  const posted = row && !row.status;
  if (posted) {
    notes.push(`gold ${slot.key}: posted${row.message_id ? ` (message ${row.message_id})` : ''}`);
  } else if (now.getTime() < slot.at.getTime() + GOLD.graceMs) {
    notes.push(`gold ${slot.key}: inside its 12-minute grace, the poster's own fire owns it`);
  } else if (state.attempts[`gold:${slot.key}`]) {
    notes.push(`gold ${slot.key}: already dispatched at ${state.attempts[`gold:${slot.key}`]}`);
  } else {
    const runs = await runsFor(GOLD.workflow);
    if (runs) {
      // graceMs 0 and attemptAt null: the two branches above already own those cases, so the decision
      // here is only about whether a run actually covered the slot.
      // The poster writes data/gold-last-check.json on every path, including the closed-day skip that
      // used to leave no record at all (Main, 2 Jan 2027). Without it this call could not tell a card
      // declined by rule from a card lost, and reported the worse of the two.
      let goldCheck = null;
      try { goldCheck = JSON.parse(fs.readFileSync(GOLD.check, 'utf8')); } catch { goldCheck = null; }
      const d = decideSlot({
        now, dueAt: slot.at.getTime(), graceMs: 0, runs, attemptAt: null, lastCheck: goldCheck,
        label: `gold ${slot.key}`, retryOnDecline: false,
      });
      await actOn(d, { workflow: GOLD.workflow, key: `gold:${slot.key}` });
    }
  }
} catch (e) {
  attention.push(`gold check failed: ${e.message}`);
}

// ---- KSA deals (ksa-deals.yml) ----------------------------------------------
try {
  const q = await readQueue();
  if (!q) { attention.push('deals: queue unreadable from the API and from the checkout, so this pass cannot tell what is due'); throw new Error('queue unreadable'); }
  const broken = q.filter((c) => c.status === 'queued' && Date.parse(c.expire_at) + 60000 < now.getTime());
  for (const c of broken) {
    if (state.reported.includes(c.id)) continue;
    attention.push(`${c.id}: its stated validity (${c.expire_at}) passed while it was still queued - a card was promised to the channel and never sent`);
    state.reported.push(c.id);
    stateChanged = true;
  }
  const due = q.filter(
    (c) => c.status === 'queued' && Date.parse(c.send_at) + DEALS.graceMs <= now.getTime() && Date.parse(c.expire_at) > now.getTime()
  );
  if (!due.length) notes.push('deals: nothing due');
  for (const c of due) {
    const key = `deals:${c.id}`;
    const at = state.attempts[key];
    if (at) { notes.push(`deals ${c.id}: already dispatched at ${at}`); continue; }
    const runs = await runsFor(DEALS.workflow);
    if (!runs) continue;
    const d = decideSlot({
      now, dueAt: Date.parse(c.send_at), graceMs: 0, runs, attemptAt: null,
      lastCheck: await readLastCheck(), label: `deals ${c.id}`, retryOnDecline: true,
    });
    await actOn(d, { workflow: DEALS.workflow, key });
  }
} catch (e) {
  attention.push(`deals check failed: ${e.message}`);
}

// ---- KSA price card (13:00 Riyadh = 10:00Z) ----------------------------------
// The price card has no queue row until it posts, so the deals rule cannot see it: nothing is queued
// to be due. This keys on the ABSENCE of the day's row, the same way the keeper's local guard does.
// Added 28 Dec after the card sat 46 minutes past its slot with no run behind it.
try {
  const q = await readQueue();
  if (!q) { attention.push('price: queue unreadable from the API and from the checkout'); throw new Error('queue unreadable'); }
  const riyadhDay = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
  const cardId = `price-${riyadhDay}`;
  const row = q.find((x) => x.id === cardId);
  const slotAt = Date.parse(riyadhDay + 'T10:00:00Z');
  const dueAt = slotAt + DEALS.graceMs;
  if (riyadhDay < '2026-12-07') {
    notes.push(`price ${cardId}: card not switched on yet`);
  } else if (row) {
    notes.push(`price ${cardId}: posted${row.message_id ? ` (message ${row.message_id})` : ''}`);
  } else if (now.getTime() < dueAt) {
    notes.push(`price ${cardId}: inside its grace until ${new Date(dueAt).toISOString()}`);
  } else if (state.attempts[`price:${cardId}`]) {
    notes.push(`price ${cardId}: already dispatched at ${state.attempts[`price:${cardId}`]}`);
  } else {
    const runs = await runsFor(DEALS.workflow);
    if (runs) {
      const d = decideSlot({
        now, dueAt: slotAt, graceMs: 0, runs, attemptAt: null,
        lastCheck: await readLastCheck(), label: `price ${cardId}`, retryOnDecline: true,
      });
      await actOn(d, { workflow: DEALS.workflow, key: `price:${cardId}` });
    }
  }
} catch (e) {
  attention.push(`price check failed: ${e.message}`);
}

if (stateChanged) saveState();

// ---- one issue, updated ------------------------------------------------------
const list = (a) => (a.length ? a.map((x) => `- ${x}`).join('\n') : '- nothing');
const body = [
  `Last pass: ${now.toISOString()}`,
  '',
  '**Attention**',
  list(attention),
  '',
  '**Dispatched this pass**',
  list(acted),
  '',
  '**Skipped, and why**',
  list(notes),
  '',
  '---',
  'Standing note: this guard is a second dispatcher, not a scheduler fix. GitHub drops most scheduled',
  'fires on this repo (measured 2%-21% of declared fires, lateness from minutes to nineteen hours).',
  'A green run here means the guard did its job on this pass, not that the slots now have a clock.',
  "Only a trigger outside GitHub's scheduler gives them one.",
].join('\n');

try {
  const open = await gh(`/repos/${REPO}/issues?state=open&per_page=50`);
  const found = (open.body || []).find((i) => i.title === ISSUE_TITLE && !i.pull_request);
  if (found) await gh(`/repos/${REPO}/issues/${found.number}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body }) });
  else await gh(`/repos/${REPO}/issues`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: ISSUE_TITLE, body }) });
} catch (e) {
  console.error(`could not write the issue: ${e.message}`);
}

console.log(JSON.stringify({ attention, acted, notes }, null, 1));

// Per-target verdicts (Main, 2 Jan 2027). On 2 Jan this pass was awake, refused the gold 06:00Z card
// because it could not tell whether it posted, and that refusal was reported as one verdict for the whole
// run. The three targets are separate jobs with separate owners: uncertainty about the gold card must not
// be readable as uncertainty about the KSA tip, and each line here says which target refused and why.
// Each target already runs in its own try/catch above, so one refusal cannot stop another's dispatch; this
// makes the record say the same thing the code does.
const TARGETS = ['gold', 'deals', 'price'];
const refused = [];
for (const t of TARGETS) {
  const mine = attention.filter((x) => String(x).startsWith(t));
  const done = acted.filter((x) => String(x.label || x.key || '').startsWith(t));
  const line = mine.length
    ? `REFUSED - ${mine.join('; ')}`
    : done.length
      ? `acted - ${done.map((x) => x.key || x.label).join(', ')}`
      : 'no refusal, nothing to dispatch';
  console.log(`${t}: ${line}`);
  if (mine.length) refused.push(t);
}

if (attention.length) {
  console.log(`ATTENTION: ${attention.length} item(s) need a person, on ${refused.join(', ') || 'no named target'}`);
  process.exit(1);
}
console.log('nothing to report');
