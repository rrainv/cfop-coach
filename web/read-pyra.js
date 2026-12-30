// The guide "Which Pyraminx case is it?": the 35 cases of the Pyraminx after a V, told apart by where the yellow edge is and by the bars.
// tests/test_read_pyra.py holds its puzzles and words against the simulator.
import { askOne, rounds, shuffle } from './guide-ask.js';
import { esc } from './html.js';
import { apply, mountPyra, pyraPic, solved } from './pyra3d.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

/** Where the yellow edge is: moves that make the case, and the answer. */
export const PLACES = [["L R' L' R", 'At the top right'], ["R' L R L'", 'At the top left'], ["L' U L R U R'", 'In its place, flipped'], ["R U' R' U' R U' R'", 'In its place, right']];
/** Two cases whose yellow edge is in the same place. One of the bars tells them apart. */
export const PAIRS = [["R U' R' U", "R U R' U R' L R L' U"], ["R' L R L'", "L' U L U'"], ["L R' L' R", "R U R' U L' U L"], ["R U R' U L' U' L", "L' U L R U R'"],
  ["L R' L' R U' R U' R' U'", "R U R' U' L' U' L U"], ["L' U' L U R U R' U'", "L' U' L U' R U' R'"]];
const TIMES = 4, SAYS = { 'At the top right': 'It is at the top, and its yellow looks at you on the right.', 'At the top left': 'It is at the top, and its yellow looks at you on the left.',
  'In its place, flipped': 'It is at the bottom in front, and shows its yellow there.', 'In its place, right': 'The bottom edge in front has the colour of its side, so the layer is done.' };

const netOf = setup => apply(solved(), setup), puzzle = (host, setup, size = 190) => mountPyra(host, { setup, alg: '', bare: true, size });
const shown = setup => host => puzzle(host, setup);
/** What the front and the right side of a case show, read from its colours. */
export function looks(net) {
  const F = net.F;
  return { yellow: F[3] === 'Y' ? 'At the top right' : F[1] === 'Y' ? 'At the top left' : F[6] === 'Y' ? 'In its place, flipped' : 'In its place, right', bar: F[1] === F[2] || F[3] === F[2], down: F[6] === F[2] };
}
const say = net => { const l = looks(net); return `${l.bar ? 'There is a bar at the top.' : 'There is no bar at the top.'} ${l.down ? 'A bar points down.' : 'No bar points down.'}`; };

const places = (host, g) => rounds(host, g, shuffle(PLACES).map(([setup, name]) => ({ setup,
  answers: PLACES.map(([, x]) => [esc(x), '', x === name, x === name ? `Yes. ${SAYS[name]}` : 'Look for the one edge with yellow in front: at the top left, at the top right and at the bottom.']) })), 'Where is the yellow edge?', puzzle);
const pairs = (host, g) => rounds(host, g, shuffle(PAIRS).slice(0, TIMES).map(pair => {
  const [mine, other] = shuffle(pair);
  return { setup: mine, pictures: true, answers: shuffle([mine, other]).map((c, i) => [pyraPic(netOf(c), 150), `Picture ${i + 1}`, c === mine,
    c === mine ? `Yes. ${say(netOf(mine))}` : `The yellow edge is in the same place, but compare the bars. On the Pyraminx: ${say(netOf(mine))}`]) };
}), 'The yellow edge is in the same place in both. Compare the bars.', puzzle);
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="lesson:yellow"><b>Read all four looks</b><span class="muted">The lesson, with a picture for each look.</span></button>
    <button class="choice" data-to="practice:name"><b>Practise naming the cases</b><span class="muted">A case comes up, and you name it.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab('pyra', to)); };
}
const [SEXY, SLEDGE] = PAIRS[0];
export const READ_PYRA = { id: 'read-pyra', name: 'Which Pyraminx case is it?', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'One edge, then the bars', next: 'Start', say: 'After a V four edges are left, and there are 35 cases. Hold the open place in front of you, at the bottom. Then you never have to look at the back. You first find the edge with yellow, and then you look for bars.' },
  { id: 'edge', pose: 'think', waits: true, title: 'The yellow edge', say: 'Three edges of the front can be the one you look for: the two beside the top corner and the one at the bottom. Where is the yellow one?',
    stage: askOne([['At the top right', 'Yes. Twelve cases have it there.', true], ['At the top left', 'On the left there is another colour.'], ['At the bottom', 'The bottom edge in front shows another colour.']], shown(PLACES[0][0])) },
  { id: 'places', pose: 'think', waits: true, title: 'Four places', say: 'At the top it is on the right or on the left, with 12 cases each. If it shows another colour there, turn the top until its yellow looks at you. In its place it is flipped, with 6 cases, or right, with the 5 you know already. Where is it here?', stage: places },
  { id: 'bar', pose: 'think', waits: true, title: 'A bar at the top', say: 'Now look at the top corner. An edge beside it with the same colour in front makes a bar. Is there one here?',
    stage: askOne([['Yes, on the left', 'Yes. The edge on the left has the colour of the corner.', true], ['No', 'Compare the left edge with the corner beside it.']], shown(SLEDGE)) },
  { id: 'down', pose: 'think', waits: true, title: 'A bar pointing down', say: 'The bottom edge in front can have the colour of the top corner as well. Then a bar points down. The yellow edge is where it was before. What do you see?',
    stage: askOne([['A bar pointing down, none at the top', 'Yes. So this is another case than the one before.', true], ['A bar at the top', 'The edges beside the top corner have other colours than the corner.'], ['No bar at all', 'Compare the bottom edge in front with the top corner.']], shown(SEXY)) },
  { id: 'pairs', pose: 'think', waits: true, title: 'Same place, two cases', say: 'Four Pyraminxes, and two pictures for each. A picture shows the left side, the front and the right side next to each other. Which one is it?', stage: pairs },
  { id: 'end', pose: 'done', big: true, title: 'You can start reading them.', say: 'The yellow edge and the bars leave only a few cases. The right side decides between those. Learn the right half first, because every case of the left half is one of them in the mirror.', stage: goOn },
] };
export const startReadPyra = o => startGuide(READ_PYRA, o);
