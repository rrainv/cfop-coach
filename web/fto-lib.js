// The FTO library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { FT, SETS, picOf, algHtml, player, odds } from './fto-data.js';

const FACES = [['ruf', 'Has an alg with only R, U and F'], ['front', 'Has an alg with only R, L, U and F']];
const only = (c, letters) => FT.algs(c).some(a => a.alg.split(' ').every(m => letters.includes(m.replace(/'/g, ''))));
export const M = {
  event: 'fto', title: 'FTO library', data: FT, sets: SETS, pic: picOf, algHtml, player, odds,
  views: [['net', 'Unfolded'], ['3d', '3D'], ['flat', 'Top']],
  place: { label: 'Faces', any: 'Any faces', options: FACES, of: () => '', fits: (c, v) => only(c, v === 'ruf' ? ['R', 'U', 'F'] : ['R', 'L', 'U', 'F']) },
  setupNote: 'Do this on a solved FTO, white on top and green below it, to get the case.', example: "Triples 1 or R U R'", ownExample: "R L R' L'",
  credit: "The method is Bencisco, by Ben Streeter. The sets of cases are this app's own, counted on its simulator. The algs come from its own search, and each one is checked on the simulator. You can add your own to any case.",
  start: 'Start from a solved FTO, a corner towards you, white on top and green below it.',
  task: c => ({ insert: 'Put the last bottom triple into the slot, the bottom corner on the right. The rest below the top has to stay.',
    join: 'Join the last triangle to its corner and put the triple into the slot.', centre3: 'Finish the white and green centres. The top and the whole last bottom triple, the corner with both its triangles, may be mixed.',
    triple: 'The top triples are formed. Bring them home.', tri3: 'Three top triangles are wrong. Bring them home.', tri: 'The corners are solved. Bring the top triangles home.', whole: 'Neither the top corners nor their triangles are home. One alg brings all of them home.' }[c.set]),
};
const lib = libraryOf(M);
export const { render: renderLibrary, open: openFto, view } = lib;
Object.assign(M, { open: lib.open, view: lib.view });
