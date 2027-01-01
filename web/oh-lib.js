// The one-handed library and what the practice pages need to know of it.
import { storyHtml } from './alg-story.js';
import { libraryOf } from './event-lib.js';
import { topFirst } from './reading.js';
import { OH, SETS, algHtml, handHtml, handNow, hasTwo, odds, picOf, player, reach, same, sideOf, tail } from './oh-data.js';

const REACH = () => [['two', `Has an alg with only ${sideOf()} and U`], ['one', 'Your alg: one more side at most'], ['more', 'Your alg: more sides'], ['same', 'My two-handed alg is listed'], ['new', 'My two-handed alg is not listed']];
const listed = c => OH.algs(c).some(a => same(c, a));
export const O = {
  event: 'oh', title: 'One-handed library', data: OH, sets: SETS, pic: picOf, algHtml, player, odds, extra: handHtml,
  views: [['3d', '3D'], ['flat', 'From above']],
  place: { label: 'Sides', any: 'Any sides', options: REACH, of: reach, fits: (c, v) => v === 'same' ? listed(c) : v === 'new' ? !listed(c) : v === 'two' ? hasTwo(c) : reach(c) === v },
  tag: (c, a) => same(c, a) ? 'your two-handed alg' : '',
  tail,
  handed: () => `:${handNow()}`,                                    // times of one hand say nothing about the other
  // the scramble of a pair ends with a turn of the top: one turn takes it back and brings what an alg of your own needs
  came: (c, got) => c.set === 'f2l' && got && 'first' in got ? `<p><b>${topFirst(got.first, OH.active(c).turn)}</b></p>` : '',
  algOf: (c, got) => algHtml(c.set === 'f2l' && got && 'first' in got ? { ...OH.active(c), turn: '' } : OH.active(c)),
  query: () => `&hand=${handNow()}`, body: () => ({ hand: handNow() }),
  setupNote: 'Do this on a solved cube, yellow on top and green in front, to get the case.', example: "Ja, Sune or R U R'",
  get ownExample() { return handNow() === 'left' ? "R U R' U R U2 R'" : "L' U' L U' L' U2 L"; },
  credit: 'Algs from <a href="https://speedcubedb.com/a/3x3" target="_blank" rel="noopener">SpeedCubeDB</a> and their mirror images, and some found by this app. Every one is checked on the simulator. The order is our own: sides that are easy to turn with this hand count less. The clues are those of the 3x3.',
  start: 'Start from a solved cube with yellow on top and green in front. Use both hands for the scramble.',
  does: (c, a) => storyHtml(c.set, `${c.setup} ${a.turn || ''}`, a.alg),
  task: c => ({ f2l: `One pair is missing. Put it in with your ${handNow()} hand.`, oll: `The first two layers are done. Make the top yellow with your ${handNow()} hand.`, pll: `Only the last step is left. Solve it with your ${handNow()} hand.` }[c.set]),
};
const lib = libraryOf(O);
export const { render: renderLibrary, open: openOh, view } = lib;
Object.assign(O, { open: lib.open, view: lib.view });
