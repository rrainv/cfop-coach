// The Megaminx library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { dressed, say } from './schemes.js';
import { esc } from './html.js';
import { MG, holdWords, SETS, picOf, algHtml, player, odds } from './mega-data.js';

const SIDES = [['ru', 'Has an alg with only R and U'], ['ruf', 'Has an alg with R, U and F']];
const only = (c, letters) => MG.algs(c).some(a => a.alg.split(' ').every(m => letters.includes(m.replace(/[2']/g, ''))));
export const M = {
  event: 'mega', title: 'Megaminx library', data: MG, sets: SETS, pic: picOf, algHtml, player, odds,
  came: (c, r) => r?.front ? `<p><b>On this scramble</b></p><p>${esc(holdWords(r.front, r.front))}</p>` : '',
  views: [['flat', 'From above'], ['3d', '3D']],
  place: { label: 'Sides', any: 'Any sides', options: SIDES, of: () => '', fits: (c, v) => only(c, v === 'ru' ? ['R', 'U'] : ['R', 'U', 'F']) },
  setupNote: 'Do this on a solved Megaminx, grey on top and light green in front, to get the case.', example: "Pair 1, Corners 5 or R U R'", ownExample: "R U2 R'",
  credit: 'This app counted the cases. The algs come from SpeedCubeDB and from its own search, and each one is checked on the simulator. They are sorted by how easy their sides are to turn, which is our own judgement. You can add your own to any case.',
  start: 'Start from a solved Megaminx with grey on top and light green in front.',
  task: c => say('mega', { pair: 'One pair is missing below the front and the right side. Put it in.', eo: 'Turn all five edges grey side up.', keep: 'Put the pair in below the front and the right side so that all five edges of the top end grey side up.', co: 'The edges are grey on top. Turn the corners grey side up as well.',
    ep: 'The top is grey. Bring the edges to their sides. The corners may move.', cp: 'Only the corners are left. Bring them home.', top: 'Edges and corners of the top are wrong. Turn all of them grey side up with one alg.', last: 'The top is grey. Bring the edges and the corners home with one alg.' }[c.set]),
};
dressed('mega', M, ['setupNote', 'start']);
const lib = libraryOf(M);
export const { render: renderLibrary, open: openMega, view } = lib;
Object.assign(M, { open: lib.open, view: lib.view });
