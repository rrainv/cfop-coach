// The 2x2 library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { S2, SETS, setName, fullName, algHtml, picOf, player, odds } from './two-data.js';
import { twoCorner } from './two-pic.js';

const small = size => Math.round(size * .77);                             // a cube fills its picture more than a Pyraminx does
const shapes = () => [...new Map(S2.cases.filter(c => c.kind !== 'bars' && !c.like).map(c => [c.shape, c.set === 'ortega' ? c.name : c.group])).entries(), ['bars', 'Both layers']];
export const T = {
  event: 'two', title: '2x2 library', data: S2, sets: SETS, full: fullName, search: c => c.like ? c.name : `${setName(c.set)} ${c.name}`, pic: (c, size, view) => picOf(c, small(size), view), angle: (net, size) => twoCorner(net, small(size)), algHtml, player, odds,
  views: [['top', 'Top'], ['3d', '3D']], home: '3d',
  place: { label: 'Shape', any: 'All shapes', options: shapes, of: c => c.kind === 'bars' ? 'bars' : c.shape },
  look: c => c.kind === 'both' ? `What only this ${c.group} has` : '',
  sides: { title: 'The same case from the other sides', label: (x, i) => `From the ${['right', 'back', 'left'][i]}` },
  others: c => c.kind === 'both' ? `The other ${setName(c.set)} cases with this shape` : 'The other cases of this step',
  more: c => c.same_top && ['The same top with another bottom', c.same_top.map(i => S2.by[i])],
  setupNote: 'Do this on a solved cube, yellow on top, to get the case.', example: "Sune 3, EG-1 or R U R'", ownExample: "R U R' U R U2 R'",
  credit: 'Algs from <a href="https://speedcubedb.com/a/2x2" target="_blank" rel="noopener">SpeedCubeDB</a>, and shortest ones from this app. The LEG-1 and TCLL algs all come from the app\'s own search. Every alg is checked on the simulator.',
  start: 'Start from a solved cube with yellow on top and green in front.',
  task: c => c.kind === 'top' ? 'The white side is done, at the bottom. Now make the top yellow.' : c.kind === 'bars' ? 'Top and bottom are done. Finish both layers.' : `${setName(c.set)}. One alg solves the cube.`,
};
const lib = libraryOf(T);
export const { render: renderLibrary, open: openTwo, view } = lib;
Object.assign(T, { open: lib.open, view: lib.view });
