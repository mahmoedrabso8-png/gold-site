// gold-build-dispatch — a Cloudflare Worker cron that dispatches the two gold build workflows.
//
// It holds no price logic and never talks to a price source. Its only job is to ask GitHub to run
// the existing workflows, so the page a reader gets is always a real build with its own build time.
//
// Guard rails, in this order, for each workflow:
//   1. skip when a run for that workflow is queued or in progress;
//   2. skip when the newest successful build is younger than MIN_AGE_MINUTES;
//   3. otherwise dispatch once.
// That caps it at one dispatch per workflow per five-minute window, the same ceiling the cron line
// implies, and means a slow build is never overlapped by a second one.
//
// Secrets: GITHUB_TOKEN (fine-grained PAT, Actions: Read and write on the one repository).
// Bind it with `wrangler secret put GITHUB_TOKEN`. Never put it in this file.

const OWNER = 'mahmoedrabso8-png';
const REPO = 'gold-site';
const WORKFLOWS = ['uaegold.yml', 'saudigold.yml'];
const REF = 'main';
const MIN_AGE_MINUTES = 4;

const API = `https://api.github.com/repos/${OWNER}/${REPO}`;

function gh(env, path, init = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'gold-build-dispatch',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.headers || {}),
    },
  });
}

async function decide(env, workflow) {
  const runsRes = await gh(env, `/actions/workflows/${workflow}/runs?per_page=5`);
  if (!runsRes.ok) return { action: 'error', detail: `runs http ${runsRes.status}` };
  const runs = (await runsRes.json()).workflow_runs || [];

  const busy = runs.find((r) => r.status === 'queued' || r.status === 'in_progress');
  if (busy) return { action: 'skip', detail: `run ${busy.id} is ${busy.status}` };

  const newest = runs.find((r) => r.conclusion === 'success');
  if (newest) {
    const ageMin = (Date.now() - Date.parse(newest.created_at)) / 60000;
    if (ageMin < MIN_AGE_MINUTES) {
      return { action: 'skip', detail: `newest success ${newest.id} is ${ageMin.toFixed(1)} min old` };
    }
  }
  return { action: 'dispatch' };
}

async function dispatch(env, workflow) {
  const res = await gh(env, `/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: REF }),
  });
  return { workflow, status: res.status };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const results = [];
        for (const workflow of WORKFLOWS) {
          try {
            const d = await decide(env, workflow);
            if (d.action === 'dispatch') {
              const out = await dispatch(env, workflow);
              results.push(`${workflow}: dispatched http ${out.status}`);
            } else {
              results.push(`${workflow}: ${d.action} (${d.detail || ''})`);
            }
          } catch (err) {
            results.push(`${workflow}: error ${err && err.message ? err.message : err}`);
          }
        }
        console.log(results.join(' | '));
      })()
    );
  },

  // No public route is bound, so this only answers if someone binds a hostname later.
  async fetch() {
    return new Response('gold-build-dispatch: cron only\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },
};
