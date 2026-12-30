// The first guide of each event beside the 3x3: its name, what it is about, words to search with, and the pages it belongs to.
// Small on purpose, because the lists need it when the app starts. The steps are in event-guide-text.js.
import { esc } from './html.js';
import { store } from './store.js';

export const EVENT_NAMES = {
  two: { name: 'Your first 2x2 solve', about: 'One mixed cube, solved on the screen in three steps. About four minutes.', words: '2x2 beginner pocket cube', tab: 'two', on: 'two' },
  pyra: { name: 'Your first Pyraminx solve', about: 'One mixed Pyraminx, solved on the screen in three steps. About five minutes.', words: 'pyraminx beginner pyramid', tab: 'pyra', on: 'pyra' },
  skewb: { name: 'Your first Skewb solve', about: 'One mixed Skewb. After the first layer it takes only four moves, again and again. About five minutes.', words: 'skewb beginner', tab: 'skewb', on: 'skewb' },
  sq: { name: 'First steps on the Square-1', about: 'How it turns, when it is stuck, and the way through a solve. About five minutes.', words: 'square-1 square one beginner', tab: 'sq', on: 'sq' },
  mega: { name: 'First steps on the Megaminx', about: 'Twelve sides, and nearly everything is as on a 3x3. About four minutes.', words: 'megaminx beginner star', tab: 'mega', on: 'mega' },
  fto: { name: 'First steps on the FTO', about: 'Eight triangles, and the two kinds of blocks a solve is made of. About four minutes.', words: 'fto octahedron beginner', tab: 'fto', on: 'fto' },
  big: { name: 'How a big cube is solved', about: 'Centres, edges, and then a 3x3. The same idea from the 4x4 up to the 7x7. About five minutes.', words: '4x4 5x5 6x6 7x7 big cube reduction beginner', tab: 'four', on: 'four five six seven' },
  oh: { name: 'First steps with one hand', about: 'Which hand, which sides, and what you may do. About three minutes.', words: 'one-handed oh beginner', tab: 'oh', on: 'oh' },
  bld: { name: 'The idea of blindfolded', about: 'How a cube is solved without looking: follow three pieces yourself. About four minutes.', words: 'blindfolded 3bld bld beginner memo tracing', tab: 'bld', on: 'bld' },
  bigbld: { name: 'What is new on big cubes', about: 'Blindfolded on the 4x4 and 5x5: the one new idea, tried out. About three minutes.', words: '4bld 5bld blindfolded big commutator centres', tab: 'fourbld', on: 'fourbld fivebld' },
  mbld: { name: 'The idea of multi-blind', about: 'More than one cube in your head: the order, and the points. About two minutes.', words: 'multi-blind mbld beginner', tab: 'mbld', on: 'mbld' },
  fmc: { name: 'The idea of fewest moves', about: 'Not fast but short: find the moves you can save. About three minutes.', words: 'fewest moves fmc beginner cancel', tab: 'fmc', on: 'fmc' },
};
/** The guide that belongs to a page. The big cubes share one, and so do the two big blindfolded events. */
export const guideFor = page => Object.keys(EVENT_NAMES).find(id => EVENT_NAMES[id].on.split(' ').includes(page));
/** Starts it. The guides are loaded only now. */
export const startEvent = async (id, page) => (await import('./event-guides.js')).startEventGuide(id, page);
/** The guide of an event, as the first row above its lessons. */
export function guideRow(page) {
  const id = guideFor(page), e = EVENT_NAMES[id], at = store.getItem(`guide:event-${id}`);
  return `<button class="lesson-row flesson" data-eventguide="${page}"><span class="n">A</span><span class="t"><b>${esc(e.name)}, with Atlas</b><span class="muted">${esc(e.about)}</span></span><span class="p muted">${at === 'done' ? 'Done' : at ? 'Go on' : ''}</span></button>`;
}
