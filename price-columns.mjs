// Two-column price tables, shared by the Japanese and Korean pages.
//
// Both pages need a price per karat split into two figures the metal value alone does not give:
// Japan shows the price with and without 10 % consumption tax, Korea shows the shop's buying and
// selling prices. The table markup and the tax column live here so the two pages cannot drift apart.
//
// The tax column goes through ctx.P(..., {pct}) so the browser keeps it live: app.js multiplies the
// spot-derived gram value by (1 + pct/100) on every refresh, exactly like it re-derives the base column.

export function priceTable({ headers, rows }) {
  return `<div class="table-wrap"><table class="data-table">
<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
<tbody>
${rows.map(([label, cells]) => `<tr><td>${label}</td>${cells.map(c => `<td class="n">${c}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></div>`;
}

// A row of two figures: the metal value, then the metal value with `pct` added.
export function withTax(P, k, { cur, loc, pct, d }) {
  return [P(k, 1, { cur, loc, d }), P(k, 1, { cur, loc, d, pct })];
}
