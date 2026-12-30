// The guide "Which FTO case is it?": the last top, read in two looks. First the three corners, then the six triangles, of which you see four.
// tests/test_read_fto.py holds its puzzles and every rule he says against the simulator.
import { askOne, rounds as roundsOf, shuffle } from './guide-ask.js';
import { esc } from './html.js';
import { apply, mountFto, solved } from './fto3d.js';
import { TOP_CORNERS, TOP_TRIANGLES } from './fto-rules.js';
import { dressed, say } from './schemes.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

const HOME = solved(), stateOf = setup => apply(HOME, setup);
const worded = a => a.map(x => typeof x === 'string' ? say('fto', x) : x);
const one = (answers, above) => (host, g) => askOne(answers.map(worded), above)(host, g);
const rounds = (host, g, tasks, look, cube) => roundsOf(host, g, tasks.map(t => ({ ...t, answers: t.answers.map(worded) })), say('fto', look), cube);

/** The five ways the corners can lie: moves, whose corner is in front, how many have white on top, the name in the library. */
export const CORNERS = [["U BL U' F U' F' U BL'", 'front', 1, 'Triples 1'], ["BL F U F' U' BL'", 'back left', 1, 'Triples 2'], ["F U F' U F U F'", 'back left', 3, 'Triples 3'],
  ["F U BR U' BR' F'", 'back right', 1, 'Triples 4'], ["F U' F' U' F U' F'", 'back right', 3, 'Triples 5']];
/** Corners home: moves, how many triangles are wrong, how many of the two at the back are blue. */
export const TRIANGLES = [["F R F' U L F' L' F U' R'", 3, 1], ["L' F L' U' F R' F' R U F' L'", 2, 1], ["L R U' R F' R U' L F' L U' L F' L'", 4, 0], ["R U L R' L' U R' U' L R' L' U R' U R'", 5, 0],
  ["R' L' F L U L' F' L U' F' U' F U R", 6, 0], ["U L' F L' U' F R' F' R U F' L' U'", 2, 2]];
const TOP = [...TOP_CORNERS, ...TOP_TRIANGLES];
/** What is below the top always has its colours. Of the top, only the corners or only the triangles are in colour. */
const mask = (state, keep) => state.map((c, i) => TOP.includes(i) && !keep.includes(i) ? 'X' : c);
const cubeOf = keep => (host, setup, size = 230) => mountFto(host, { net: mask(stateOf(setup), keep), setup: '', alg: '', bare: true, size });
const corners = cubeOf(TOP_CORNERS), all = cubeOf(TOP);
const FROM = { front: ['It is at home', 'red and purple'], 'back right': ['At the back right', 'red and blue'], 'back left': ['At the back left', 'purple and blue'] };
const whose = (host, g) => rounds(host, g, shuffle(CORNERS).slice(0, 4).map(([setup, from]) => ({ setup,
  answers: Object.entries(FROM).map(([k, [words]]) => [esc(words), '', k === from, `${k === from ? 'Yes.' : 'Not there.'} Beside white and the fourth colour it has ${FROM[from][1]}.`]) })), 'Look at the corner in front. Leave white out: which two of red, purple and blue does it have?', corners);
const nameOf = ([, from, up]) => from === 'front' ? 'All at home, two turned over' : `In front the ${from} corner, white on top ${up === 3 ? 'three times' : 'once'}`;
const name = (host, g) => rounds(host, g, shuffle(CORNERS).slice(0, 4).map(mine => ({ setup: mine[0],
  answers: CORNERS.map(c => [esc(nameOf(c)), '', c === mine, c === mine ? `Yes. In the library this is ${c[3]}.` : 'Not this one. First the corner in front, then count white on top.']) })), 'Two looks: whose corner is in front, and how often is white on top?', corners);
const HIDDEN = ['No blue one', 'One blue one', 'Two blue ones'];
const hidden = (host, g) => rounds(host, g, shuffle(TRIANGLES).slice(0, 4).map(([setup, , blue]) => ({ setup,
  answers: HIDDEN.map((words, n) => [esc(words), '', n === blue, `${n === blue ? 'Yes.' : 'Count again.'} In front you see ${['two blue triangles', 'one blue triangle', 'no blue triangle'][blue]}, and there are two in all.`]) })), 'Do not turn the puzzle. How many blue triangles are at the back?', all);
const LEFT = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'All six' };
const wrong = (host, g) => rounds(host, g, shuffle(TRIANGLES).slice(0, 4).map(([setup, n]) => ({ setup,
  answers: Object.entries(LEFT).map(([k, words]) => [esc(words), '', +k === n, +k === n ? 'Yes.' : 'Count the four in front first. Then drag the puzzle and look at the two at the back.']) })), 'How many triangles have another colour than the corner beside them?', all);
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="lesson:triangles"><b>Learn the algs for three</b><span class="muted">Eight cases, the shortest of the triangle algs.</span></button>
    <button class="choice" data-to="lesson:whole-top"><b>The whole top at once</b><span class="muted">For when you know the two steps.</span></button>
    <button class="choice" data-to="practice:name"><b>Practise naming the cases</b><span class="muted">A case comes up, and you name it.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab('fto', to)); };
}
export const READ_FTO = { id: 'read-fto', name: 'Which FTO case is it?', steps: dressed('fto', [
  { id: 'hello', pose: 'speak', big: true, title: 'Two looks at the last top', next: 'Start', say: 'Everything below the top is done. What is left are three corners and six triangles. We read them one after the other: first only the corners, then only the triangles.' },
  { id: 'white', pose: 'think', waits: true, title: 'White on top', say: 'The triangles are dark for now. Look only at the three corners of the top. How many of them have white on top?',
    stage: one([['One', 'Yes. The other two have white on a side.', true], ['Two', 'Count again. It is never two.'], ['Three', 'Then the top would show white at all three of its corners.']], host => corners(host, CORNERS[1][0])) },
  { id: 'rule', pose: 'speak', title: 'One or three', say: 'It is always one or three, never two and never none. If you count two, look again, or something below the top is not finished.' },
  { id: 'whose', pose: 'think', waits: true, title: 'Whose corner is in front?', say: 'Every top corner has two of the colours red, purple and blue. Red and purple belong in front, red and blue at the back right, purple and blue at the back left. Where does the corner in front belong?', stage: whose },
  { id: 'follow', pose: 'speak', title: 'One corner is enough', say: 'When the corner in front is at home, all three are. When it is not, all three go round, and this one tells you which way. So you never have to look at the back.' },
  { id: 'name', pose: 'think', waits: true, title: 'Name the corner case', say: 'Both looks together give the five corner cases. The two with white on top three times look the same from every side. The others are held as in the library.', stage: name },
  { id: 'hidden', pose: 'think', waits: true, title: 'The two you cannot see', say: 'Now the corners are at home and the triangles count. There are two red, two purple and two blue ones. Four of them are in front of you, and the two at the back are what is missing. How many blue ones are at the back?', stage: hidden },
  { id: 'wrong', pose: 'think', waits: true, title: 'How many are wrong?', say: 'A triangle is right when it has the colour of the corner beside it on the same side. This time you may drag the puzzle. How many are wrong?', stage: wrong },
  { id: 'three', pose: 'speak', title: 'Three wrong ones', say: 'It is never just one. When three are wrong, there is one on each colour, red, purple and blue, and they go round. Those eight cases have short algs, so learn them first.' },
  { id: 'end', pose: 'done', big: true, title: 'You can read the last top.', say: 'Corners: who is in front, and how often white is on top. Triangles: four you see, and two you work out. The case finder helps while the algs are new.', stage: goOn },
]) };
export const startReadFto = o => startGuide(READ_FTO, o);
