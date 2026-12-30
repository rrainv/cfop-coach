// The guide "Which Megaminx case is it?": the first two looks at the last layer, edges up and corners up. The sixteen corner cases are read by how
// many corners are twisted and which way each one looks. tests/test_read_mega.py holds its puzzles and its rule against the simulator.
import { askOne, rounds as roundsOf, shuffle } from './guide-ask.js';
import { esc } from './html.js';
import { apply, AROUND, megaTop, mountMega, PIECES, SIDES, solved } from './mega3d.js';
import { dressed, say } from './schemes.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

// the words follow the colour of the top that you chose, when a step begins
const worded = a => a.map(x => typeof x === 'string' ? say('mega', x) : x);
const one = (answers, above) => (host, g) => askOne(answers.map(worded), above)(host, g);
const rounds = (host, g, tasks, look, cube) => roundsOf(host, g, tasks.map(t => ({ ...t, answers: t.answers.map(worded) })), say('mega', look), cube);
const NONE = 'None is flipped', NEAR = 'Two, side by side', APART = 'Two, with one between them', FOUR = 'Four are flipped';
/** Edges alone: moves that make them, and what is flipped. */
export const EDGES = [["F U R U' R' F'", APART], ["F R U R' U' F' U2", NEAR], ["R' U2' R' F R F2' U2 F R", FOUR], ["R U2 R' U' R U' R'", NONE], ["F U R U' R' F' U2", APART]];
const NEXT = 'The two grey ones are next to each other', SPLIT = 'The two grey ones are apart', LEFT = 'left', RIGHT = 'right';
/** The four cases with three twisted corners: moves, how the good ones lie, where the grey of the twisted ones is, the name in the library. */
export const TRIOS = [["R U2 R' U' R U' R'", NEXT, LEFT, 'Corners 5'], ["R' U2' R U R' U R U'", NEXT, RIGHT, 'Corners 6'], ["R' U' R U' R' U2 R U2", SPLIT, LEFT, 'Corners 7'], ["R U R' U R U2' R'", SPLIT, RIGHT, 'Corners 8']];
/** Two cases whose tops look the same. Only the way the corners look tells them apart. */
export const TWINS = [["R U2' R' U' R U2' R'", "R' U2 R2 U R2' U2 R2 U2 R' U2"], ["F U R' U' R F' R' U R", "R U R' U2 R U' R' U' R U' R' U"], ["R U2 R' U' R U' R'", "R' U2' R U R' U R U'"], ["R' U' R U' R' U2 R U2", "R U R' U R U2' R' U"],
  ["R' U2' R2 U R2' U R2 U2' R'", "R U2 R2' U' R2 U' R2' U2 R U2'"], ["R L' U R' U R U2' L R' U'", "R L' U2 R' U' R U' L R' U'"], ["R U2 R' U R U' R' U' R U' R' U'", "R U R' U2 R U2' R' U2 R U2 R' U2'"], ["R U2 R' U' R U2 R' U2' R U' R'", "R U R' U2 R U2' R' U R U2' R'"]];

const stateOf = setup => apply(solved(), setup), spot = (state, piece, side) => state[11 * SIDES.indexOf(side) + PIECES[side].findIndex(p => p.length === piece.length && piece.every(x => p.includes(x)))];
const RING = AROUND.U, five = [0, 1, 2, 3, 4];
/** The five edges of the top, clockwise from the left: is it flipped? */
export const flipped = state => five.map(i => spot(state, ['U', RING[i]], 'U') !== 'U');
/** The five corners of the top, clockwise from the left: '' is grey on top, else the side its grey is on as you look straight at the corner. */
export const twists = state => five.map(i => { const p = ['U', RING[i], RING[(i + 1) % 5]]; return spot(state, p, 'U') === 'U' ? '' : spot(state, p, p[2]) === 'U' ? LEFT : RIGHT; });
const WORD = ['no corner', 'one corner', 'two corners', 'three corners', 'four corners', 'five corners'];
/** What the corners say, in words. */
export function wordsOf(state) {
  const t = twists(state), l = t.filter(x => x === LEFT).length, r = t.filter(x => x === RIGHT).length;
  if (!l || !r) return `${WORD[l + r]} twisted, and all of them have grey on their ${l ? LEFT : RIGHT}`;
  return `${WORD[l + r]} twisted: ${l} with grey on the left, ${r} with grey on the right`;
}

/** The centres, and the grey of either the edges or the corners. All else is dark. */
const mask = (state, corner) => state.map((c, i) => i % 11 === 0 || (c === 'U' && (i % 11 > 5) === corner) ? c : 'X');
const cubeOf = corner => (host, setup, size = 210) => mountMega(host, { net: mask(stateOf(setup), corner), setup: '', alg: '', bare: true, size });
const edges = cubeOf(false), corners = cubeOf(true);
const edgeRounds = (host, g) => rounds(host, g, shuffle(EDGES).slice(0, 4).map(([setup, is]) => ({ setup,
  answers: [NONE, NEAR, APART, FOUR].map(x => [esc(x), '', x === is, x === is ? 'Yes.' : `Count the edges without grey on top. Here it is ${flipped(stateOf(setup)).filter(Boolean).length}.`]) })), 'How many edges are flipped, and how do they lie?', edges);
const trio = (host, g) => rounds(host, g, shuffle(TRIOS).map(([setup, lie, way, name]) => ({ setup,
  answers: TRIOS.map(([, a, b, n]) => [esc(`${a}. The others look ${b}`), '', n === name, `${n === name ? `Yes. In the library this is ${name}.` : 'Not this one.'} ${lie}, and the grey of the other three is on their ${way}.`]) })), 'First the two grey ones on top, then one twisted corner. The other two look the same way.', corners);
const twins = (host, g) => rounds(host, g, shuffle(TWINS).slice(0, 4).map(pair => {
  const [mine, other] = shuffle(pair), is = wordsOf(stateOf(mine));
  return { setup: mine, pictures: true, answers: shuffle([mine, other]).map((c, i) => [megaTop(mask(stateOf(c), true), { size: 150 }), `Picture ${i + 1}`, c === mine, c === mine ? `Yes: ${is}.` : `The top is the same in both. Compare the bars around it. On the puzzle: ${is}.`]) };
}), 'The top is the same in both pictures. The bars around it are different. Which one is it?', corners);
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="lesson:corners-up"><b>Learn the algs for it</b><span class="muted">Four algs that do all sixteen corner cases.</span></button>
    <button class="choice" data-to="practice:name"><b>Practise naming the cases</b><span class="muted">A case comes up, and you name it.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab('mega', to)); };
}
export const READ_MEGA = { id: 'read-mega', name: 'Which Megaminx case is it?', steps: dressed('mega', [
  { id: 'hello', pose: 'speak', big: true, title: 'Four looks at the last layer', next: 'Start', say: 'The last layer of a Megaminx takes four looks: edges up, corners up, edges home, corners home. For the first two only the grey of the top counts, so everything else is dark here. These two are what we read now.' },
  { id: 'count', pose: 'think', waits: true, title: 'Edges that are not grey', say: 'An edge is flipped when its grey is not on top. Look at the five edges of the top side. How many are flipped?',
    stage: one([['One', 'A single edge cannot be flipped. There is a second one.'], ['Two', 'Yes. The one in front, and one at the back right.', true], ['Four', 'Then only one edge would be grey on top. Here there are three.']], host => edges(host, EDGES[0][0])) },
  { id: 'edges', pose: 'think', waits: true, title: 'Side by side or not', say: 'It is always none, two or four. When two are flipped, they lie side by side, or one good edge is between them on the shorter way. That makes three cases.', stage: edgeRounds },
  { id: 'way', pose: 'think', waits: true, title: 'Which way a corner looks', say: 'Now the edges are up and the corners count. The one at the front right is twisted, so its grey is on one of its two sides. Imagine you look straight at that corner. Is the grey on its left or on its right?',
    stage: one([['On its left', 'Yes. The front is the left side of this corner.', true], ['On its right', 'Its right side is the one you see less of. The grey is in front.']], host => corners(host, TRIOS[0][0])) },
  { id: 'rule', pose: 'speak', title: 'What goes together', say: 'The corners cannot look any way they like. Three twisted corners all look the same way. Two look in different ways, and four are two and two. With five, four look one way and one the other. So a few corners tell you about the rest.' },
  { id: 'trio', pose: 'think', waits: true, title: 'Three twisted corners', say: 'These are the four cases to learn first. Look at the two corners that are grey on top: next to each other, or apart? Then look which way one of the others looks.', stage: trio },
  { id: 'twins', pose: 'think', waits: true, title: 'The same top, two cases', say: 'The top alone is not enough: each of these tops belongs to two cases or more. The grey on the sides decides. In a picture, the bars around the top are the sides, and the front is at the bottom.', stage: twins },
  { id: 'end', pose: 'done', big: true, title: 'You can read both looks.', say: 'Count first, then look which way the corners look. For the last two looks you compare the side colours with the centres below them, and the case finder helps while they are new.', stage: goOn },
]) };
export const startReadMega = o => startGuide(READ_MEGA, o);
