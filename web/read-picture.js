// The guide "Reading a picture": what the flat pictures of the cases show, tried out on a cube beside them.
// tests/test_more_guides.py holds the pictures against the simulator.
import { esc, S, caseOf } from './core.js';
import { activeAlg, diagram } from './cases.js';
import { apply, mountPlayer, solved } from './cube3d.js';
import { ollSvg, rotateMask } from './svg.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

/** The flat picture of a cube, as the library draws it: the top from the back left, then the sides back, right, front, left. */
export function maskOfCube(stickers) {
  const yellow = new Set(stickers.filter(s => s[2] === 'Y').map(s => `${s[0]}|${s[1]}`)), on = (p, n) => yellow.has(`${p}|${n}`) ? '1' : '0', row = [-1, 0, 1];
  return [...row.flatMap(z => row.map(x => on([x, 1, z], [0, 1, 0]))), ...row.map(x => on([x, 1, -1], [0, 0, -1])), ...row.map(z => on([1, 1, z], [1, 0, 0])),
    ...row.map(x => on([x, 1, 1], [0, 0, 1])), ...row.map(z => on([-1, 1, z], [-1, 0, 0]))].join('');
}
// Cases whose top looks different from every side, each with moves that make it.
export const TOPS = [["F U R U' R' F'", 'T'], ["R U R' U R U2 R'", 'one corner'], ["R U R' U' R' F R F'", 'fish'], ["F R' F' R U R U' R'", 'T'], ["F U R U' R' U R U' R' F'", 'L']];
const topOf = setup => maskOfCube(apply(solved(), setup));
const shuffle = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const cube = (host, setup, size = 170) => mountPlayer(host, { setup, alg: '', bare: true, size });
const pair = setup => host => {
  host.innerHTML = `<div class="gturns"><div><div data-c></div><div class="muted">The cube</div></div><div>${ollSvg(topOf(setup), 150)}<div class="muted">Its picture</div></div></div>`;
  cube(host.querySelector('[data-c]'), setup);
};
const more = host => { host.insertAdjacentHTML('beforeend', '<p class="row center"><button class="primary" data-more>Next one</button></p>'); host.querySelector('[data-more]').focus({ preventScroll: true }); };
const used = host => host.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; });

const ROUNDS = 3;
/** Which picture shows this cube? The others are the same top turned, and another top. */
function match(host, g) {
  const tops = shuffle(TOPS); let n = 0;
  const ask = () => {
    const setup = tops[n][0], mask = topOf(setup), all = shuffle([[mask, 'yes'], [rotateMask(mask, 1), 'turned'], [rotateMask(mask, 2), 'turned'], [topOf(tops.find(t => t[1] !== tops[n][1])[0]), 'other']]);
    host.innerHTML = `<div class="gturns"><div><div data-c></div><div class="muted">${n + 1} of ${ROUNDS}</div></div><div class="gpick two">${all.map(([m, kind], i) => `<button data-a="${kind}" aria-label="Picture ${i + 1}">${ollSvg(m, 92)}</button>`).join('')}</div></div>`;
    cube(host.querySelector('[data-c]'), setup);
    host.onclick = e => {
      if (e.target.closest('[data-more]')) { n++; ask(); return g.tell('Which picture shows this cube?', 'turn'); }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      if (b.dataset.a !== 'yes') { b.disabled = true; b.classList.add('no'); return g.tell(b.dataset.a === 'turned' ? 'The shape is right, but it lies another way round. The front of the cube is at the lower edge of the picture.' : 'That is another shape. Compare the yellow corners on top first.', 'think'); }
      used(host); b.classList.add('yes');
      if (n + 1 === ROUNDS) { g.tell('Right. First the shape on top, then the front at the lower edge. That is all there is to it.', 'speak'); return g.done(); }
      g.tell('Right. The shape on top and the bars at the front and on the right all agree.', 'speak'); more(host);
    };
  };
  ask();
}
const TURNS = ['U', "U'", 'U2'];
/** The cube lies another way round than the picture. Which turn of the top makes them the same? */
function bring(host, g) {
  const tops = shuffle(TOPS), ways = shuffle(TURNS); let n = 0;
  const ask = () => {
    const goal = topOf(tops[n][0]), setup = `${tops[n][0]} ${ways[n]}`, right = TURNS.find(m => topOf(`${setup} ${m}`) === goal);
    host.innerHTML = `<div class="gturns"><div><div data-c></div><div class="muted">${n + 1} of ${ROUNDS}</div></div><div>${ollSvg(goal, 130)}<div class="muted">It should lie like this</div></div>
      <div class="gopts">${TURNS.map(m => `<button class="alg" data-a="${esc(m)}">${esc(m)}</button>`).join('')}</div></div>`;
    cube(host.querySelector('[data-c]'), setup);
    host.onclick = e => {
      if (e.target.closest('[data-more]')) { n++; ask(); return g.tell('Which turn of the top makes the cube look like the picture?', 'turn'); }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      if (b.dataset.a !== right) { b.disabled = true; b.classList.add('no'); cube(host.querySelector('[data-c]'), `${setup} ${b.dataset.a}`); return g.tell('The cube shows what that turn does, and it does not match yet. Think from where it was before.', 'think'); }
      used(host); b.classList.add('yes'); cube(host.querySelector('[data-c]'), `${setup} ${right}`);
      if (n + 1 === ROUNDS) { g.tell('Right. Before every alg you turn the top like this, until your cube lies like the picture.', 'speak'); return g.done(); }
      g.tell('Right. Now the cube and the picture agree.', 'speak'); more(host);
    };
  };
  ask();
}
function sides(host) {
  const c = caseOf('pll', 'T'), a = activeAlg('pll', c);
  host.innerHTML = `<div class="gone">${diagram('pll', c, a, 180, 'top')}</div>`;
}
function goOn(host, g) {
  host.innerHTML = '<div class="choices small"><button class="choice" data-to="oll"><b>Open the library</b><span class="muted">Every case with its picture and its algs.</span></button></div>';
  host.onclick = e => { if (e.target.closest('[data-to]')) g.finish(() => switchTab('oll')); };
}
export const READ_PICTURE = { id: 'read-picture', name: 'Reading a picture', steps: [
  { id: 'flat', pose: 'look', title: 'The top, laid flat', next: 'Next', say: 'Every case in this app has a picture like the one on the right. You look at the cube from above, and the front is at the lower edge.', stage: pair(TOPS[0][0]) },
  { id: 'bars', pose: 'look', title: 'The bars are the sides', say: 'The big squares are the top. The small bars around them are the stickers on the sides of the last layer. A yellow bar at the lower edge means that yellow looks towards you there.', stage: pair(TOPS[4][0]) },
  { id: 'match', pose: 'turn', waits: true, title: 'Which picture is it?', say: 'Which picture shows this cube?', stage: match },
  { id: 'bring', pose: 'turn', waits: true, title: 'Make it lie like the picture', say: 'The picture shows how you hold the cube when the alg begins. Your cube often lies another way round. Which turn of the top makes them the same?', stage: bring },
  { id: 'sides', pose: 'look', title: 'When the top is finished', say: 'In a PLL the whole top is yellow already. So now the bars show the colours of the sides. Look for bars next to each other with the same colour: these pieces belong together.', stage: sides },
  { id: 'end', pose: 'done', big: true, title: 'You can read them now.', say: 'Shape on top, front at the lower edge, bars for the sides. Under every case there are also words that tell you what to look for.', stage: goOn },
] };
export const startReadPicture = o => startGuide(READ_PICTURE, o);
