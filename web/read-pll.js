// The guide "Which PLL is it?": what the front and the right side show, and the cases that give themselves away.
// tests/test_read_pll.py holds the pictures, the answers and the rules against the simulator.
import { mountPlayer } from './cube3d.js';
import { mountTurner } from './turner.js';
import { reply } from './first-case.js';
import { askOne } from './guide-ask.js';
import { esc } from './html.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

const undo = alg => alg.split(' ').reverse().map(m => m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : `${m}'`).join(' ');
/** An alg for each case in here. Done backwards from a solved cube it makes the case. */
export const PERMS = { "Ja": "x R2 F R F' R U2 r' U r U2 x'", "Jb": "R U R' F' R U R' U' R' F R2 U' R'", "T": "R U R' U' R' F R2 U' R' U' R U R' F'", "Ua": "M2 U M U2 M' U M2", "Ub": "M2 U' M U2 M' U' M2", "F": "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", "H": "M2 U M2 U2 M2 U M2", "Z": "M' U' M2 U' M2 U' M' U2 M2", "Y": "F R U' R' U' R U R' F' R U R' U' R' F R F'" };
/** The cubes of the steps: a case and a turn of the top. */
export const SHOWN = { "headlights": ["T", "U'"], "bar": ["Jb", "U'"], "block": ["T", ""], "ubar": ["Ua", "U2"], "h": ["H", ""], "z": ["Z", ""], "u": ["Ua", ""], "turn": ["F", ""] };
/** The round at the end: a case, a turn of the top, its name, and what gives it away. One of each name is drawn. */
export const ROUND = [["Ja", "U2", "J", "A bar on the right and a block beside it in front."], ["Jb", "U'", "J", "A bar in front and a block beside it on the right."],
  ["Ua", "U2", "U", "A bar in front and headlights on the right."], ["Ub", "U", "U", "A bar on the right and headlights in front."], ["Ua", "", "U", "Headlights on both sides, and three colours in all."],
  ["F", "U'", "F", "A bar in front and nothing on the right."], ["F", "U2", "F", "A bar on the right and nothing in front."],
  ["H", "U", "H", "Headlights on both sides, four colours in all, and each edge has the opposite colour of its lights."], ["Z", "", "Z", "Headlights on both sides, and two colours in all."], ["Z", "U", "Z", "Headlights on both sides, four colours in all, and each edge has a neighbour of the colour of its lights."],
  ["Y", "", "Y", "A block at the left end in front and a block at the right end on the right."]];
const NAMES = ['J', 'U', 'F', 'H', 'Z', 'Y'], COUNT = 5;
const HELP = { J: 'A J has a bar on one side and a block on the other.', U: 'A U has headlights, and the other side has a bar, or headlights again with three colours in all.', F: 'An F has a bar on one side and nothing on the other.',
  H: 'An H has headlights on both sides, four colours in all, and each edge has the opposite colour of its lights.', Z: 'A Z has headlights on both sides, with two colours in all, or with four where no edge has the opposite colour of its lights.', Y: 'From this side a Y has two blocks, one at each outer end.' };

/** Only the top layer has colours: the rest is solved and says nothing here. */
const top = stickers => stickers.map(([p, n, c]) => [p, n, p[1] === 1 ? c : 'X']);
const setupOf = (perm, turn) => [undo(PERMS[perm]), turn].filter(Boolean).join(' ');
const cube = (host, setup, size = 190) => mountPlayer(host, { setup, alg: '', bare: true, size, paint: top });
const shown = id => host => cube(host, setupOf(...SHOWN[id]));
const shuffle = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

function turnOnce(host, g) {
  const t = mountTurner(host, { setup: setupOf(...SHOWN.turn), alg: "U'", paint: top, tell: a => {
    g.tell(...reply(a, false, 'Now there is a bar in front and nothing on the right, so it is an F.')); t.hint(); if (a.kind === 'done') g.done(); } });
  t.hint(); return t;
}
/** Five cubes, one after the other: which case is it? */
function round(host, g) {
  const seen = new Set(), all = shuffle(ROUND).filter(([, , name]) => !seen.has(name) && seen.add(name)).slice(0, COUNT); let n = 0;
  const ask = () => {
    const [perm, turn, name, why] = all[n];
    host.innerHTML = `<div class="gturns"><div><div data-c></div><div class="muted">${n + 1} of ${COUNT}</div></div><div class="gopts">${NAMES.map(x => `<button data-a="${x}">${esc(x)}</button>`).join('')}</div></div>`;
    cube(host.querySelector('[data-c]'), setupOf(perm, turn));
    host.onclick = e => {
      if (e.target.closest('[data-more]')) { n++; ask(); return g.tell('Look for a bar first, then for headlights, then for blocks.', 'turn'); }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      if (b.dataset.a !== name) { b.disabled = true; b.classList.add('no'); return g.tell(`${HELP[b.dataset.a]} Look at both sides again.`, 'think'); }
      host.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; }); b.classList.add('yes'); g.tell(`Yes. ${why}`, 'speak');
      if (n + 1 === COUNT) return g.done();
      host.insertAdjacentHTML('beforeend', '<p class="row center"><button class="primary" data-more>Next one</button></p>'); host.querySelector('[data-more]').focus({ preventScroll: true });
    };
  };
  ask();
}
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="all"><b>See the whole table</b><span class="muted">Every pair of sides, and the cases that show it.</span></button>
    <button class="choice" data-to="pll"><b>Open the PLL cases</b><span class="muted">Each with its picture and what to look for.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => to === 'pll' ? switchTab('pll') : switchTab('lessons', 'guide:reading-pll')); };
}
export const READ_PLL = { id: 'read-pll', name: 'Which PLL is it?', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Two sides are enough', next: 'Start', say: 'The top is yellow and only the last step is left. There are 21 cases, and you do not have to walk around the cube to tell them apart. The front and the right side say enough, if you know three shapes.' },
  { id: 'headlights', pose: 'think', waits: true, title: 'The first shape', say: 'Look at the top row in front. The two corners have the same colour, and the edge between them has another one. What is that called?',
    stage: askOne([['Headlights', 'Yes. Two lights with something else between them.', true], ['A bar', 'For a bar all three would have the same colour.']], shown('headlights')) },
  { id: 'bar', pose: 'think', waits: true, title: 'The second shape', say: 'A bar is a whole row in one colour. Which side has a bar here?',
    stage: askOne([['The front', 'Yes. These three pieces already fit together, so the case only moves the others.', true], ['The right side', 'There, only two of the three match.']], shown('bar')) },
  { id: 'block', pose: 'think', waits: true, title: 'The third shape', say: 'A block is a corner and the edge beside it in one colour. Here is one in front. At which end is it?',
    stage: askOne([['At the left end', 'Yes. The corner at the left and the edge beside it belong together.', true], ['At the right end', 'The corner at the right has another colour than the edge beside it.']], shown('block')) },
  { id: 'ubar', pose: 'think', waits: true, title: 'A bar settles it', say: 'If you see a bar, the other side tells you the rest. With a block it is a J, with headlights it is a U, and with nothing it is an F. Which one is this?',
    stage: askOne([['A J', 'For a J the right side would have a block: a corner and the edge beside it.'], ['A U', 'Yes. A bar in front and headlights on the right.', true], ['An F', 'For an F the right side would have three different colours.']], shown('ubar')) },
  { id: 'u', pose: 'think', waits: true, title: 'Headlights on both sides', say: 'This leaves only U, Z and H. Count the colours of the two rows together. How many are there?',
    stage: askOne([['Two', 'Look at the lights in front, the lights on the right, and the edge between those.'], ['Three', 'Yes. Green, orange and red. With three colours it is always a U.', true], ['Four', 'One colour is on both sides, so it counts once.']], shown('u')) },
  { id: 'z', pose: 'think', waits: true, title: 'And here?', say: 'Headlights on both sides again. How many colours do you count this time?',
    stage: askOne([['Two', 'Yes. Orange and blue have changed places at the corner. With two colours it is always a Z.', true], ['Three', 'Each colour counts once, on whichever side it is.'], ['Four', 'Each colour counts once, on whichever side it is.']], shown('z')) },
  { id: 'h', pose: 'think', waits: true, title: 'Four colours', say: 'With four colours it is an H or a Z. Green and blue are opposite each other on the cube, and so are orange and red. On an H each edge has the opposite colour of its lights, on a Z it has a neighbour. Which one is this?',
    stage: askOne([['An H', 'Yes. Blue between green lights, and red between orange lights.', true], ['A Z', 'Look at the front: blue is between green lights, and these two are opposite each other.']], shown('h')) },
  { id: 'turn', pose: 'turn', waits: true, title: 'When there is nothing to see', say: 'Three colours in front and three on the right. Eight cases can look like this. As long as you are learning, turn the top once and look again. Turn the top to the right.', stage: turnOnce },
  { id: 'round', pose: 'think', waits: true, title: 'Five cubes', say: 'Now you. Look for a bar first, then for headlights, then for blocks. The Y is new: from this side it shows two blocks, one at each outer end.', stage: round },
  { id: 'when', pose: 'speak', title: 'When to look', say: 'The best moment is before the last alg has ended. In its last turns the front and the right side are already nearly finished. Look there instead of waiting for the cube to stop.' },
  { id: 'end', pose: 'done', big: true, title: 'You can read a PLL.', say: 'The other cases use the same three shapes. Learn what each one shows from the side you like best, and add the other sides later.', stage: goOn },
] };
export const startReadPll = o => startGuide(READ_PLL, o);
