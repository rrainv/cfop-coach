// The guide "Your first pair": a corner and an edge go into their slot together. Five ways they can lie, each turned by you.
// tests/test_pair_cross_guides.py holds the moves and what Atlas says about the pieces against the simulator.
import { mountPlayer } from './cube3d.js';
import { mountTurner, SAY } from './turner.js';
import { only } from './step-paint.js';
import { reply } from './first-case.js';
import { askOne } from './guide-ask.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

const undo = alg => alg.split(' ').reverse().map(m => m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : `${m}'`).join(' ');
/** id: the moves, group by group. Each case is set up by doing them backwards from a solved cube. */
export const PAIRS = { joined: ["U R U' R'"], right: ["R U R'"], front: ["F' U' F"], hide: ["U' R U' R'", "U R U R'"], white: ["U R U2 R'", "U R U' R'"], slot: ["R U R'", "U' R U R'"] };
const grey = only('middle'), setupOf = id => undo(PAIRS[id].join(' '));
/** Group n of a case, done by you. The groups before it have been done. */
const turning = (id, n, end) => (host, g) => {
  const t = mountTurner(host, { setup: [setupOf(id), ...PAIRS[id].slice(0, n)].join(' '), alg: PAIRS[id][n], paint: grey, tell: a => { g.tell(...reply(a, false, end)); t.hint(); if (a.kind === 'done') g.done(); } });
  t.hint(); return t;
};
const start = (id, n = 0) => SAY[PAIRS[id][n].split(' ')[0]];
const look = id => host => mountPlayer(host, { setup: setupOf(id), alg: '', bare: true, size: 170, paint: grey });
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="sub"><b>Read the lesson</b><span class="muted">Corner and edge together, with more ways they can lie.</span></button>
    <button class="choice" data-to="f2l"><b>Open the pairs in the library</b><span class="muted">Tell the app where your two pieces are, and it shows the way in.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => to === 'f2l' ? switchTab('f2l') : switchTab('lessons', 'route')); };
}
export const FIRST_PAIR = { id: 'first-pair', name: 'Your first pair', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Two pieces at once', next: 'Start', say: 'So far you put a white corner in, and later the edge above it. Both belong in the same slot, so they can go in together. That saves more turns than anything else you can learn now.' },
  { id: 'what', pose: 'look', title: 'What belongs together', say: 'White is at the bottom and the white cross is finished. The slot at the front right is empty. Its corner is white, green and orange, and its edge is green and orange. Drag the cube to look around it.', stage: look('right') },
  { id: 'joined', pose: 'turn', waits: true, title: 'Already joined', say: `Here the two stick together on top: green beside green, orange beside orange. The top takes them out of the way, the slot opens, and they come back into it. ${start('joined')}`, stage: turning('joined', 0, 'Both are in after four moves. Every other pair ends like this, or like the next one.') },
  { id: 'right', pose: 'turn', waits: true, title: 'Apart, white to the right', say: `The corner is above its slot and its white side looks to the right. The edge is on top at the back. One turn of the right side takes the corner back to the edge, and they join. The top brings both above the slot, and the right side takes them down. ${start('right')}`, stage: turning('right', 0, 'Three moves: join them, bring them above the slot, put them in.') },
  { id: 'which', pose: 'think', waits: true, title: 'Which side opens the slot?', say: 'The corner is above its slot again. This time its white side looks to the front, and the edge is on top on the left. Which side do you turn first?',
    stage: askOne([['The front', 'Yes. The side that white looks to is the side that opens the slot.', true], ['The right side', 'That was for white to the right. Look where the white sticker is now.']], look('front')) },
  { id: 'front', pose: 'turn', waits: true, title: 'Apart, white to the front', say: `The same three moves as before, in the mirror. ${start('front')}`, stage: turning('front', 0, 'It is the mirror of the one before. You learn one and get the other for free.') },
  { id: 'hide-1', pose: 'turn', waits: true, title: 'They sit badly', say: `White looks to the right, but the edge is on the right of the top, beside the corner, and the colours do not fit. First they have to come apart. The top turns, the slot opens, the edge moves on while the corner is hidden, and the slot closes. ${start('hide')}`, stage: turning('hide', 0, 'Nothing is solved yet, and that is fine. Look at the corner and the edge now.') },
  { id: 'hide-2', pose: 'turn', waits: true, title: 'Now it is one you know', say: `Turn the top once, and white looks to the right with the edge at the back. The rest is the three moves from before. ${start('hide', 1)}`, stage: turning('hide', 1, 'Any bad case becomes a good one in the same way: hide the corner, move the edge, and go on as usual.') },
  { id: 'white-1', pose: 'turn', waits: true, title: 'White on top', say: `The white side of the corner looks up, so it cannot go in like this. These four moves turn it over and bring the edge to it. ${start('white')}`, stage: turning('white', 0, 'White does not look up any more. The two have joined.') },
  { id: 'white-2', pose: 'turn', waits: true, title: 'And in', say: `This is the joined pair from the beginning, with the same four moves. ${start('white', 1)}`, stage: turning('white', 1, 'Eight moves, in two halves. You only had to learn the first half.') },
  { id: 'slot-1', pose: 'turn', waits: true, title: 'The corner is in the slot', say: `Sometimes the corner is already in its place, but turned the wrong way, and the edge is on top. Then it has to come out first. ${start('slot')}`, stage: turning('slot', 0, 'The corner is out and on top. Now look for its white side.') },
  { id: 'slot-2', pose: 'turn', waits: true, title: 'Then as usual', say: `Turn the top once, and it is the case with white to the right again. ${start('slot', 1)}`, stage: turning('slot', 1, 'In again, this time the right way round.') },
  { id: 'rest', pose: 'think', title: 'Three questions', say: 'Where is the corner, and is it on top? Where does its white side look? Where is the edge? With these three answers you can solve every pair without a list of algs. There are 41 ways the two can lie, and all of them come down to what you have just done.' },
  { id: 'end', pose: 'done', big: true, title: 'You can solve pairs.', say: 'Take your own cube, solve the white cross, and look for a corner on top. It will feel slower than before for a few days. That is normal, and it passes.', stage: goOn },
] };
export const startFirstPair = o => startGuide(FIRST_PAIR, o);
