// The guide "How to learn an alg": in groups, then together, then covered, then again after something else.
// The moves are held against the simulator by tests/test_more_guides.py.
import { mountPlayer } from './cube3d.js';
import { mountTurner, SAY } from './turner.js';
import { reply, screenCube } from './first-case.js';
import { esc } from './html.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

export const SETUP = "R U R' U R U2 R'", GROUPS = ["R U2 R'", "U' R U' R'"], ALG = GROUPS.join(' ');
const first = alg => SAY[alg.split(' ')[0]];
const group = (n, end) => (host, g) => {
  const t = mountTurner(host, { setup: [SETUP, ...GROUPS.slice(0, n)].join(' '), alg: GROUPS[n], tell: a => { g.tell(...reply(a, false, end)); if (a.kind !== 'on') t.hint(); if (a.kind === 'done') g.done(); } });
  return t;
};
const covered = end => (host, g) => { g.memory.looked = false; return screenCube(host, g, true, end, SETUP, ALG); };
const ASK = [["U' R U' R'", 'That is the second group. The first one begins on the right side.'], ["R U2 R'", ''], ["R U R' U'", 'These four come up in many algs, but not at the start of this one. Here the top turns twice.']];
function which(host, g) {
  host.innerHTML = `<div class="gopts one">${ASK.map(([m], i) => `<button class="alg" data-i="${i}">${esc(m)}</button>`).join('')}</div>`;
  host.onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return;
    const [m, why] = ASK[+b.dataset.i];
    if (m !== GROUPS[0]) { b.disabled = true; b.classList.add('no'); return g.tell(why, 'think'); }
    host.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.classList.add('yes');
    g.tell('Yes. If you know how an alg begins, the rest usually follows.', 'speak'); g.done();
  };
}
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="plan"><b>Open your study plan</b><span class="muted">Your next cases, in order.</span></button>
    <button class="choice" data-to="due"><b>Open Reviews</b><span class="muted">What is due today.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab(to)); };
}
export const LEARN_ALG = { id: 'learn-alg', name: 'How to learn an alg', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'Not letter by letter', next: 'Start', say: 'An alg is a row of moves you know by heart. Seven single letters are hard to keep. Two small groups are easy. I show you how with one alg, the Anti-Sune.' },
  { id: 'watch', pose: 'look', waits: true, title: 'Watch it once', say: 'Do not try to remember anything yet. Only see where it starts and where it ends.',
    stage: (host, g) => { mountPlayer(host, { setup: SETUP, alg: ALG, size: 190, onend: () => { g.tell('One yellow corner at the start, a finished cube at the end.', 'speak'); g.done(); } }); } },
  { id: 'one', pose: 'turn', waits: true, title: 'The first group', say: `Three moves: the right side up, the top twice, the right side down. ${first(GROUPS[0])}`, stage: group(0, 'That is the first group. Say it to yourself once: up, twice, down.') },
  { id: 'two', pose: 'turn', waits: true, title: 'The second group', say: `Four moves. The right side goes up and down again, and before each of them the top turns to the right. ${first(GROUPS[1])}`, stage: group(1, 'That is the second group, and the whole alg.') },
  { id: 'both', pose: 'turn', waits: true, title: 'Both together', say: `Now one after the other, without a stop in between. ${first(ALG)}`, stage: (host, g) => screenCube(host, g, false, 'That is the whole alg in one go.', SETUP, ALG) },
  { id: 'cover', pose: 'turn', waits: true, title: 'Cover it', say: 'The moves are covered now. Trying to recall them teaches you more than reading them again. If you are stuck, look.', stage: covered('From memory.') },
  { id: 'which', pose: 'think', waits: true, title: 'Something else in between', say: 'How does the Anti-Sune begin?', stage: which },
  { id: 'again', pose: 'turn', waits: true, title: 'And once more', say: 'The same alg again, covered. The short break makes it a little harder, and that is what makes it stay.', stage: covered('Still there after the break.') },
  { id: 'rest', pose: 'think', title: 'Then leave it alone', say: 'Ten times in a row today help less than once today, once tomorrow and once next week. Cases you learn in this app come back in Reviews at the right time, so you do not have to plan it.' },
  { id: 'end', pose: 'done', big: true, title: 'That is the whole method.', say: 'Find the groups, do them one by one, join them, cover them, come back later. In the library many groups are marked with a colour, because they return in other algs.', stage: goOn },
] };
export const startLearnAlg = o => startGuide(LEARN_ALG, o);
