// The wake fire log, kept in the repo instead of in the sandbox (Main, 2 Jan 2027).
//
// Why: /home/sandbox is restored from a saved snapshot when the sandbox pauses, and writes since that
// snapshot are lost. On 2 Jan the mobiles gate log lost its two clean-run lines and the wake-runs log
// reverted to an older copy, and a fire log that loses rows does not say "I lost rows" - it reports a
// smaller number as if it were the whole. So the file that is evidence lives in data/wake-runs.jsonl on
// main, written here and committed with [skip ci]; a local copy is a cache, never the record.
//
// Usage:
//   node wake-log.mjs append --wake NAME --slot ISO --dispatch TEXT --result TEXT --token-file PATH [--source live]
//   node wake-log.mjs read [--token-file PATH] [--tail N]
//   node wake-log.mjs seed --file PATH --token-file PATH   (only when the repo file does not exist yet)
import fs from 'node:fs';

const REPO = process.env.WAKE_LOG_REPO || 'mahmoedrabso8-png/gold-site';
const PATH = process.env.WAKE_LOG_PATH || 'data/wake-runs.jsonl';
const API = 'https://api.github.com';
const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name, def = null) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] != null ? args[i + 1] : def;
};
const token = () => {
  const f = opt('token-file') || process.env.GITHUB_TOKEN_FILE;
  if (f) return fs.readFileSync(f, 'utf8').trim();
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  throw new Error('no token: pass --token-file or set GITHUB_TOKEN');
};
const headers = (tok) => ({ authorization: 'Bearer ' + tok, accept: 'application/vnd.github+json', 'user-agent': 'wake-log' });

async function readRemote(tok) {
  const res = await fetch(`${API}/repos/${REPO}/contents/${PATH}?ref=main&cb=${Date.now()}`, { headers: { ...headers(tok), accept: 'application/vnd.github.raw' } });
  if (res.status === 404) return { text: '', sha: null };
  if (!res.ok) throw new Error(`read ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  const meta = await fetch(`${API}/repos/${REPO}/contents/${PATH}?ref=main&cb=${Date.now()}`, { headers: headers(tok) });
  const sha = meta.ok ? (await meta.json()).sha : null;
  return { text, sha };
}

async function put(tok, text, sha, message) {
  const body = { message, content: Buffer.from(text, 'utf8').toString('base64'), branch: 'main' };
  if (sha) body.sha = sha;
  const res = await fetch(`${API}/repos/${REPO}/contents/${PATH}`, { method: 'PUT', headers: headers(tok), body: JSON.stringify(body) });
  const j = await res.json();
  if (!res.ok) throw new Error(`write ${res.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j.commit && j.commit.sha;
}

const line = (o) => JSON.stringify(o);

if (cmd === 'read') {
  const { text } = await readRemote(token());
  const lines = text.split('\n').filter(Boolean);
  const tail = Number(opt('tail', 0));
  const out = tail > 0 ? lines.slice(-tail) : lines;
  console.log(out.join('\n'));
} else if (cmd === 'append') {
  const entry = {
    at: new Date().toISOString(),
    wake: opt('wake'),
    slot: opt('slot'),
    dispatch: opt('dispatch'),
    result: opt('result'),
    source: opt('source', 'live'),
  };
  if (!entry.wake || !entry.slot) throw new Error('append needs --wake and --slot');
  const tok = token();
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { text, sha } = await readRemote(tok);
    const next = (text && !text.endsWith('\n') ? text + '\n' : text) + line(entry) + '\n';
    try {
      const shaNew = await put(tok, next, sha, 'chore: wake run log [skip ci]');
      console.log('appended ' + entry.wake + ' ' + entry.slot + ' -> ' + (shaNew || '').slice(0, 7));
      process.exit(0);
    } catch (e) {
      // A concurrent append moved the file: re-read and try again, three times at most.
      if (attempt === 3) throw e;
    }
  }
} else if (cmd === 'seed') {
  const f = opt('file');
  if (!f) throw new Error('seed needs --file');
  const tok = token();
  const { text, sha } = await readRemote(tok);
  if (text.trim()) throw new Error('refusing to seed: ' + PATH + ' already has content');
  const body = fs.readFileSync(f, 'utf8');
  const shaNew = await put(tok, body.endsWith('\n') ? body : body + '\n', sha, 'chore: wake run log, seeded from today [skip ci]');
  console.log('seeded ' + PATH + ' -> ' + (shaNew || '').slice(0, 7));
} else {
  console.error('usage: node wake-log.mjs append|read|seed ...');
  process.exit(2);
}
