// Still pictures of a 2x2, from its six sides (see `net` in pipeline/two.py): from the corner, and from above.
const H = Math.hypot(16.5, 9.5);
const pt = (x, z, drop = 0) => `${(60 + (x - z) * 24.75).toFixed(1)},${(10 + (x + z) * 14.25 + drop * 1.5 * H).toFixed(1)}`;
const fill = (c, only) => only && c !== only ? 'var(--tile-off)' : `var(--c-${c})`;
const poly = (p, f) => `<polygon points="${p}" fill="${f}" stroke="var(--tile-stroke)" stroke-width="1.4" stroke-linejoin="round"/>`;

/** The top, front and right side. `only`: show this colour and grey out the rest. */
export function twoCorner(net, size = 92, only = '') {
  const out = [];
  for (let z = 0; z < 2; z++) for (let x = 0; x < 2; x++) out.push(poly(`${pt(x, z)} ${pt(x + 1, z)} ${pt(x + 1, z + 1)} ${pt(x, z + 1)}`, fill(net.U[z * 2 + x], only)));
  for (let r = 0; r < 2; r++) for (let x = 0; x < 2; x++) out.push(poly(`${pt(x, 2, r)} ${pt(x + 1, 2, r)} ${pt(x + 1, 2, r + 1)} ${pt(x, 2, r + 1)}`, fill(net.F[r * 2 + x], only)));
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) out.push(poly(`${pt(2, 1 - c, r)} ${pt(2, 2 - c, r)} ${pt(2, 2 - c, r + 1)} ${pt(2, 1 - c, r + 1)}`, fill(net.R[r * 2 + c], only)));
  return `<svg width="${size}" height="${Math.round(size * 1.16)}" viewBox="8 6 104 121" aria-hidden="true">${out.join('')}</svg>`;
}

/** From above, with the upper row of all four sides folded out. */
export function twoTop(net, size = 92, only = '') {
  const out = [], box = (x, y, w, h, c, r = 2.5) => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill(c, only)}" stroke="var(--tile-stroke)"/>`);
  for (let i = 0; i < 4; i++) box(12 + (i % 2) * 39, 12 + (i >> 1) * 39, 37, 37, net.U[i]);
  for (let i = 0; i < 2; i++) {
    const o = 13 + i * 39;
    box(o, 2, 35, 8, net.B[1 - i], 1.5); box(o, 90, 35, 8, net.F[i], 1.5); box(2, o, 8, 35, net.L[i], 1.5); box(90, o, 8, 35, net.R[1 - i], 1.5);
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${out.join('')}</svg>`;
}
