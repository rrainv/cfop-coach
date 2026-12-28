// The colours of your own Skewb: what to hold where, for event-net.js.
import { mountNet } from './event-net.js';
import { skewbNet, sideView } from './skewb3d.js';

const FIVE = [0, 1, 2, 3, 4], round = 'Turn the whole puzzle to the side until the ';
const NET = { event: 'skewb', colours: { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' }, each: 5, keys: 'W, Y, G, B, R and O', net: skewbNet, side: sideView, all: 'All six sides, folded out around the front', start: 'Hold your Skewb with any side on top and any side in front.',
  sides: [['U', 'top', 'Look straight down on it. The front stays towards you.', FIVE], ['F', 'front', 'Look straight at the side that faces you.', FIVE], ['R', 'right', `${round}right side faces you. The top stays up.`, FIVE],
    ['B', 'back', `${round}back faces you. The top stays up.`, FIVE], ['L', 'left', `${round}left side faces you. The top stays up.`, FIVE],
    ['D', 'bottom', 'With the front facing you, tip the top away from you until you see the bottom. The edge that was in front is now up.', FIVE]] };
export const mountSkewbNet = (el, done) => mountNet(el, NET, done);
