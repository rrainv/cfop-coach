// Where an F2L pair can be, as text: "UFR-F.UR-U" (see pipeline/f2l_finder.py). Turning the top, changing slot, colours.
export const PAIR = { FR: 'GO', FL: 'GR', BR: 'BO', BL: 'BR' };          // front or back colour first
const AROUND = { F: 'L', L: 'B', B: 'R', R: 'F' }, BACKWARDS = { F: 'R', R: 'B', B: 'L', L: 'F' };
const map = (text, faces) => [...text].map(f => faces[f] || f).join('');
const tidyPlace = p => [...p].sort((a, b) => 'UDFBRL'.indexOf(a) - 'UDFBRL'.indexOf(b)).join('');
const moved = (piece, faces) => { const [p, f] = piece.split('-'); return `${tidyPlace(map(p, faces))}-${map(f, faces)}`; };
const other = edge => { const [p, f] = edge.split('-'); return `${p}-${[...p].find(x => x !== f)}`; };
export const turnTop = key => key.split('.').map(p => p[0] === 'U' ? moved(p, AROUND) : p).join('.');
export function toSlot(key, from, to) {                 // the same case, met in another slot
  let [corner, edge] = key.split('.'), slot = from;
  while (slot !== to) { corner = moved(corner, BACKWARDS); edge = other(moved(edge, BACKWARDS)); slot = tidyPlace(map(slot, BACKWARDS)); }
  return `${corner}.${edge}`;
}
// ---- what a piece looks like where it is: side -> colour
export function stickers(kind, piece, slot) {
  const [p, f] = piece.split('-');
  if (kind === 'edge') return { [f]: PAIR[slot][0], [[...p].find(x => x !== f)]: PAIR[slot][1] };
  // the corner's colours keep their order around it: compare with how it sits when solved
  const ring = place => { const r = [place[0], place[1], place[2]], odd = 'D' === place[0], front = place[1] === 'F', right = place[2] === 'R'; return (odd !== (front === right)) ? r : [r[0], r[2], r[1]]; };
  const home = ring('D' + slot), colours = { D: 'W', [slot[0]]: PAIR[slot][0], [slot[1]]: PAIR[slot][1] }, here = ring(p), shift = here.indexOf(f);
  return Object.fromEntries(home.map((h, i) => [here[(shift + i) % 3], colours[h]]));
}

