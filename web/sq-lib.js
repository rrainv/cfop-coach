// The Square-1 library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { dressed, say } from './schemes.js';
import { SQ, SETS, picOf, algHtml, player, odds, slicesWord } from './sq-data.js';

const layers = () => [...new Set(SQ.cases.filter(c => !c.like).flatMap(c => [c.top, c.bottom]))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(x => [x, x]);
export const M = {
  event: 'sq', title: 'Square-1 library', data: SQ, sets: SETS, pic: picOf, algHtml, player, odds, count: slicesWord, find: 'Find a case',
  views: [['flat', 'Both layers'], ['3d', '3D']],
  place: { label: 'A layer of the case', any: 'Any layer', options: layers, of: () => '', fits: (c, v) => c.top === v || c.bottom === v },
  tag: (c, a) => a.flips ? 'turns the middle over' : '',
  setupNote: 'Do this on a solved Square-1, yellow on top and red in front, to get the case.', example: 'Star, Adj or 1,0 /', ownExample: '1,0 / -1,-1 / 0,1',
  look: () => 'What each layer looks like', others: c => c.set === 'cs' ? 'As many slices' : 'The others of this group',
  credit: 'This app counted the cases. The algs come from SpeedCubeDB and from its own search, and each one is checked on the simulator. The names of the shapes are the usual ones. You can add your own alg to any case.',
  start: 'Start from a solved Square-1 with yellow on top and red in front, the narrow part of the middle on the left in front.',
  task: c => say('sq', { cs: 'Make both layers square. Colours do not matter yet.', co: 'Bring the yellow corners to the top and the white ones to the bottom.', eo: 'The corners are done. Bring the yellow edges to the top and the white ones to the bottom.',
    cp: 'Each layer has its colour. Bring the corners to their places.', ep: 'Only edges are left. Bring them home.', par: 'Only edges are left, and it is parity. Bring them home.',
    ori: 'Bring the yellow corners and edges to the top and the white ones to the bottom.', layer: 'One layer is solved. Bring the pieces of the other one home.' }[c.set]),
};
dressed('sq', M, ['setupNote', 'start']);
const lib = libraryOf(M);
export const { render: renderLibrary, open: openSq, view } = lib;
Object.assign(M, { open: lib.open, view: lib.view });
