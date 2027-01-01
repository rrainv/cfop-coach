// The last turn of the top after a PLL: how to know it before the alg begins. No page code; tests/test_last_turn.py runs it.
import { apply, parse, solved, isSolved } from './cube3d.js';
import { viewOf } from './thread-rules.js';

/** The answers, by quarter turns. */
export const TURNS = ['', 'U', 'U2', "U'"];
const AROUND = ['0,0,1', '-1,0,0', '0,0,-1', '1,0,0'], NAME = ['front', 'left', 'back', 'right'];          // the way U takes them
const FACE = { '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B', '1,0,0': 'R', '-1,0,0': 'L' };
const centres = state => state.filter(([p]) => p.filter(Boolean).length === 1);

/** The case as it stands `first` turns before the angle of the alg, with `last` turns of the top still to make after it.
 *  `colour` turns the whole cube, so that another colour is in front. `setup` ends where the alg starts. */
export const setupFor = (setup, { first = 0, last = 0, colour = 0 } = {}) => `${'y '.repeat(colour)}${TURNS[(4 - last) % 4]} ${setup} ${TURNS[(4 - first) % 4]}`.replace(/ +/g, ' ').trim();
export const position = (setup, q) => apply(solved(), setupFor(setup, q));
/** The letter of the side yellow is on. */
const top = state => FACE[centres(state).find(s => s[2] === 'Y')[1]];
/** Turn, alg, turn as moves to play. */
export const whole = (state, alg, first, last) => [TURNS[first], alg, last ? top(apply(state, alg)) + TURNS[last].slice(1) : ''].filter(Boolean).join(' ');

/** Every [first, last] with which turn, alg, turn finishes the cube. An alg can leave the cube held another way: the top is the yellow side. */
export function answers(state, alg) {
  const out = [];
  TURNS.forEach((f, first) => {
    const end = apply(apply(state, f), alg), yellow = top(end);
    TURNS.forEach((l, last) => { if (isSolved(l ? apply(end, `${yellow}${l.slice(1)}`) : end)) out.push([first, last]); });
  });
  return out;
}

/** Whether the alg does the case at all with a turn of the top: an alg of your own from an earlier version may not. */
export const solves = (setup, alg) => answers(position(setup), alg).some(a => a[0] === 0);

/** What to look at: one sticker you can see at the angle of the alg, and the side the alg takes it to.
 *  {side: 0 front or 3 right, at: 0 left, 1 middle, 2 right, to: 0-3}. A sticker that keeps its side comes first. */
export function anchor(setup, alg) {
  const start = apply(solved(), setup), sides = Object.fromEntries(centres(start).map(([, n, c]) => [c, AROUND.indexOf(String(n))]));
  const tagged = start.map(([p, n, c], i) => [p, n, `${c}${i}`]), end = apply(tagged, alg);
  const middle = Object.fromEntries(centres(end).map(([, n, c]) => [n, sides[c[0]]])), goes = Object.fromEntries(end.map(([, n, c]) => [c, middle[n]]));
  const seen = tagged.filter(([p, n]) => p[1] === 1 && (n[2] === 1 || n[0] === 1))
    .map(([p, n, c]) => n[2] === 1 ? { side: 0, at: p[0] + 1, to: goes[c] } : { side: 3, at: 1 - p[2], to: goes[c] });
  // one that stays is easiest to follow, then one that goes to a side you see; the front before the right
  const worth = x => (x.to === x.side ? 0 : [0, 3].includes(x.to) ? 2 : 4) + (x.side ? 1 : 0);
  return seen.sort((a, b) => worth(a) - worth(b) || a.at - b.at)[0];
}
const PLACE = ['left', 'middle', 'right'], on = s => s === 0 ? 'in front' : 'on the right side', to = s => s === 0 ? 'the front' : s === 2 ? 'the back' : `the ${NAME[s]} side`;
/** The same in two sentences to learn with the alg. */
export const fact = a => [`Look at the ${PLACE[a.at]} sticker of the top layer ${on(a.side)}.`, a.to === a.side ? 'Your alg leaves it on that side.' : `Your alg takes it to ${to(a.to)}.`];
export const factHtml = a => fact(a).map(s => `<span>${s}</span>`).join(' ');

/** Why the last turn is what it is, for a cube at the angle of the alg. */
export function because(state, a) {
  const spot = a.side === 0 ? `${a.at - 1},1,1|0,0,1` : `1,1,${1 - a.at}|1,0,0`, colour = state.find(([p, n]) => `${p}|${n}` === spot)[2];
  const home = AROUND.indexOf(String(centres(state).find(s => s[2] === colour)[1])), turns = (home - a.to + 4) % 4;
  return { home, turns, says: turns ? `Its own colour is on ${to(home)}, and from ${to(a.to)} that is ${TURNS[turns]}.` : `That is the side of its own colour, so there is no turn at the end.` };
}

/** One question: {state, view, first, last, colour, answers}. With `any`, the first turn has to be found too. */
export function question(setup, alg, any, rnd = Math.random) {
  const four = () => Math.floor(rnd() * 4), x = { first: any ? four() : 0, last: four(), colour: four() }, state = position(setup, x);
  return { ...x, state, view: viewOf(state), answers: answers(state, alg) };
}
