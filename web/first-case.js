// The first guide: from a cube solved with a beginner method to the first case, learned and due again.
// The moves and every answer in here are held against the simulator by tests/test_atlas_guide.py.
import { esc, post, S, caseOf, stateOf, toast } from './core.js';
import { activeAlg } from './cases.js';
import { mountPlayer } from './cube3d.js';
import { mountTurner, SAY } from './turner.js';
import { ollSvg, rotateMask } from './svg.js';
import { comesBack } from './event-data.js';
import { afterDrill, startDrill } from './practice-screens.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';
import { startTour } from './tour.js';

export const ID = '45', ALG = "F R U R' U' F'", SETUP = "F U R U' R' F'";
const HOME = ['Back to Today', () => switchTab('session')];

/** What the four edges of a top show: dot, L, line or cross. */
export function shapeOf(mask) {
  const [b, l, r, f] = [1, 3, 5, 7].map(i => mask[i] === '1'), n = b + l + r + f;
  return n === 4 ? 'cross' : n === 0 ? 'dot' : b === f ? 'line' : 'L';
}
/** The turns of the top that bring a line from left to right. None is '' and counts too. */
export const linesUp = mask => mask[3] === '1' ? ['', 'U2'] : ['U', "U'"];
const maskOf = id => caseOf('oll', id).canonical_mask;
const shuffle = (list, rnd = Math.random) => list.map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

const SHAPES = [['line', ID], ['L', '44'], ['dot', '2'], ['cross', '27']];
const NOT = { L: 'These two edges are neighbours, so they make a corner shape. In a line they lie opposite each other.',
  dot: 'No edge is yellow here, only the middle. The line has two yellow edges, opposite each other.',
  cross: 'All four edges are yellow here. That is the finished cross. The line has only two.' };

function pickLine(host, g) {
  host.innerHTML = `<div class="gpick">${shuffle(SHAPES).map(([shape, id]) => `<button data-shape="${shape}" aria-label="${{ line: 'Two yellow edges, left and right', L: 'Two yellow edges, front and left', dot: 'No yellow edge', cross: 'Four yellow edges' }[shape]}">${ollSvg(maskOf(id), 112)}</button>`).join('')}</div>`;
  host.onclick = e => {
    const b = e.target.closest('[data-shape]'); if (!b || b.disabled) return;
    if (b.dataset.shape !== 'line') { b.disabled = true; b.classList.add('no'); return g.tell(NOT[b.dataset.shape], 'think'); }
    host.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.classList.add('yes');
    g.tell('Yes. Left and right are yellow, front and back are not. The corners do not matter for this.', 'speak'); g.done();
  };
}

const ROUNDS = 5, TURNS = [['', 'No turn'], ['U', 'U'], ["U'", "U'"], ['U2', 'U2']];
function turnLine(host, g) {
  const lines = shuffle(S.data.stages.oll.filter(c => shapeOf(c.canonical_mask) === 'line')), ways = shuffle([0, 1, 1, 0, 1].slice(0, ROUNDS));
  let n = 0, waiting = false;
  const ask = () => {
    const base = lines[n % lines.length].canonical_mask, flat = base[3] === '1' ? base : rotateMask(base, 1), mask = rotateMask(flat, ways[n] + (Math.random() < .5 ? 2 : 0));
    waiting = false;
    host.innerHTML = `<div class="gturns"><div>${ollSvg(mask, 132)}<div class="muted">${n + 1} of ${ROUNDS}</div></div><div class="gopts">${TURNS.map(([m, l]) => `<button data-m="${esc(m)}">${esc(l)}</button>`).join('')}</div></div>`;
    host.onclick = e => {
      if (e.target.closest('[data-more]')) { n++; ask(); g.tell('Which turn of the top brings this line from left to right?', 'turn'); return host.querySelector('[data-m]').focus({ preventScroll: true }); }
      const b = e.target.closest('[data-m]'); if (!b || waiting || b.disabled) return;
      const right = linesUp(mask), lies = right.includes('');
      if (!right.includes(b.dataset.m)) { b.disabled = true; b.classList.add('no'); return g.tell(lies ? 'This one already lies from left to right. A quarter turn would stand it up.' : 'This one runs from front to back. It needs a quarter turn to lie from left to right.', 'think'); }
      waiting = true; b.classList.add('yes'); host.querySelectorAll('[data-m]').forEach(x => { x.disabled = true; });
      const why = b.dataset.m === 'U2' ? 'That works, but you can save the turn: the line already lay from left to right.' : lies ? 'Right. It already lies from left to right, so you can begin at once.' : 'Right. A quarter turn is enough, and either way round will do.';
      if (n + 1 === ROUNDS) { g.tell('Right. The corners were different each time. The six moves make the cross from every one of these lines.', 'speak'); return g.done(); }
      g.tell(why, 'speak'); host.querySelector('.gopts').insertAdjacentHTML('beforeend', '<button class="primary" data-more>Next one</button>'); host.querySelector('[data-more]').focus({ preventScroll: true });
    };
  };
  ask();
}

/** What Atlas says about a turn of the cube on screen. `hidden`: the moves are covered, so he does not give the next one away. */
export function reply({ kind, next, undone, words = SAY[next] }, hidden, end) {
  if (kind === 'blocked') return ['It does not move: a wide corner lies across the cut. Turn that layer until the cut is free.', 'think'];
  if (kind === 'done') return [end, 'speak'];
  const now = hidden ? 'What comes next?' : words;
  if (kind === 'way') return [hidden ? 'The layer is correct, but it went the other way. Take it back and try again.' : `The layer is correct, but it went the other way. Take it back first. Then: ${now}`, 'think'];
  if (kind === 'amount') return [`The layer is correct, but it takes another number. Take it back first. Then: ${now}`, 'think'];
  if (kind === 'layer') return [hidden ? 'Another layer comes next. Take it back and try again, or look at the moves.' : `Another layer comes next. Take it back first. Then: ${now}`, 'think'];
  if (kind === 'off') return ['You are off the way now. Take the moves back one by one, or go back to the start.', 'think'];
  if (kind === 'half') return ['Once more in the same direction.', 'turn'];
  return [undone || kind === 'start' ? `You are back on the way. ${now}` : now, 'turn'];
}
const LOOKED = 'Good. Looking is no harm. Next time you will need it less.';
export function screenCube(host, g, hidden, end, setup = SETUP, alg = ALG, paint = undefined) {
  const t = mountTurner(host, { setup, alg, paint, show: !hidden, tell: a => { g.tell(...reply(a, hidden && !g.memory.looked, g.memory.looked ? LOOKED : end)); if (!hidden) t.hint(); if (a.kind === 'done') g.done(); } });
  if (!hidden) t.hint();
  else {
    host.insertAdjacentHTML('beforeend', '<p class="row center"><button class="sm" data-peek>Show the moves</button></p>');
    host.querySelector('[data-peek]').onclick = e => { g.memory.looked = true; t.show(true); e.currentTarget.parentElement.remove(); };
  }
  return t;
}
const picture = (host, setup) => mountPlayer(host, { setup, alg: '', bare: true, size: 150 });

function ownCube(host, g) {
  host.innerHTML = `<div class="gown"><figure><div data-c="line"></div><figcaption class="muted">After the first moves</figcaption></figure>
    <ol><li>Solve your cube. Hold it with yellow on top.</li><li>Make the line: <b class="alg">${esc(SETUP)}</b></li><li>Solve it with the six moves: <b class="alg">${esc(ALG)}</b></li></ol></div>
    <p class="row center"><button class="primary" data-own="yes">It is solved</button><button data-own="no">It is not solved</button><button data-own="none">I have no cube here</button></p>`;
  picture(host.querySelector('[data-c]'), SETUP);
  host.onclick = e => {
    const own = e.target.closest('[data-own]')?.dataset.own; if (!own) return;
    if (own === 'no') return g.tell('Then one move went another way. Solve the cube as you usually do and begin again. After the first moves it has to look like the picture.', 'think');
    g.memory.own = own === 'yes'; g.done(); g.next();
  };
}
// `looked` belongs to the try you are in, `peeked` to the last one you finished
const learned = g => { Object.assign(g.memory, { learned: true, peeked: !!g.memory.looked }); g.done(); };
function fromMemory(host, g) {
  const end = 'All six, from memory.';
  g.memory.looked = false;
  if (!g.memory.own) return screenCube(host, { ...g, done: () => learned(g) }, true, end);
  host.innerHTML = `<p>Make the line again: <b class="alg">${esc(SETUP)}</b></p><p class="gsix" data-six><span class="muted">The six moves are covered.</span></p>
    <p class="row center"><button class="primary" data-own="yes">It is solved</button><button data-own="peek">Show the moves</button><button data-own="screen">Use the cube on screen</button></p>`;
  host.onclick = e => {
    const b = e.target.closest('[data-own]'); if (!b) return;
    if (b.dataset.own === 'yes') { g.tell(g.memory.looked ? LOOKED : end, 'speak'); host.querySelectorAll('button').forEach(x => { x.disabled = true; }); return learned(g); }
    if (b.dataset.own === 'peek') { g.memory.looked = true; host.querySelector('[data-six]').innerHTML = `<b class="alg">${esc(ALG)}</b>`; return b.remove(); }
    g.memory.own = false; g.show();
  };
}

/** The case counts as learned from here on, once: only if you did it, if you did not know it before, and if it is the alg your
 *  plan has for it. */
export async function learnIt(g) {
  const c = caseOf('oll', ID), key = `oll:${ID}`, was = stateOf('oll', ID);
  if (g.memory.learned && !was.reps && ['unseen', 'learning'].includes(was.status) && activeAlg('oll', c).alg === ALG) {
    try { S.user[key] = await post('/api/review', { stage: 'oll', case_id: ID, rating: g.memory.peeked ? 2 : 3 }); } catch (e) { toast(e.message); }
  }
  const s = stateOf('oll', ID); g.memory.due = s.reps && s.due ? comesBack(s.due) : '';
}
const WHEN = { now: 'This one is waiting there now.', 'later today': 'This one comes back later today.', tomorrow: 'This one comes back tomorrow.' };
const when = due => !due ? 'A case you have learned waits there until its day.' : WHEN[due] || `This one comes back ${due}.`;

function goOn(host, g) {
  const after = afterDrill([['oll', ID]]), fresh = after?.[1][0].kind === 'new';
  host.innerHTML = `<div class="choices small">${after ? `<button class="choice" data-to="next"><b>${fresh ? 'The next case' : 'Repeat what is due'}</b><span class="muted">${fresh ? 'You see the alg first, then you are timed.' : 'Cases you have learned before.'}</span></button>` : ''}
    <button class="choice" data-to="tour"><b>Show me the app</b><span class="muted">Where everything is, in eight short stops.</span></button></div>`;
  host.onclick = e => {
    const to = e.target.closest('[data-to]')?.dataset.to;
    if (to === 'next') g.finish(() => startDrill(after[1], HOME)); else if (to === 'tour') g.finish(() => startTour());
  };
}

export const FIRST_CASE = { id: 'first-case', name: 'Your first case', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'I am Atlas.', next: 'Start', say: 'You can solve a cube already. I will show you how to finish it with fewer moves. Take your cube, if you have one here.' },
  { id: 'look', pose: 'look', title: 'The top, seen from above', say: 'Yellow already faces up in the middle. Look only at the four edges around it. Two of them are yellow, opposite each other. That is a line. The small bars show the sides.',
    stage: host => { host.innerHTML = `<div class="gone">${ollSvg(maskOf(ID), 170)}</div>`; } },
  { id: 'pick', pose: 'turn', waits: true, title: 'Find the line', say: 'Which one has the line?', stage: pickLine },
  { id: 'watch', pose: 'look', waits: true, title: 'Six moves', say: 'Hold the line from left to right. These six moves turn it into a cross. You may know them already. Watch them once.',
    stage: (host, g) => { mountPlayer(host, { setup: SETUP, alg: ALG, size: 190, onend: () => { g.tell('The cross is there. This time the corners fell into place as well, so the whole cube is solved.', 'speak'); g.done(); } }); } },
  { id: 'try', pose: 'turn', waits: true, title: 'Now you', say: `One move at a time. ${SAY.F}`, stage: (host, g) => screenCube(host, g, false, 'That is it. The line became a cross, and the cube is solved.') },
  { id: 'own', pose: 'turn', waits: true, title: 'On your own cube', say: 'The same on the cube in your hands. The first moves make the line, the six moves solve it.', stage: ownCube },
  { id: 'memory', pose: 'turn', waits: true, title: 'Once more, from memory', say: 'The same line, and the moves are covered. If one is missing, look at it.', stage: fromMemory },
  { id: 'turns', pose: 'turn', waits: true, title: 'A line can lie any way round', say: 'Which turn of the top brings this line from left to right?', stage: turnLine },
  { id: 'back', pose: 'think', title: 'Why you will see it again', page: 'due', targets: ['nav-due'], enter: learnIt, say: m => `What you learn fades. That is how memory works. So Reviews asks you for a case again: first after minutes, then after days, and the breaks grow longer. ${when(m.due)}` },
  { id: 'end', pose: 'done', big: true, title: m => m.learned ? 'That was your first case.' : 'That was the first case.', page: 'session', say: () => S.plan?.stages?.some(s => s.cases.includes('oll:44')) ? 'Sixteen algs like this one are enough to finish every cube. Your plan has them in order.' : 'Sixteen algs like this one are enough to finish every cube.', stage: goOn },
] };
export const startFirstCase = o => startGuide(FIRST_CASE, o);
/** Whether the guide fits these first cases: it teaches one alg, so the plan has to start with that one. */
export const fitsFirst = items => items.some(i => i.stage === 'oll' && String(i.case_id) === ID) && activeAlg('oll', caseOf('oll', ID)).alg === ALG;
