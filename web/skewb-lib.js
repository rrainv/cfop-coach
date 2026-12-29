// The Skewb library and what the practice pages need to know of it.
import { libraryOf } from './event-lib.js';
import { SK, SETS, CORNERS, cornersOf, picOf, algHtml, player, odds } from './skewb-data.js';
import { skewbPic } from './skewb3d.js';

export const K = {
  event: 'skewb', title: 'Skewb library', data: SK, sets: SETS, pic: picOf, angle: net => skewbPic(net, 84), algHtml, player, odds,
  views: [['flat', 'From above'], ['3d', '3D']],
  place: { label: 'Corners', any: 'Any corners', options: CORNERS, of: cornersOf },
  setupNote: 'Do this on a solved Skewb, white on top and green in front, to get the case.', example: 'Swirl, U Perm or S z2 S', ownExample: "x' S z2 S",
  credit: 'Centres and all at once: algs and names from <a href="https://speedcubedb.com/a/Skewb" target="_blank" rel="noopener">SpeedCubeDB</a>, and shortest ones from this app. Every alg is checked on the simulator. S stands for L\' F L F\' and H for F L\' F\' L. Small letters turn the lower corners.',
  start: 'Start from a solved Skewb with white on top and green in front. The scramble uses the letters of the WCA.',
  task: c => ({ corners: 'The white layer is done. Hold it at the bottom and bring the other four corners right.', centres: 'All corners are right. Hold white at the bottom. One alg solves the centres.',
    all: 'The white layer is done. Hold it at the bottom. One alg solves the rest.',
    'twist-corners': 'The white layer is done but for its front right corner, which is twisted. Bring all eight corners right.',
    twist: 'The white layer is done but for its front right corner, which is twisted. One alg solves everything.' }[c.set]),
};
const lib = libraryOf(K);
export const { render: renderLibrary, open: openSkewb, view } = lib;
Object.assign(K, { open: lib.open, view: lib.view });
