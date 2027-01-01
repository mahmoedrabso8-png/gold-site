// Reading the poster's state without being served a cached copy (Main, 1 Jan 2027).
//
// raw.githubusercontent.com is served through a CDN with a five-minute freshness window. The guard read
// data/telegram-price-state.json from that URL with no cache buster, so on three passes it reported a
// card as inside the grace when the card was already on the channel - it was reading a state file from
// minutes earlier. That is not a reporting nuisance: a guard reading stale state can dispatch a card
// that already exists, or fail to see a real hole. Either is worse than a late card.
//
// The fix is two things at once, because either alone is unreliable: a unique query value, which the CDN
// treats as a different object, and an explicit no-cache request, which asks any proxy in between to
// revalidate. The query value is what does the work; the headers are what stop a middlebox from
// deciding otherwise.
//
// Kept pure and separate so a test can drive it with a stub CDN and show the difference between a stale
// read and a fresh one without touching the network.
export const STATE_UA = 'instinct-guard/1.0 (+https://www.maelumatii.com)';

export function stateUrl(base, now = Date.now()) {
  const u = new URL(base);
  // Seconds are enough to be unique per pass and short enough to stay readable in a log.
  u.searchParams.set('t', String(Math.floor(now / 1000)));
  return u.toString();
}

export async function readStateJson(fetchImpl, base, now = Date.now()) {
  const url = stateUrl(base, now);
  const res = await fetchImpl(url, {
    cache: 'no-store',
    headers: { 'user-agent': STATE_UA, 'cache-control': 'no-cache', pragma: 'no-cache' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}
