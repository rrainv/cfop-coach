// The pieces and blocks of the FTO as pages need them. Nothing here touches the page, so tests/test_fto_lessons.py can run it.
// The blocks are those of pipeline/fto_tasks.py, and the test holds the two against each other.
import { SIDES, solved, turn } from './fto3d.js';

// stickers that always move together are on one piece
const still = Array.from({ length: 72 }, (_, i) => i);
const movedBy = SIDES.map(f => turn(still, f).map((from, i) => from !== i));
const byMoves = {};
still.forEach(i => { (byMoves[movedBy.map(m => +m[i]).join('')] ||= []).push(i); });
/** Every piece as the numbers of its stickers: 6 corners, 12 edges and 24 triangles. */
export const PIECES = Object.values(byMoves);

const HOME = solved();
const coloursOf = piece => piece.map(i => HOME[i]).sort().join(' ');
const faceList = text => text.split(' ').sort().join(' ');
export const CORNERS = { t1: 'F L D BL', t2: 'B BR BL D', t3: 'F R D BR', u1: 'U R B BR', u2: 'U F R L', u3: 'U L B BL' };
// the nine stickers of a face in the order of fto3d.js: three corners, three edges, three triangles, and triangle 6, 7, 8 sits next to corner 0, 1, 2
const beside = (i, corner) => i % 9 > 5 && corner.includes(i - 6);
const cornerPiece = faces => PIECES.find(p => p.length === 4 && coloursOf(p) === faceList(faces));

const centre = f => PIECES.flatMap(p => p.length === 2 && p.some(i => HOME[i] === f) || p.length === 1 && HOME[p[0]] === f ? p : []);
const triple = faces => {
  const corner = cornerPiece(faces);
  return [...corner, ...PIECES.flatMap(p => p.length === 1 && 'R L B D'.split(' ').includes(HOME[p[0]]) && beside(p[0], corner) ? p : [])];
};
export const BLOCKS = { cU: centre('U'), cF: centre('F'), cBR: centre('BR'), cBL: centre('BL'), ...Object.fromEntries(Object.entries(CORNERS).map(([k, v]) => [k, triple(v)])) };
BLOCKS.half = PIECES.flatMap(p => p.length === 2 && coloursOf(p) === 'BL D' || p.length === 1 && HOME[p[0]] === 'BL' && (beside(p[0], cornerPiece(CORNERS.t1)) || beside(p[0], cornerPiece(CORNERS.t2))) ? p : []);

/** What a block is made of, by colour: two-colour and four-colour pieces by their colours, triangles by their colour. */
const signs = names => new Set(names.flatMap(n => PIECES.filter(p => BLOCKS[n].includes(p[0])).map(coloursOf)));
/** Blanks every piece that is not of these blocks. Triangles of one colour are all alike, so all of them stay. */
export const only = names => {
  if (!names) return s => s;
  const keep = signs(names);
  return state => {
    const out = state.map(() => 'X');
    for (const p of PIECES) if (keep.has(p.map(i => state[i]).sort().join(' '))) for (const i of p) out[i] = state[i];
    return out;
  };
};

// ---------- the case finder ----------
const TOP = ['u1', 'u2', 'u3'];
/** The stickers of the three top corners. */
export const TOP_CORNERS = TOP.flatMap(k => cornerPiece(CORNERS[k]));
/** The six triangles of R, L and B that a turn of U moves. */
export const TOP_TRIANGLES = TOP.flatMap(k => BLOCKS[k].filter(i => !TOP_CORNERS.includes(i)));
