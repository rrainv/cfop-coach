// Lessons, "Guides with Atlas": every guide in one list, with a mark on those you have finished.
import { $, cancelTimers, esc, head } from './core.js';
import { switchTab } from './app.js';
import { leftAt } from './atlas-guide.js';
import { startFirstCase } from './first-case.js';
import { startFirstSolve } from './first-solve.js';
import { startReadPicture } from './read-picture.js';
import { startLearnAlg } from './learn-alg.js';
import { startFirstPair } from './first-pair.js';
import { startPlanCross } from './plan-cross.js';
import { startReadPll } from './read-pll.js';
import { startReadOll } from './read-oll.js';
import { startReadPyra } from './read-pyra.js';
import { startReadTwo } from './read-two.js';
import { startReadSkewb } from './read-skewb.js';
import { startReadMega } from './read-mega.js';
import { startReadFto } from './read-fto.js';
import { EVENT_NAMES, startEvent } from './event-names.js';
import { PAGE_GROUPS, PAGE_GUIDES, seenGuide, startPageGuide } from './page-guides.js';

const row = (id, name, about, state) => `<button class="lesson-row plain bare" data-gid="${id}"><span class="t"><b>${esc(name)}</b><span class="muted">${esc(about)}</span></span><span class="p muted">${state}</span></button>`;
/** The guides that teach: id, name, about, how it starts, and other words people search with. */
export const LEARNING = [
  ['first-solve', 'Your first solve', 'One mixed cube from the first piece to the last, turned by you on the screen. About ten minutes.', startFirstSolve, 'beginner solve cube how to layer by layer'],
  ['first-case', 'Your first case', 'One alg, step by step, on your own cube or on the screen. About five minutes.', startFirstCase, 'beginner learn alg'],
  ['read-picture', 'Reading a picture', 'What the flat pictures of the cases show. About three minutes.', startReadPicture, 'diagram case bars top'],
  ['first-pair', 'Your first pair', 'A corner and an edge go in together, from every way they can lie. About eight minutes.', startFirstPair, 'f2l pairs slot insert corner edge intuitive'],
  ['plan-cross', 'Planning a cross', 'One cross thought through before the first turn. About five minutes.', startPlanCross, 'inspection plan cross order offset'],
  ['read-oll', 'Which OLL is it?', 'The edges, the shape, the front: three looks instead of 57 pictures. About six minutes.', startReadOll, 'recognition recognise oll dot line cross shape yellow'],
  ['read-pll', 'Which PLL is it?', 'Three shapes on two sides tell the cases apart. About six minutes.', startReadPll, 'recognition recognise pll headlights bar block last step'],
  ['learn-alg', 'How to learn an alg', 'In groups, then covered, then again later. About five minutes.', startLearnAlg, 'memorise remember by heart algorithm'],
];
/** What follows the first guide of an event. */
const MORE = { two: [['read-two', 'Which 2x2 case is it?', 'The seven tops of Ortega, then the bars from two sides. About six minutes.', o => startReadTwo(o), 'recognition recognise ortega pbl oll bars top sune pi']],
  mega: [['read-mega', 'Which Megaminx case is it?', 'Edges up and corners up: how many, and which way they look. About six minutes.', o => startReadMega(o), 'recognition recognise last layer corners edges twisted flipped eo co']],
  fto: [['read-fto', 'Which FTO case is it?', 'The last top in two looks: the corners, then the triangles. About six minutes.', o => startReadFto(o), 'recognition recognise last layer top corners triangles triples']],
  skewb: [['read-skewb', 'Which Skewb case is it?', 'Pi or Peanut, then the kind of centre case from three sides. About six minutes.', o => startReadSkewb(o), 'recognition recognise pi peanut centres centers u perm swirl triple sledge']],
  pyra: [['read-pyra', 'Which Pyraminx case is it?', 'Where the yellow edge is, then the bars. About five minutes.', o => startReadPyra(o), 'recognition recognise l4e last four edges bar yellow edge v']] };
/** The first guide of each other event, in the same form. */
export const EVENTS = Object.entries(EVENT_NAMES).flatMap(([id, e]) => [[`event-${id}`, e.name, e.about, () => startEvent(id), e.words], ...MORE[id] || []]);
export const startLearning = id => [...LEARNING, ...EVENTS].find(l => l[0] === id)?.[3]({ afresh: leftAt(id) === 'done' });
const stateOf = id => { const at = leftAt(id); return at === 'done' ? 'done' : at ? 'go on' : ''; };
export function renderGuideList() {
  cancelTimers();
  $('#view').innerHTML = `<div class="page">${head('Guides with Atlas', '<button id="gback">All lessons</button>')}
    <p class="muted">He shows, you do it, and he waits. You can leave at any time.</p>
    <h2>Learning</h2>${LEARNING.map(([id, name, about]) => row(id, name, about, stateOf(id))).join('')}
    <h2>Other events</h2>${EVENTS.map(([id, name, about]) => row(id, name, about, stateOf(id))).join('')}
    ${PAGE_GROUPS.map(([title, ids]) => `<h2>${title}</h2>${ids.map(id => row(id, PAGE_GUIDES[id].name, PAGE_GUIDES[id].about, seenGuide(id) ? 'done' : '')).join('')}`).join('')}
    <p class="muted">Under Settings, Atlas, you choose how he appears and whether he offers his help.</p></div>`;
  $('#gback').onclick = () => switchTab('lessons');
  $('#view').onclick = e => { const id = e.target.closest('[data-gid]')?.dataset.gid; if (!id) return; [...LEARNING, ...EVENTS].some(l => l[0] === id) ? startLearning(id) : startPageGuide(id); };
}
