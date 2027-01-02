#!/usr/bin/env node
// Slot pass timing, four numbers kept apart (Main, 2 Jan 16:06 and 16:07).
//
// One "seconds after slot" number hides which part went wrong, so each pass records them separately:
//   wake_lag_s      scheduled fire -> wake delivered to the agent   (the platform's)
//   pass_s          wake delivered -> pass finished                 (ours)
//   run_offset_s    run created minus the slot: negative means the run was created BEFORE the slot, which
//                   is the only shape that has been punctual so far (growth's 13:59:54 run, card at +8s)
//   card_offset_s   card posted minus the slot
//   held            whether the workflow itself held until the slot second (Main, 2 Jan 17:23). "no" means the
//                   card was timed by whatever dispatched the run, so its punctuality is that dispatcher's lag.
// Usage:
//   node slot-pass-timing.mjs --slot 2027-01-02T14:00:00Z --scheduled 2027-01-02T14:02:00Z --delay 212.5 \
//     --start 2027-01-02T14:05:46Z --end 2027-01-02T14:05:46Z --dispatched no --run "#241" \
//     --run-created 2027-01-02T13:59:54Z --card-at 2027-01-02T14:00:08Z --note "growth's producer served it"
import fs from 'node:fs';
const FILE = '/home/sandbox/.state/slot-pass-timing.jsonl';
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : undefined; };
const slotMs = Date.parse(arg('slot'));
const scheduledMs = Date.parse(arg('scheduled'));
const lagMs = Number(arg('delay')) * 1000;
const runCreated = arg('run-created');
const cardAt = arg('card-at');
const row = {
  // Every row is identifiable and carries its provenance (state/README.md): a correction names the row it
  // replaces, and a row reconstructed afterwards is marked rather than passed off as measured.
  id: 't-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
  source: arg('source') || 'measured',
  ...(arg('supersedes') ? { supersedes: arg('supersedes') } : {}),
  slot: arg('slot'),
  scheduled: arg('scheduled'),
  wake_arrival: new Date(scheduledMs + lagMs).toISOString(),
  pass_end: arg('end'),
  wake_lag_s: Number(arg('delay')),
  pass_s: Math.round((Date.parse(arg('end')) - (scheduledMs + lagMs)) / 1000),
  run_created: runCreated || null,
  run_offset_s: runCreated ? Math.round((Date.parse(runCreated) - slotMs) / 1000) : null,
  run_before_slot: runCreated ? Date.parse(runCreated) <= slotMs : null,
  card_at: cardAt || null,
  card_offset_s: cardAt ? Math.round((Date.parse(cardAt) - slotMs) / 1000) : null,
  held: arg('held') || 'no',
  dispatched: arg('dispatched'),
  run: arg('run') || null,
  note: arg('note') || null,
};
fs.appendFileSync(FILE, JSON.stringify(row) + '\n');
console.log(JSON.stringify(row));
// Commit the row now, not at the next pass: this recorder is the measurement, and a line that exists
// only in /home/sandbox can vanish with the sandbox (Main, 2 Jan 2027).
try {
  const { spawnSync } = await import('node:child_process');
  spawnSync(process.execPath, [new URL('./state-sync.mjs', import.meta.url).pathname], { stdio: 'inherit' });
} catch (e) {
  console.log('ATTENTION: state-sync-failed - ' + e.message);
}
