// The Pyraminx library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { ONE_EDGE, SP, SETS, YELLOW, picOf, algHtml, player, odds, sideOf, cameAs } from './pyra-data.js';
import { pyraPic } from './pyra3d.js';

/** What the words of a clue mean: [the word, for which sets (or all), the meaning]. Shown only where the word is used. */
const LAST = ['l3e', 'l4e', ...ONE_EDGE], TERMS = [
  [/a bar(?! pointing)/, LAST, 'A bar is an edge with the same colour as the top corner beside it.'],
  [/bar pointing down/, LAST, 'A bar points down when the bottom edge has the colour of the top corner above it.'],
  [/full row/, LAST, 'In a full row both edges beside the top corner have its colour.'],
  [/block/, LAST, 'A block is an edge that matches the top corner on both sides.'],
  [/(front's|side's|third) colour/, LAST, 'The colours are those of the top corner: what it shows in front, on the right, and the third one.'],
  [/fits?\b/, ['turn'], 'A corner fits when it has the colours of the top above it.'],
  [/third colour/, ['turn'], 'The third colour is the one left over beside yellow, the front and the right side.'],
  [/fits\b/, ['base'], 'An edge fits when it has the colour of its side.'],
  [/(front's|side's|third) colour/, ['base'], 'The colours are those of the sides: the front, the right side, and the third one.']];

export const P = {
  event: 'pyra', title: 'Pyraminx library', data: SP, sets: SETS, pic: picOf, angle: net => pyraPic(net, 84), algHtml, player, odds,
  views: [['flat', 'Unfolded'], ['3d', '3D']],
  place: { label: 'Yellow edge', any: 'Any yellow edge', options: YELLOW, of: c => ONE_EDGE.includes(c.set) ? '' : c.yellow || '' },
  terms: TERMS, sides: { title: 'The same case with the top turned', label: sideOf },
  came: (c, r) => cameAs(c, r?.angle),
  setupNote: 'Do this on a solved Pyraminx, yellow at the bottom and green in front, to get the case.', example: "Sledge, bar or R' L R", ownExample: "R U' R'",
  credit: 'Last three and last four edges: algs and names from <a href="https://speedcubedb.com/a/Pyraminx" target="_blank" rel="noopener">SpeedCubeDB</a>, and shortest ones from this app. The other sets come from this app. Every alg is checked on the simulator.',
  start: 'Start from a solved Pyraminx with yellow at the bottom and green in front.',
  task: c => ({ insert: 'Only one edge of the yellow layer is missing. Turn the puzzle until its place is in front, and put it in.', l3e: 'The yellow layer is done. One alg solves the rest.', l4e: 'One edge of the yellow layer is missing. Turn the puzzle until its place is in front. One alg solves the rest.',
    turn: 'The three edges at the top are done. Turn the lower corners right without breaking them.', base: 'Only the three edges at the bottom are left.',
    flip: 'The left bottom edge is done, the right one is flipped in its place and the front one is still wrong. One alg solves the rest.',
    vleft: 'The right bottom edge is done, the left one is flipped in its place and the front one is still wrong. One alg solves the rest.',
    vfront: 'The left bottom edge is done. The edge that belongs on the right sits in front. One alg solves the rest.',
    vright: 'The left bottom edge is done. The edge that belongs in front sits on the right. One alg solves the rest.',
    vtop: 'The left bottom edge is done. The two other bottom edges are at the top. One alg solves the rest.' }[c.set]),
};
const lib = libraryOf(P);
export const { render: renderLibrary, open: openPyra, view } = lib;
Object.assign(P, { open: lib.open, view: lib.view });
