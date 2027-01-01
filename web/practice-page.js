// Practice of the 3x3: every trainer in one list, as the other events have it. The trainers themselves are pages of
// their own; this one only says what each is for and opens it.
import { $, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';

const cross = mode => () => { store.setItem('crossPage', mode); switchTab('cross'); };
const f2l = mode => () => { store.setItem('f2lMode', mode); switchTab('f2l'); };
const sides = () => Promise.resolve(switchTab('practice')).then(() => import('./practice-screens.js')).then(m => m.startSides());
/** [group, [[id, name, what it is for, open]]] */
export const TRAINERS = [
  ['Cases', [
    ['flash', 'Recognition trainer', 'A case shows for a short time and is hidden. Then you name it.', () => switchTab('flash')],
    ['type', 'Type the alg', 'Type the moves for a case from memory. Any alg that solves it counts.', () => switchTab('type')],
    ['exam', 'Set exam', 'Every OLL, PLL or F2L case once, on the clock. What was slow or wrong goes into your reviews.', () => switchTab('exam')],
    ['ownsets', 'Your own sets', 'Cases you put together yourself, to practise, for an exam, for the timer or for a friend.', () => switchTab('ownsets')],
    ['thread', 'Pick up the thread', 'The cube stands in the middle of an alg you know. Say which move comes next.', () => switchTab('thread')],
    ['look-oll', 'OLL lookalikes', 'Cases that are easy to mix up, asked until you tell them apart.', () => switchTab('lookalikes', 'oll')],
    ['look-pll', 'PLL lookalikes', 'The same for PLL.', () => switchTab('lookalikes', 'pll')],
    ['lastturn', 'The last turn', 'Know the turn of the top after a PLL before the alg begins, from one sticker.', () => switchTab('lastturn')],
    ['learn', 'Learn next', 'The next OLL cases of your study plan, and algs to practise without scrambling.', () => switchTab('learn')],
  ]],
  ['Parts of a solve', [
    ['cross', 'Cross', 'Scrambles whose shortest cross has as many moves as you choose.', cross('')],
    ['inspect', 'Inspection planner', 'Follow a corner and an edge through the cross, then say where they end up.', cross('inspect')],
    ['eo', 'EOLine and EOCross', 'Make every edge good while you build the line or the cross.', cross('eo')],
    ['first', 'First steps solver', 'From your scramble: the shortest ways to put each pair in, EOCross, and the Roux blocks.', cross('first')],
    ['pairs', 'Two pairs', 'Ways to solve two pairs together instead of one after the other.', f2l('pairs')],
    ['ahead', 'Look ahead', 'Follow the next pair while the first one goes in.', f2l('ahead')],
    ['sides', 'Left hand and back slots', 'Triggers for the left hand and pairs in the other three slots, timed, so you see which side is behind.', sides],
  ]],
  ['Whole solves', [
    ['solve', 'My solve', 'Type a scramble and your moves, and see how many turns each step took.', cross('solve')],
    ['round', 'Competition round', 'Attempts in a row with a cutoff and a time limit, as at a competition.', () => switchTab('round')],
    ['judging', 'You are the judge', 'Everyone who competes also judges. Say what a finished cube is worth, and what to do at the table.', () => switchTab('judging')],
  ]],
];

export function renderPracticePage() {
  cancelTimers();
  const simple = !!S.settings?.simple_mode;                     // simple mode hides Learn
  $('#view').innerHTML = `<div class="page">${head('3x3 practice')}${TRAINERS.map(([group, list]) => `<h2>${group}</h2>${list.filter(t => !(simple && t[0] === 'learn')).map(([id, name, what]) =>
    `<button class="lesson-row bare" data-trainer="${id}"><span class="t"><b>${name}</b><span class="muted">${what}</span></span></button>`).join('')}`).join('')}</div>`;
  $('#view').onclick = e => { const id = e.target.closest('[data-trainer]')?.dataset.trainer; if (id) TRAINERS.flatMap(g => g[1]).find(t => t[0] === id)[3](); };
}
