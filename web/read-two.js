// The guide "Which 2x2 case is it?": the twelve Ortega cases. The top is read by its yellow corners, the last step by the bars on two sides.
// tests/test_read_two.py holds its puzzles, its numbers and its rule for the bars against the simulator.
import { askOne, rounds, shuffle } from './guide-ask.js';
import { esc } from './html.js';
import { apply, mountPlayer, solved } from './cube3d.js';
import { twoTop } from './two-pic.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

/** Two tops with the same number of yellow corners, and what tells them apart. Each: moves that make it, its name, what to say. */
export const TOPS = [
  [["R U2 R' U' R U' R'", 'Sune', 'With the yellow corner at the front left, the corner to its right shows yellow in front.'], ["R U R' U R U2 R' U2", 'Anti-Sune', 'With the yellow corner at the front left, the corner to its right shows yellow on the right side.']],
  [["F U R U' R' F'", 'U', 'The two yellow corners are at the right, and the front shows no yellow. The other two look to the left together.'], ["F R' F' R U R U' R'", 'T', 'The two yellow corners are at the right, and the front shows yellow at its left end.']],
  [["R' U2 R2 U R2 U R2 U2 R'", 'Pi', 'The front shows one yellow sticker only.'], ["R2 U2 R' U2 R2", 'H', 'The front shows two yellow stickers next to each other, and so does the back.']],
  [["R U R' U' R' F R F'", 'L', 'The two yellow corners are straight across from each other.'], ["F U R U' R' F'", 'U', 'The two yellow corners are next to each other.']]];
/** A cube with both sides done: moves, what the top layer is. */
const DONE = 'It is finished', ONE = 'It has one bar', NONE = 'It has no bar';
export const LAYERS = [["R2 F2 R F R' F2 R U' R", ONE], ["R2 F2 R F R' F2 R U' R U2", ONE], ["F2 U' R U' R' U F2 U R U R'", NONE], ["L2 F2 L F L' F2 L D' L", DONE], ["R2 F2 R F R' F2 R U' R U", ONE]];
export const BOTH = [["F2 U R2 U2 F2 U R2", 'A bar in both layers'], ['R2 F2 R2', 'No bar at all'], ["R U' R F2 R' U R'", 'A bar in one, none in the other'], ["R2 F2 R F R' F2 R U' R U2", 'One finished, a bar in the other'], ["F2 U' R U' R' U F2 U R U R'", 'One finished, no bar in the other']];

const onlyYellow = stickers => stickers.map(s => s[2] === 'Y' ? s : [s[0], s[1], 'X']);
const cube = paint => (host, setup, size = 180) => mountPlayer(host, { setup, alg: '', bare: true, two: true, size, ...(paint ? { paint } : {}) });
const tops = cube(onlyYellow), full = cube();
const AT = { U: [[-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]], F: [[-1, 1, 1], [1, 1, 1], [-1, -1, 1], [1, -1, 1]], R: [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1]],
  B: [[1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]], L: [[-1, 1, -1], [-1, 1, 1], [-1, -1, -1], [-1, -1, 1]] };
const WAY = { U: '0,1,0', F: '0,0,1', R: '1,0,0', B: '0,0,-1', L: '-1,0,0' };
/** The colours of a 2x2 side by side, in the order of the library: the top from the back left, each side from its left end. */
export function netOf(setup) {
  const at = new Map(apply(solved(), setup).map(([p, n, c]) => [`${p}|${n}`, c]));
  return Object.fromEntries(Object.entries(AT).map(([f, cells]) => [f, cells.map(p => at.get(`${p}|${WAY[f]}`)).join('')]));
}
const ACROSS = { G: 'B', B: 'G', R: 'O', O: 'R' };
/** One layer (0 top, 1 bottom) from the front and the right side alone: what it is, where its bar is, and the words for it. */
export function layerOf(net, row) {
  const [f, r] = [net.F, net.R].map(s => s.slice(2 * row, 2 * row + 2)), bar = s => s[0] === s[1], far = s => ACROSS[s[0]] === s[1];
  if (bar(f) && bar(r)) return [DONE, '', 'both sides show a bar'];
  if (bar(f)) return [ONE, 'front', 'the front shows a bar and the right side does not'];
  if (bar(r)) return [ONE, 'right', 'the right side shows a bar and the front does not'];
  if (far(f) && far(r)) return [NONE, '', 'both sides show opposite colours'];
  return far(f) ? [ONE, 'back', 'only the front shows opposite colours, so the bar is at the back'] : [ONE, 'left', 'only the right side shows opposite colours, so the bar is on the left'];
}

const pairs = (host, g) => rounds(host, g, shuffle(TOPS).map(pair => {
  const [mine, other] = shuffle(pair);
  return { setup: mine[0], pictures: true, answers: shuffle([mine, other]).map((c, i) => [twoTop(netOf(c[0]), 118, 'Y'), `Picture ${i + 1}`, c === mine, c === mine ? `Yes, the ${mine[1]}. ${mine[2]}` : `Look at the cube again. ${mine[2]}`]) };
}), 'Which picture shows this top? The lower edge of a picture is the front.', tops);
const layers = (host, g) => rounds(host, g, shuffle(LAYERS).slice(0, 4).map(([setup, is]) => ({ setup,
  answers: [DONE, ONE, NONE].map(x => [esc(x), '', x === is, `${x === is ? 'Yes. In the top layer' : 'Not this one. In the top layer'} ${layerOf(netOf(setup), 0)[2]}.`]) })), 'Only the top layer counts here. What do its front and its right side say?', full);
const both = (host, g) => rounds(host, g, shuffle(BOTH).slice(0, 4).map(([setup, is]) => {
  const why = [0, 1].map(row => layerOf(netOf(setup), row)[2]);
  return { setup, answers: BOTH.map(([, x]) => [esc(x), '', x === is, `${x === is ? 'Yes.' : 'Read one layer at a time.'} On top, ${why[0]}. At the bottom, ${why[1]}.`]) };
}), 'First the top layer, then the bottom layer. Which case is it?', full);
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="practice:top"><b>Practise naming the top</b><span class="muted">A top comes up, and you name it.</span></button>
    <button class="choice" data-to="practice:bars"><b>Practise reading the bars</b><span class="muted">Two sides, both layers.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab('two', to)); };
}
export const READ_TWO = { id: 'read-two', name: 'Which 2x2 case is it?', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Two short looks', next: 'Start', say: 'With Ortega you first finish one side and hold it at the bottom. Then you read the cube twice: once for the top, once for the bars. The top is one of seven, and the bars are one of five.' },
  { id: 'count', pose: 'think', waits: true, title: 'Count the yellow corners', say: 'Here white is done at the bottom, so the top wants yellow. All other colours are grey for now. How many corners show yellow on top?',
    stage: askOne([['None', 'Look at the top only. Two of its stickers are yellow.'], ['One', 'There is a second one behind it.'], ['Two', 'Yes. Two yellow corners leave three tops: U, T and L.', true]], host => tops(host, TOPS[1][0][0])) },
  { id: 'groups', pose: 'speak', title: 'What the number says', say: 'No yellow corner is Pi or H. One is the Sune or the Anti-Sune. Two next to each other are U or T, and two straight across are L. So after counting, one more look is enough.' },
  { id: 'tops', pose: 'think', waits: true, title: 'Then the sides', say: 'The other corners show their yellow on the sides. Four cubes, and two pictures for each. The lower edge of a picture is the front. Which one is it?', stage: pairs },
  { id: 'bar', pose: 'think', waits: true, title: 'Now the bars', say: 'Top and bottom are one colour now, but their corners can sit in the wrong place. Two equal colours next to each other in a layer are a bar. Where does the top layer show one?',
    stage: askOne([['In front', 'Yes. The other sides of this layer have no bar.', true], ['On the right side', 'The two stickers there have different colours.'], ['On both sides', 'Compare the two stickers on the right side.']], host => full(host, LAYERS[0][0])) },
  { id: 'opposite', pose: 'think', waits: true, title: 'No bar in sight', say: 'Green and blue are opposite colours, and so are red and orange. If both sides show opposite colours, the layer has no bar. If only one does, there is a bar on the side straight across from it. Where is the bar of this top layer?',
    stage: askOne([['At the back', 'Yes. The front shows opposite colours, so the bar is behind it.', true], ['On the left', 'It would be there if the right side showed opposite colours.'], ['There is none', 'For that the right side would need opposite colours too.']], host => full(host, LAYERS[1][0])) },
  { id: 'layers', pose: 'think', waits: true, title: 'One layer', say: 'Four cubes. Look at the front and at the right side, and only at the top layer. What do you know about it?', stage: layers },
  { id: 'both', pose: 'think', waits: true, title: 'Both layers', say: 'Now the whole case. Read the top layer, then the bottom layer the same way. You never have to turn the cube to see it.', stage: both },
  { id: 'end', pose: 'done', big: true, title: 'You can read a 2x2.', say: 'In a solve you can read the bottom layer before you do the top alg. The first alg of every top in the library keeps the bottom as it is. Then there is less to look at when the top is done.', stage: goOn },
] };
export const startReadTwo = o => startGuide(READ_TWO, o);
