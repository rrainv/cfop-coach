// The colours of your own Pyraminx: what to hold where, for event-net.js.
import { mountNet } from './event-net.js';
import { pyraNet, sideView } from './pyra3d.js';

const DOWN = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const NET = { event: 'pyra', colours: { G: 'Green', R: 'Red', B: 'Blue', Y: 'Yellow' }, each: 9, keys: 'G, R, B and Y', net: pyraNet, side: sideView, all: 'All four sides, folded out from the front', start: 'Hold your Pyraminx with one side flat at the bottom.',
  sides: [['F', 'front', 'Look straight at the side that faces you.', DOWN], ['L', 'left', 'Turn the puzzle a little until the left side faces you. The top corner stays up.', DOWN], ['R', 'right', 'Turn it until the right side faces you. The top corner stays up.', DOWN],
    ['D', 'bottom', 'With the front facing you, tip the top away from you until you see the bottom. The edge that was in front is now up.', [...DOWN].reverse()]] };
export const mountPyraNet = (el, done) => mountNet(el, NET, done);
