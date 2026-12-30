// The guide "Which OLL is it?": first the yellow edges, then the shape on top, then the front.
// tests/test_read_oll.py holds the cubes, the numbers and the words against the simulator.
import { apply, mountPlayer, solved } from './cube3d.js';
import { askOne } from './guide-ask.js';
import { esc } from './html.js';
import { maskOfCube } from './read-picture.js';
import { ollSvg } from './svg.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

/** The cubes of the first round: an OLL, moves that make it, and its group. */
export const GROUPS = [["1", "F R' F' R U2 F R' F' R2 U2 R'", "Dot"], ["45", "F U R U' R' F'", "Line"], ["44", "f U R U' R' f'", "L"], ["27", "R U2 R' U' R U' R' U2", "Cross"]];
/** Two cases with the same top, held the same way. Only the sides tell them apart. */
export const PAIRS = [[["45", "F U R U' R' F'"], ["33", "F R' F' R U R U' R'"]], [["27", "R U2 R' U' R U' R' U2"], ["26", "R U R' U R U2 R'"]],
  [["44", "f U R U' R' f'"], ["32", "f R' F' R U R U' R' S'"]], [["6", "r U R' U R U2 r'"], ["5", "R' F' r U' r' F2 R U"]], [["43", "R' F' U' F U R"], ["31", "F' U f U R U' R' S' U2"]]];
const TIMES = 4, NAMES = ['Dot', 'Line', 'L', 'Cross'];
const SAYS = { Dot: 'No edge is yellow, so it is a dot.', Line: 'Two edges are yellow, across from each other: a line.', L: 'Two edges are yellow, side by side: an L.', Cross: 'All four edges are yellow: a cross.' };
/** The yellow stickers of the front, in words. */
export const FRONT = { '000': 'no yellow', '010': 'one yellow sticker, in the middle', '100': 'one yellow sticker, at the left end', '001': 'one yellow sticker, at the right end', '110': 'a yellow block at the left', '011': 'a yellow block at the right', '101': 'yellow at both ends', '111': 'a yellow bar' };

const yellow = stickers => stickers.map(([p, n, c]) => [p, n, c === 'Y' ? c : 'X']);
const maskOf = setup => maskOfCube(apply(solved(), setup)), front = setup => FRONT[maskOf(setup).slice(15, 18)];
const cube = (host, setup, size = 190) => mountPlayer(host, { setup, alg: '', bare: true, size, paint: yellow });
const shown = setup => host => cube(host, setup);
const shuffle = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/** Cubes one after the other. `tasks`: { setup, answers: [html, label, right, why], again }. */
function rounds(host, g, tasks, look) {
  let n = 0;
  const ask = () => {
    const t = tasks[n];
    host.innerHTML = `<div class="gturns"><div><div data-c></div><div class="muted">${n + 1} of ${tasks.length}</div></div><div class="${t.pictures ? 'gpick two' : 'gopts'}">${t.answers.map(([html, label], i) => `<button data-a="${i}"${label ? ` aria-label="${esc(label)}"` : ''}>${html}</button>`).join('')}</div></div>`;
    cube(host.querySelector('[data-c]'), t.setup);
    host.onclick = e => {
      if (e.target.closest('[data-more]')) { n++; ask(); return g.tell(look, 'turn'); }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const [, , right, why] = t.answers[+b.dataset.a];
      if (!right) { b.disabled = true; b.classList.add('no'); return g.tell(why, 'think'); }
      host.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; }); b.classList.add('yes'); g.tell(why, 'speak');
      if (n + 1 === tasks.length) return g.done();
      host.insertAdjacentHTML('beforeend', '<p class="row center"><button class="primary" data-more>Next one</button></p>'); host.querySelector('[data-more]').focus({ preventScroll: true });
    };
  };
  ask();
}
const groups = (host, g) => rounds(host, g, shuffle(GROUPS).map(([, setup, name]) => ({ setup,
  answers: NAMES.map(x => [esc(x), '', x === name, x === name ? `Yes. ${SAYS[name]}` : 'Count only the four edges around the middle. The corners do not matter yet.']) })), 'Which edges are yellow on top?');
const pairs = (host, g) => rounds(host, g, shuffle(PAIRS).slice(0, TIMES).map(pair => {
  const [mine, other] = shuffle(pair), said = `In front there is ${front(mine[1])}.`;
  return { setup: mine[1], pictures: true, answers: shuffle([mine, other]).map(c => [`${ollSvg(maskOf(c[1]), 92)}<br>OLL ${c[0]}`, `Picture of OLL ${c[0]}`, c === mine,
    c === mine ? `Yes. ${said}` : `The top is the same. ${said} In this picture there is ${front(other[1])}.`]) };
}), 'The tops are the same. Compare the front.');
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="lesson"><b>Go through every shape</b><span class="muted">All 57 cases, with what tells them apart.</span></button>
    <button class="choice" data-to="oll"><b>Open the OLL cases</b><span class="muted">Each with its picture and what to look for.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => to === 'oll' ? switchTab('oll') : switchTab('lessons', 'guide:reading')); };
}
export const READ_OLL = { id: 'read-oll', name: 'Which OLL is it?', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Three short looks', next: 'Start', say: 'There are 57 cases, and nobody compares 57 pictures while solving. You look at the edges, then at the shape on top, then at the front. After each look only a few cases are left. Only yellow matters here, so all other colours are grey.' },
  { id: 'edges', pose: 'think', waits: true, title: 'First the edges', say: 'Look at the four edges on top, around the yellow middle. Forget the corners for now. What do the yellow ones make?',
    stage: askOne([['A line', 'Yes. Two yellow edges across from each other.', true], ['An L', 'For an L the two yellow edges would be side by side.'], ['A cross', 'For a cross all four edges would be yellow.']], shown(GROUPS[1][1])) },
  { id: 'groups', pose: 'think', waits: true, title: 'Four groups', say: 'No yellow edge is a dot. Two make a line or an L, and four make a cross. Of the 57 cases 8 are dots, 15 are lines, 27 are Ls and 7 are crosses. Which group is this one?', stage: groups },
  { id: 'shape', pose: 'look', title: 'Then the shape', say: 'Now look at the corners as well. All the yellow on top together makes a shape. Here it is a T that lies on its side. There are 29 shapes in all, and 27 of them belong to no more than two cases.', stage: host => { host.innerHTML = '<div class="row center"><div></div></div>'; return cube(host.querySelector('.row div'), GROUPS[1][1]); } },
  { id: 'front', pose: 'think', waits: true, title: 'Last the front', say: 'Two cases have this T. In one of them the front has a yellow block, in the other a single yellow sticker. What do you see here?',
    stage: askOne([['A single sticker', 'Yes. So it is OLL 45. With a block at the left it would be OLL 33.', true], ['A block', 'A block is two stickers side by side. Here only the middle one is yellow.']], shown(GROUPS[1][1])) },
  { id: 'pairs', pose: 'think', waits: true, title: 'Same top, two cases', say: 'Four cubes, and two pictures for each. The lower edge of a picture is the front. Which picture shows the cube?', stage: pairs },
  { id: 'rest', pose: 'speak', title: 'Two shapes need more', say: 'A small L without a yellow corner belongs to six cases, and a line without a yellow corner to four. For these you look at the front and at the right side.' },
  { id: 'end', pose: 'done', big: true, title: 'You can read an OLL.', say: 'Learn the two cases of a shape together, and learn the difference with them. Then you will not mix them up later.', stage: goOn },
] };
export const startReadOll = o => startGuide(READ_OLL, o);
