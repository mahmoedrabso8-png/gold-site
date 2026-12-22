// /api/retail — DGJG suggested retail price, same-origin for the page.
// The price comes from the cache the pages share (edge-quotes.mjs), so a visit does not become a request to the
// source. When the source fails, the last good read is returned with its own time and stale: true.
import { shopRead } from '../../edge-quotes.mjs';
import { DGJG_SOURCE } from '../../retail-source.mjs';

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': 'public, max-age=60, s-maxage=240',
};

export async function onRequestGet() {
  try {
    return new Response(JSON.stringify({ ...await shopRead(), source: DGJG_SOURCE }), { headers: HEADERS });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'dgjg unavailable', detail: String((e && e.message) || e) }), {
      status: 502,
      headers: { ...HEADERS, 'cache-control': 'no-store' },
    });
  }
}
