// The Pyraminx library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { SP, SETS, YELLOW, picOf, algHtml, player, odds } from './pyra-data.js';
import { pyraPic } from './pyra3d.js';

export const P = {
  event: 'pyra', title: 'Pyraminx library', data: SP, sets: SETS, pic: picOf, angle: net => pyraPic(net, 84), algHtml, player, odds,
  views: [['flat', 'Unfolded'], ['3d', '3D']],
  place: { label: 'Yellow edge', any: 'Any yellow edge', options: YELLOW, of: c => c.yellow || '' },
  setupNote: 'Do this on a solved Pyraminx, yellow at the bottom and green in front, to get the case.', example: "Sledge, bar or R' L R", ownExample: "R U' R'",
  credit: 'Last three and last four edges: algs and names from <a href="https://speedcubedb.com/a/Pyraminx" target="_blank" rel="noopener">SpeedCubeDB</a>, and shortest ones from this app. The other sets come from this app. Every alg is checked on the simulator.',
  start: 'Start from a solved Pyraminx with yellow at the bottom and green in front.',
  task: c => ({ insert: 'Only one edge of the yellow layer is missing. Turn the puzzle until its place is in front, and put it in.', l3e: 'The yellow layer is done. One alg solves the rest.', l4e: 'One edge of the yellow layer is missing. Turn the puzzle until its place is in front. One alg solves the rest.',
    turn: 'The three edges at the top are done. Turn the lower corners right without breaking them.', base: 'Only the three edges at the bottom are left.' }[c.set]),
};
const lib = libraryOf(P);
export const { render: renderLibrary, open: openPyra, view } = lib;
Object.assign(P, { open: lib.open, view: lib.view });
