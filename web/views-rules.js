// Seeing only a part of the last layer: which stickers each view shows, and which cases look the same there.
// No page code here: tests/test_views.py runs it. The stickers come from the case data, turned as flash-rules.js turns them.
import { ollFaces, pllFaces } from './flash-rules.js';

const SIDES = ['F', 'R', 'B', 'L'];
const pickOf = (faces, at) => Object.fromEntries(faces.map(f => [f, at]));
/** For each view the places it shows: faces as ollFaces and pllFaces give them. */
export const VIEWS = {
  two: { F: [0, 1, 2], R: [0, 1, 2] },
  top: { U: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
  corners: { U: [0, 2, 6, 8], ...pickOf(SIDES, [0, 2]) },
  edges: { U: [1, 3, 5, 7], ...pickOf(SIDES, [1]) },
};
/** The views a set can be asked in. From the top alone every PLL looks the same, so it is not offered there. */
export const viewsFor = set => set === 'oll' ? ['two', 'top', 'corners', 'edges'] : set === 'pll' ? ['corners', 'edges'] : ['corners', 'edges'];
export const NAMES = { two: 'Two sides, no top', top: 'Top only', corners: 'Corners only', edges: 'Edges only' };

export const facesOf = (set, data, pose) => set === 'oll' ? ollFaces(data.mask, pose.k) : pllFaces(data.view, data.bl, pose.k, pose.y);
/** What is in view, as one string. */
export const seen = (faces, view) => Object.entries(VIEWS[view]).map(([f, at]) => at.map(i => faces[f][i]).join('')).join('|');
/** Every way a case can lie: four turns of the top, and for PLL four ways to hold the cube. */
export const poses = set => [0, 1, 2, 3].flatMap(k => (set === 'oll' ? [0] : [0, 1, 2, 3]).map(y => ({ k, y })));

/** `items` = [{ key, set, data }]. `looks(key)` = everything a case can look like, `same(key, pose)` = the cases
 *  that can show exactly this picture, itself first. */
export function lookAlikes(items, view) {
  const by = new Map(), mine = {};
  const tag = (set, faces) => `${set}:${seen(faces, view)}`;
  for (const x of items) {
    mine[x.key] = new Set(poses(x.set).map(p => tag(x.set, facesOf(x.set, x.data, p))));
    for (const s of mine[x.key]) { if (!by.has(s)) by.set(s, []); by.get(s).push(x.key); }
  }
  const of = Object.fromEntries(items.map(x => [x.key, x]));
  return {
    looks: key => mine[key],
    same(key, pose) {
      const x = of[key], all = by.get(tag(x.set, facesOf(x.set, x.data, pose))) || [];
      return [key, ...all.filter(k => k !== key)];
    },
    /** The groups of cases that some angle cannot tell apart, each once. */
    groups() {
      const out = new Map();
      for (const list of by.values()) if (list.length > 1) out.set(list.join(' '), list);
      return [...out.values()].filter(l => ![...out.values()].some(o => o !== l && o.length > l.length && l.every(k => o.includes(k))));
    },
  };
}

// ---------- the picture ----------
const YELLOW = c => c === '1' ? 'var(--yellow)' : 'var(--tile-off)';
/** The last layer from above with its four sides folded out. A sticker that is not in view is only a dotted outline. */
export function netSvg(set, faces, view, size = 200) {
  const fill = set === 'oll' ? YELLOW : c => `var(--c-${c})`, at = VIEWS[view], cell = 24, gap = 2, pad = 14, side = 10, total = pad * 2 + cell * 3 + gap * 2;
  const rect = (f, i, x, y, w, h) => at[f]?.includes(i)
    ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill(faces[f][i])}" stroke="var(--tile-stroke)"/>`
    : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="none" stroke="var(--line)" stroke-dasharray="2 2"/>`;
  const step = i => pad + i * (cell + gap), far = pad + 3 * cell + 2 * gap + 2, els = [];
  for (let i = 0; i < 9; i++) els.push(rect('U', i, step(i % 3), step(Math.floor(i / 3)), cell, cell));
  for (let j = 0; j < 3; j++) {                       // each side is kept as you read it facing it, so the back and the right run backwards here
    const o = step(j) + 1;
    els.push(rect('F', j, o, far, cell - 2, side), rect('B', 2 - j, o, pad - side - 2, cell - 2, side),
      rect('L', j, pad - side - 2, o, side, cell - 2), rect('R', 2 - j, far, o, side, cell - 2));
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" role="img" aria-label="${NAMES[view]}">${els.join('')}</svg>`;
}
