// The gold bar drawn beside a one-dirham coin. Its size comes from the weight: volume = grams / density of the karat,
// in the proportions of a 10 g bar. Used by the build and the browser.
const PIECE_DENSITY = { 24: 19.32, 22: 17.8, 21: 17.0, 18: 15.5, 14: 13.2 };
const PIECE_TONE = {
  24: ['#ffe59a', '#f0bd45', '#a9700f', '#7f500a'],
  22: ['#fbdc8b', '#e6b03b', '#9c650f', '#74470a'],
  21: ['#f6d382', '#dda637', '#935d10', '#6c410b'],
  18: ['#f3d59b', '#d3a551', '#8b5f22', '#664416'],
  14: ['#f0d8ac', '#cda766', '#85622f', '#62471f']
};
const PIECE_FINE = { 24: '999.9', 22: '916', 21: '875', 18: '750', 14: '585' };

// Length, width and thickness in millimetres.
export function pieceSize(g, k) {
  const v = g / PIECE_DENSITY[k] * 1000, s = Math.cbrt(v / 517.6);
  return [25.4 * s, 14.6 * s, 1.395 * s];
}

export function pieceSvg(g, k, label) {
  const [L, D, H] = pieceSize(g, k), W = 360, HH = 122, sk = 0.42, fl = 0.5;
  const wide = L + D * sk + 7 + 24, px = Math.min((W - 28) / wide, (HH - 30) / Math.max(D * fl + H, 13.7), 6.6);
  const ox = (W - wide * px) / 2, oy = HH - 18;
  const at = (x, d, z) => [ox + (x + d * sk) * px, oy - (d * fl + z) * px].map(n => n.toFixed(1)).join(',');
  const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(p => at(...p)).join(' ')}" fill="${fill}"${extra}/>`;
  const c = PIECE_TONE[k], id = 'pg' + k, m = 0.07;
  const cx = ox + (L + D * sk + 7 + 12) * px, cy = oy - 6 * px, r = 12 * px;
  const cr = n => (r * n).toFixed(1), txt = `matrix(${px.toFixed(3)} 0 ${(-sk * px).toFixed(3)} ${(fl * px).toFixed(3)} ${(ox + D * sk * px).toFixed(1)} ${(oy - (D * fl + H) * px).toFixed(1)})`;
  const weight = g >= 1000 ? (g / 1000) + ' kg' : (Math.round(g * 100) / 100) + ' g';
  return `<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="${label}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2=".55"><stop offset="0" stop-color="${c[1]}"/><stop offset=".42" stop-color="${c[0]}"/><stop offset=".62" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient><linearGradient id="pc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f1ee"/><stop offset="1" stop-color="#a59c98"/></linearGradient></defs>
<polygon points="${[[-1, -1.6, 0], [L - 1, -1.6, 0], [L, D - 1.6, 0], [0, D - 1.6, 0]].map(p => at(...p)).join(' ')}" fill="#1c030e" opacity=".55"/>
${poly([[0, 0, 0], [L, 0, 0], [L, 0, H], [0, 0, H]], c[2])}${poly([[L, 0, 0], [L, D, 0], [L, D, H], [L, 0, H]], c[3])}${poly([[0, 0, H], [L, 0, H], [L, D, H], [0, D, H]], `url(#${id})`)}
${poly([[L * m, D * m * 1.7, H], [L * (1 - m), D * m * 1.7, H], [L * (1 - m), D * (1 - m * 1.7), H], [L * m, D * (1 - m * 1.7), H]], 'none', ` stroke="${c[2]}" stroke-opacity=".55" stroke-width=".9"`)}
<g transform="${txt}" fill="${c[3]}" text-anchor="middle" direction="ltr" font-family="Saira Num,Readex Pro,sans-serif" font-weight="600"><text x="${(L / 2).toFixed(2)}" y="${(D * 0.52).toFixed(2)}" font-size="${(D * 0.36).toFixed(2)}">${weight}</text><text x="${(L / 2).toFixed(2)}" y="${(D * 0.78).toFixed(2)}" font-size="${(D * 0.2).toFixed(2)}">${PIECE_FINE[k]}</text></g>
<ellipse cx="${(cx - px).toFixed(1)}" cy="${(cy + 2.2 * px).toFixed(1)}" rx="${cr(1)}" ry="${cr(0.5)}" fill="#1c030e" opacity=".55"/><ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${cr(1)}" ry="${cr(0.5)}" fill="#7d7572"/><ellipse cx="${cx.toFixed(1)}" cy="${(cy - 1.7 * px).toFixed(1)}" rx="${cr(1)}" ry="${cr(0.5)}" fill="url(#pc)"/><ellipse cx="${cx.toFixed(1)}" cy="${(cy - 1.7 * px).toFixed(1)}" rx="${cr(0.84)}" ry="${cr(0.42)}" fill="none" stroke="#8d8481" stroke-width=".8"/>
<text transform="translate(${cx.toFixed(1)} ${(cy - 0.7 * px).toFixed(1)}) scale(1 .5)" text-anchor="middle" fill="#5d5552" font-size="${(5.2 * px).toFixed(1)}" font-weight="600">درهم</text></svg>`;
}
