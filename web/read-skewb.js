// The guide "Which Skewb case is it?": Pi or Peanut from the top, then the kind of centre case from the three centres you see.
// tests/test_read_skewb.py holds its puzzles, and its rule for the centres in every position after a layer, against the simulator.
import { askOne, rounds, shuffle } from './guide-ask.js';
import { esc } from './html.js';
import { apply, mountSkewb, only, solved } from './skewb3d.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

const PI = 'Pi', PEANUT = 'Peanut', RIGHT = 'All right already';
export const THREE = 'Three go round', TWO = 'Two pairs trade places', FIVE = 'All five move', NONE = 'They are all home';
/** The corners alone: moves that make them, and their name. */
export const CORNERS = [["y' z' b' B l B' b' r B r'", PI], ["y' x l' b r b r b l' b' B' r'", PEANUT], ["z2 b' B' b l r' B' r B", RIGHT], ["y' x l' b r b r b l' b' B' r' y", PEANUT], ["y' z' b' B l B' b' r B r' y'", PI]];
/** All corners right, some centres not: moves, and the kind. */
export const CENTRES = [["z2 r l' b l b' B' r l r", THREE], ["z2 B' b' r b B r B' r' y'", TWO], ["z2 b' B' b l r' B' r B", THREE], ["z2 B' b B' b l b B' r B' r'", FIVE], ["z2 B' b' r b B r B' r'", TWO], ["z2 r' l r' l' b l b' B' r' y", THREE]];
/** Whole cases. */
export const WHOLE = [["y' z' B r B r l b l r'", `${PI}, three go round`], ["y' z' B' b' l' b B l' b r y'", `${PI}, two pairs`], ["y' x b' l b r B l b' l r'", `${PEANUT}, all five`], ["y' x l' B r l r' B' l b'", `${PEANUT}, three go round`], ["y' z' r' b' l r' l r l b'", `${PI}, all five`]];
const SHORT = { [THREE]: 'three go round', [TWO]: 'two pairs', [FIVE]: 'all five' };

/** A Skewb with yellow on top and white at the bottom. However it was turned, the front is green and the right side orange, as in the library. */
export function netOf(setup) {
  const net = apply(solved(), setup), is = { [net.F[3]]: 'G', [net.R[3]]: 'O', [net.B[3]]: 'B', [net.L[3]]: 'R', Y: 'Y', W: 'W' };
  return Object.fromEntries(Object.entries(net).map(([f, s]) => [f, [...s].map(c => is[c]).join('')]));
}
const HOME = { Y: 'U', G: 'F', O: 'R', B: 'B', R: 'L', W: 'D' }, NAMES = { U: 'the top', F: 'the front', R: 'the right' };
/** Two yellow corners on top are a Peanut, none is a Pi. The centre of the top does not count. */
export const cornersOf = net => ({ 0: PI, 2: PEANUT, 4: RIGHT })[[0, 1, 3, 4].filter(i => net.U[i] === 'Y').length];
/** The kind of centre case, from the centres on top, in front and on the right alone, and the words for it. */
export function centresOf(net) {
  const goes = Object.fromEntries([...'UFR'].map(f => [f, HOME[net[f][2]]])), wrong = [...'UFR'].filter(f => goes[f] !== f), list = l => l.map(f => NAMES[f]).join(' and ');
  if (!wrong.length) return [NONE, 'all three centres you see are home'];
  const pair = wrong.filter(f => goes[goes[f]] === f);
  if (pair.length) return [TWO, `the centres of ${list(pair)} trade places, so the other pair is somewhere else`];
  if (wrong.length === 1) return [THREE, `only ${NAMES[wrong[0]]} is wrong, so two hidden ones go round with it`];
  const inside = wrong.filter(f => goes[f] in goes);
  if (wrong.length === 2) return inside.length ? [THREE, `two centres are wrong, and the one of ${NAMES[inside[0]]} belongs where the other one is`] : [TWO, 'two centres are wrong, and both belong to hidden sides'];
  return inside.length === 3 ? [THREE, 'the three centres you see belong to each other\'s sides'] : [FIVE, 'none of the three is home, no two of them trade places, and at least one belongs to a hidden side'];
}

const show = keep => (host, setup, size = 190) => mountSkewb(host, { net: keep(netOf(setup)), setup: '', alg: '', bare: true, size });
const yellow = net => Object.fromEntries(Object.entries(only(net, p => p.length === 3)).map(([f, s]) => [f, f === 'D' ? s : s.replace(/[^Y]/g, 'X')]));
const corners = show(yellow), full = show(n => n);
const name = (host, g) => rounds(host, g, shuffle(CORNERS).slice(0, 4).map(([setup, is]) => ({ setup,
  answers: [PI, PEANUT, RIGHT].map(x => [esc(x), '', x === is, x === is ? { [PI]: 'Yes. No corner is yellow on top.', [PEANUT]: 'Yes. Two corners are yellow on top, straight across from each other.', [RIGHT]: 'Yes. All four are yellow on top.' }[is] : 'Count the yellow corners on top only.']) })), 'Pi, Peanut or right already?', corners);
const kinds = (host, g) => rounds(host, g, shuffle(CENTRES).map(([setup, is]) => ({ setup,
  answers: [THREE, TWO, FIVE].map(x => [esc(x), '', x === is, `${x === is ? 'Yes: ' : 'Not this one: '}${centresOf(netOf(setup))[1]}.`]) })), 'Look at the three centres. Which kind is it?', full);
const whole = (host, g) => rounds(host, g, shuffle(WHOLE).slice(0, 4).map(([setup, is]) => {
  const net = netOf(setup), why = `It is a ${cornersOf(net)}, and ${centresOf(net)[1]}.`;
  return { setup, answers: WHOLE.map(([, x]) => [esc(x), '', x === is, `${x === is ? 'Yes.' : 'Corners first, then centres.'} ${why}`]) };
}), 'First the corners on top, then the three centres.', full);
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="lesson:reading"><b>Read the lesson again</b><span class="muted">The rule in one list, to look things up.</span></button>
    <button class="choice" data-to="practice:name"><b>Practise naming the cases</b><span class="muted">A case comes up, and you name it.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab('skewb', to)); };
}
export const READ_SKEWB = { id: 'read-skewb', name: 'Which Skewb case is it?', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Corners, then centres', next: 'Start', say: 'After the first layer there are 134 cases. That sounds like a lot, but you read them in two steps, and you only need the three sides you see. Hold the finished layer at the bottom. Here it is white, so the top wants yellow.' },
  { id: 'corners', pose: 'think', waits: true, title: 'Yellow corners on top', say: 'Only the yellow of the four upper corners has a colour here. Look at the corners of the top. How many of them are yellow?',
    stage: askOne([['None', 'Two of them are, at the front left and at the back right.'], ['Two', 'Yes, straight across from each other. This is a Peanut. With a Pi there would be none.', true], ['Four', 'Then the corners would be right already.']], host => corners(host, CORNERS[1][0])) },
  { id: 'name', pose: 'think', waits: true, title: 'Pi or Peanut', say: 'None is a Pi, two are a Peanut, and with four the corners are right already. Other numbers cannot come up after a layer. Which one is it?', stage: name },
  { id: 'home', pose: 'think', waits: true, title: 'Where a centre belongs', say: 'The lower corners are right, so they show the colour of each side. A centre belongs to the side with its colour. Yellow belongs on top. Which of the three centres you see is wrong?',
    stage: askOne([['The top one', 'Yes. It is blue, and blue belongs at the back.', true], ['The front one', 'It is green, like the corners below it.'], ['The right one', 'It is orange, like the corners below it.']], host => full(host, CENTRES[0][0])) },
  { id: 'kinds', pose: 'speak', title: 'Three kinds', say: 'The white centre is right, so at most five can be wrong. Either three go round, or two pairs trade places, or all five move. Nothing else can happen, so the centres you see tell you about the ones you do not see.' },
  { id: 'one', pose: 'think', waits: true, title: 'Only one is wrong', say: 'Here the top is wrong, and the front and the right are home. Which kind can it be?',
    stage: askOne([['Three go round', 'Yes. Two pairs or five would leave more wrong centres in sight.', true], ['Two pairs trade places', 'Only the top, the back and the left can be wrong here. That is not enough for two pairs.'], ['All five move', 'Two of the five are home.']], host => full(host, CENTRES[0][0])) },
  { id: 'trade', pose: 'think', waits: true, title: 'Two that trade places', say: 'Look at the front and the right. Does each of them have the colour of the other side?',
    stage: askOne([['Yes, they trade places', 'Yes. Then a second pair trades places too, here the top and the back.', true], ['No', 'Compare each centre with the corners below the other one.']], host => full(host, "z2 B' b' r b B r B' r' y")) },
  { id: 'rule', pose: 'speak', title: 'The rest of the rule', say: 'Two wrong and one belongs where the other is: three go round. Two wrong and both belong to hidden sides: two pairs. All three wrong: if they belong to each other\'s sides, three go round. Otherwise all five move, unless two of them trade places.' },
  { id: 'centres', pose: 'think', waits: true, title: 'Which kind is it?', say: 'Six Skewbs with right corners. Say for each centre where it belongs, and then choose.', stage: kinds },
  { id: 'whole', pose: 'think', waits: true, title: 'The whole case', say: 'Now corners and centres together, as after a real layer. The centres are read the same way. Use the lower corners to see where each one belongs.', stage: whole },
  { id: 'end', pose: 'done', big: true, title: 'You can read a Skewb.', say: 'With a Pi or a Peanut, the kind leaves between 15 and 24 cases. Which side each centre belongs to decides between those. Start with the cases where three go round.', stage: goOn },
] };
export const startReadSkewb = o => startGuide(READ_SKEWB, o);
