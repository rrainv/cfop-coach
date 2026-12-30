// The guide "Planning a cross": one cross thought through before the first turn, then done without a stop.
// tests/test_pair_cross_guides.py holds the moves and what Atlas says about the edges against the simulator.
import { mountPlayer } from './cube3d.js';
import { mountTurner, SAY } from './turner.js';
import { only } from './step-paint.js';
import { reply, screenCube } from './first-case.js';
import { askOne } from './guide-ask.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

export const SETUP = "D F2 L' R", ALG = "R' L F2 D'", MOVES = ALG.split(' ');
const grey = only('cross');
const cube = host => mountPlayer(host, { setup: SETUP, alg: '', bare: true, size: 180, paint: grey });
/** Your moves from number `from` to before number `to`. */
const turning = (from, to, end) => (host, g) => {
  const t = mountTurner(host, { setup: [SETUP, ...MOVES.slice(0, from)].join(' '), alg: MOVES.slice(from, to).join(' '), paint: grey, tell: a => { g.tell(...reply(a, false, end)); t.hint(); if (a.kind === 'done') g.done(); } });
  t.hint(); return t;
};
const covered = (host, g) => { g.memory.looked = false; return screenCube(host, g, true, 'Four turns without a stop. That is what planning is for.', SETUP, ALG, grey); };
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="cross"><b>Open the cross trainer</b><span class="muted">Scrambles with as many moves as you choose. Begin with two or three.</span></button>
    <button class="choice" data-to="route"><b>Read the lessons</b><span class="muted">The order around the centre, and good and bad edges.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => to === 'cross' ? switchTab('cross') : switchTab('lessons', 'route')); };
}
export const PLAN_CROSS = { id: 'plan-cross', name: 'Planning a cross', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Think first, then turn', next: 'Start', say: 'At a competition you may look at the cube for 15 seconds before you start. That is enough to plan the whole cross, if you know what to look for. We plan one together, with white at the bottom.' },
  { id: 'look', pose: 'look', title: 'Find the four white edges', say: 'Only the white edges and the centres have a colour here. Drag the cube and find all four edges before you go on. Two are in the middle layer, one is on top, and one is at the bottom.', stage: cube },
  { id: 'bottom', pose: 'think', waits: true, title: 'Is one at the bottom already?', say: 'Look at the white edge at the bottom. It is at the back. Which colour does it have besides white?', stage: askOne([['Orange', 'Yes. It is in the white layer, with white facing down, but below the blue centre.', true], ['Blue', 'Blue is the centre above it. Look at the edge itself.'], ['Red', 'That edge is on top. Turn the cube until you see the bottom at the back.']], cube) },
  { id: 'offset', pose: 'think', waits: true, title: 'One place off', say: 'White and orange belongs on the right, and it is at the back. What do you do about it?', stage: askOne([['Turn the bottom, but at the end', 'Yes. One turn of the bottom brings it to orange. If you leave that for the end, it can bring all four edges home at once.', true], ['Take it out and put it in again', 'That works, but costs three turns or more. It already lies the right way round, only one place off.'], ['Turn the bottom now', 'You could. But then every edge has to go exactly below its own centre, and that is harder to see. Leave it for the end.']], cube) },
  { id: 'order', pose: 'think', waits: true, title: 'Beside its neighbour', say: 'So the other three do not go below their own centres. They go to the right place beside orange. Looking from the front, orange is on the right of green on a solved cube. Now orange is at the back. Where does white and green go?', stage: askOne([['To the right', 'Yes. Orange is one place further on, from the right to the back. So green goes from the front to the right, blue to the left and red to the front.', true], ['To the front', 'That is where green is at the very end. Right now everything is one place further on.'], ['To the left', 'That would put it across from its place. Orange went from the right to the back, so green goes from the front to the right.']], cube) },
  { id: 'two', pose: 'turn', waits: true, title: 'The two in the middle layer', say: `White and green is at the front right, white and blue at the front left. Each needs one turn of its side to go down. ${SAY[MOVES[0]]}`, stage: turning(0, 2, 'Three edges are at the bottom now, in the right order: green, orange, blue.') },
  { id: 'top', pose: 'turn', waits: true, title: 'The one on top', say: `White and red is on top at the front, with white facing up. The only free place at the bottom is right below it. ${SAY[MOVES[2]]}`, stage: turning(2, 3, 'All four are in, and all four are one place off.') },
  { id: 'last', pose: 'turn', waits: true, title: 'One turn for all', say: `Now the turn you saved for the end. ${SAY[MOVES[3]]}`, stage: turning(3, 4, 'Every edge is below its centre. Four turns, and it cannot be done in fewer.') },
  { id: 'say', pose: 'think', title: 'Say it before you do it', say: 'Look at the same cube once more. Go through it in your head: right side down, left side down, front twice, bottom back. If you can say all of it, you can do it with your eyes closed.', stage: cube },
  { id: 'cover', pose: 'turn', waits: true, title: 'From the start, without a stop', say: 'The moves are covered now. Do the whole cross. If you are stuck, look.', stage: covered },
  { id: 'rest', pose: 'think', title: 'How to get there', say: 'Do not try to plan four edges on the first day. Plan two and look for the rest while you turn. After a week or two, plan three. Take all the time you need, because speed comes by itself and the habit of looking first does not.' },
  { id: 'end', pose: 'done', big: true, title: 'That is a planned cross.', say: 'Find the four, see which one is nearly right, place the others beside it, turn the bottom last. Your own scrambles will be harder than this one, and the way to think is the same.', stage: goOn },
] };
export const startPlanCross = o => startGuide(PLAN_CROSS, o);
