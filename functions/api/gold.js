// /api/gold — سعر XAU/USD لجلب الصفحة نفسه (same-origin، بدون CORS)
// Swissquote هو المصدر الأساسي، وgold-api.com احتياطي. القراءة مشتركة لمدة دقيقة بين الزوار (edge-quotes.mjs).
// الرد: {price, updatedAt, source, fetchedAt} أو 502 مع سبب الفشل.
import { goldQuote } from '../../edge-quotes.mjs';

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': 'no-store, max-age=0',
};

export async function onRequestGet(context) {
  try {
    return new Response(JSON.stringify({ ...(await goldQuote(context)), fetchedAt: new Date().toISOString() }), { headers: HEADERS });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'gold price unavailable', detail: String((e && e.message) || e) }), { status: 502, headers: HEADERS });
  }
}
