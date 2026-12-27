// The price line. The build draws the last 30 days, and the browser redraws it for another range or karat.
// points: [[day, price], ...] oldest first. Days without a reading are gaps in time, not guessed values.
export function chartStats(points) {
  const v = points.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v);
  return { lo, hi, avg: v.reduce((a, b) => a + b, 0) / v.length, first: points[0], last: points[points.length - 1], loDay: points[v.indexOf(lo)][0], hiDay: points[v.indexOf(hi)][0] };
}

export function chartGeo(points, W, H) {
  const { lo, hi } = chartStats(points), t = d => Date.parse(d) / 864e5, t0 = t(points[0][0]), t1 = t(points[points.length - 1][0]);
  const pad = (hi - lo) * 0.12 || 1, top = 14, bot = 26;
  const x = d => 4 + (t(d) - t0) / (t1 - t0 || 1) * (W - 12), y = v => top + (hi + pad - v) / (hi - lo + 2 * pad) * (H - top - bot);
  return { x, y, xy: points.map(p => [x(p[0]), y(p[1])]) };
}

export function chartSvg(points, { W = 400, H = 220, label = '', day = d => d } = {}) {
  if (points.length < 2) return '';
  const { lo, hi } = chartStats(points), { x, y, xy } = chartGeo(points, W, H), n = v => v.toFixed(1);
  const line = xy.map((p, i) => (i ? 'L' : 'M') + n(p[0]) + ' ' + n(p[1])).join(''), last = xy[xy.length - 1];
  const grid = [hi, (hi + lo) / 2, lo].map(v => `<line x1="0" x2="${W}" y1="${n(y(v))}" y2="${n(y(v))}" class="c-grid"/><text x="2" y="${n(y(v) - 4)}" class="c-num">${v.toFixed(0)}</text>`).join('');
  const mid = points[Math.floor(points.length / 2)][0];
  const days = [[points[0][0], 'start'], [mid, 'middle'], [points[points.length - 1][0], 'end']].map(([d, a]) => `<text x="${a === 'start' ? 2 : a === 'end' ? W - 2 : n(x(d))}" y="${H - 6}" text-anchor="${a}" class="c-day">\u2068${day(d)}\u2069</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" direction="ltr" role="img" aria-label="${label}">${grid}<path d="${line}L${n(last[0])} ${H - 26}L${n(xy[0][0])} ${H - 26}Z" class="c-area"/><path d="${line}" class="c-line"/><circle cx="${n(last[0])}" cy="${n(last[1])}" r="4.5" class="c-dot"/><g class="c-cur" hidden><line y1="10" y2="${H - 26}"/><circle r="4.5"/></g>${days}</svg>`;
}
