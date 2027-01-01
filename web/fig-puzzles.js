// The other puzzles for the small pictures of lesson-figs.js. A figure with `z` is drawn by one of these, and the code of a puzzle
// is fetched when its first picture is drawn. What is in colour (`p`, joined by +):
//   all                 everything
//   at:UFR              the piece that is at this place now, named by the sides it touches (Megaminx with dots: at:U.F.R)
//   of:UFR              the piece that belongs at this place, wherever it is now
//   col:W               stickers of this colour (the letter the puzzle uses for it)
//   side:F              everything on this side now
//   k1, k2, k3, k4      pieces with so many stickers: centres, edges, corners
//   nth:U33             4x4 and up: the piece with this sticker, its row and column on the side counted from 1
//   lay:R2, lay:2R      4x4 and up: the two outer layers of a side, or only the second one
//   set:name            what the lessons of the event paint for this step (4x4 and up: centres, edges, yellow, white; Square-1: cs, co ...)
// `cam: [yaw, tilt]` looks from another side.
const sorted = x => [...x].sort().join('.');
/** A puzzle as a list of stickers { id: piece, place: sides it touches, side, c }, and the way back. */
const nets = (m, PIECES) => {
  const at = m.SIDES.flatMap(f => PIECES[f].map((p, i) => ({ f, i, side: f, id: [...p].sort().join(), place: sorted(p) })));
  return { list: s => at.map(x => ({ ...x, c: s[x.f][x.i] })), back: (s, keep) => { let n = 0; return Object.fromEntries(m.SIDES.map(f => [f, [...s[f]].map(c => keep[n++] ? c : 'X').join('')])); } };
};
const flat = at => ({ list: s => at.map((x, i) => ({ ...x, c: s[i] })), back: (s, keep) => typeof s === 'string' ? [...s].map((c, i) => keep[i] ? c : 'X').join('') : s.map((c, i) => keep[i] ? c : 'X') });
/** Stickers at the same point belong to one piece. */
const byPoint = rows => { const by = {}; rows.forEach(([p, f]) => (by[p] ||= []).push(f)); return flat(rows.map(([p, f]) => ({ id: p, side: f, place: sorted(by[p]) }))); };
const cube = n => async () => { const m = await import('./big3d.js'); const all = m.places(n), ids = all.map(([p]) => p.join()), sign = { U: [1, 1], D: [1, -1], R: [0, 1], L: [0, -1], F: [2, 1], B: [2, -1] };
  const nth = w => ids[m.SIDES.indexOf(w[0]) * n * n + (w[1] - 1) * n + +w[2] - 1], deep = (id, side) => (n - 1 - sign[side][1] * id.split(',')[sign[side][0]]) / 2;
  const lay = (w, id) => /^\d/.test(w) ? deep(id, w[1]) === w[0] - 1 : deep(id, w[0]) < +(w[1] || 1);
  return { P: m.puzzle(n), sets: m.PAINT, nth, lay, ...byPoint(m.places(n).map(([p], i) => [p.join(), m.SIDES[Math.floor(i / (n * n))]])) }; };
const LOAD = {
  two: async () => { const { CUBE } = await import('./cube3d.js'), P = { ...CUBE, start: () => CUBE.start(true) }, side = { '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B', '1,0,0': 'R', '-1,0,0': 'L' }, rows = P.start().map(([p, n]) => [String(p), String(n)]);
    const touch = p => p.split(',').map((x, i) => 'RUF LDB'[+x > 0 ? i : 4 + i]), tag = ([p, n]) => ({ id: String(p), side: side[n], place: sorted(touch(String(p))) });
    return { P, size: rows.length, list: s => s.map(x => ({ ...tag(x), c: x[2] })), back: (s, keep) => s.map((x, i) => keep[i] ? x : [x[0], x[1], 'X']) }; },
  four: cube(4), five: cube(5), six: cube(6), seven: cube(7),
  pyra: async () => { const m = await import('./pyra3d.js'); return { P: m.PUZZLE, ...nets(m, m.PIECES) }; },
  skewb: async () => { const m = await import('./skewb3d.js'); return { P: m.PUZZLE, ...nets(m, m.PIECES) }; },
  mega: async () => { const m = await import('./mega3d.js'); return { P: m.PUZZLE, ...flat(m.SIDES.flatMap(f => m.PIECES[f].map(p => ({ id: sorted(p), side: f, place: sorted(p) })))) }; },
  fto: async () => { const m = await import('./fto3d.js'); return { P: m.PUZZLE, ...flat(m.STICKERS) }; },
  sq: async () => { const m = await import('./sq3d.js'), d = await import('./sq-data.js'); return { P: m.PUZZLE, whole: (s, p) => m.painted(s, d.paint(p.replace('set:', ''))) }; },
};
const ready = {};
export const puzzleOf = z => ready[z] ||= LOAD[z]();
export const PUZZLE_NAMES = Object.keys(LOAD);

/** The state a figure shows, with everything else grey, and how many stickers have a colour. */
export async function figState(f) {
  const Z = await puzzleOf(f.z), { P } = Z, s = P.apply(P.start(), f.s || ''), words = f.p || 'all';
  if (words === 'all') return { P, s: Z.whole ? Z.whole(s, 'all') : s, seen: 99 };
  if (Z.whole) return { P, s: Z.whole(s, words), seen: 99 };
  const list = Z.list(s), home = Z.list(P.start()), mates = {}, was = {};
  list.forEach(x => (mates[x.id] ||= []).push(x.c)); home.forEach(x => (was[x.place] ||= {})[x.id] = [...(was[x.place][x.id] || []), x.c]);
  const keep = list.map(() => false);
  for (const word of words.split('+')) {
    const [kind, what = ''] = word.split(':'), key = sorted(what.includes('.') ? what.split('.') : f.z === 'mega' && what.length < 4 && home.some(x => x.place === what) ? [what] : what);
    const painted = kind === 'set' ? Z.list(Z.sets[what](s)) : null, own = kind === 'of' ? Object.values(was[key] || {}).map(sorted) : [];
    list.forEach((x, i) => { if (kind === 'at' ? x.place === key : kind === 'of' ? own.includes(sorted(mates[x.id])) : kind === 'col' ? x.c === what : kind === 'side' ? x.side === what : kind === 'nth' ? x.id === Z.nth(what) : kind === 'lay' ? Z.lay(what, x.id) : kind[0] === 'k' ? mates[x.id].length === +kind[1] : painted && painted[i].c !== 'X') keep[i] = true; });
  }
  return { P, s: Z.back(s, keep), seen: keep.filter(Boolean).length };
}
export async function drawPuzzle(el, f) {
  const { P, s } = await figState(f); if (!el.isConnected) return;
  P.draw(el, s, f.cam ? { yaw: f.cam[0], tilt: f.cam[1], two: f.z === 'two' } : { ...P.cam, two: f.z === 'two' }, null);
}
