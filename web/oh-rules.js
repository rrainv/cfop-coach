// What one-handed solving needs to work out, without any page code, so tests/test_oh_web.py can run all of it.
import { rotateMask } from './svg.js';
import { turnFace } from './practice.js';
import { apply, solved } from './cube3d.js';

// ---- mirrored, for the right hand
const TURN = { R: ['L', 1], L: ['R', 1], r: ['l', 1], l: ['r', 1], M: ['M', 0], x: ['x', 0] };
export const mirror = alg => alg.split(/\s+/).filter(Boolean).map(t => {
  const [side, flip] = TURN[t[0]] || [t[0], 1], end = t.slice(1);
  return side + (end === '2' ? '2' : flip ? end === "'" ? '' : "'" : end);
}).join(' ');

const OTHER = { left: 'right', right: 'left', Left: 'Right', Right: 'Left', Sune: 'Anti-Sune', 'Anti-Sune': 'Sune' };
/** The words of a lesson for the other hand: left and right change places, and the moves in the text are mirrored. A letter on its own names a side. */
export const mirrorWords = text => text.replace(/\b(?:left|right|Left|Right|Anti-Sune|Sune)\b|(?<![\w'])[RLUDFBrlxyz](?:2|')?(?: [RLUDFBrlxyz](?:2|')?)*(?![\w'])/g,
  m => OTHER[m] || (/^[RLUDFBrl]$/.test(m) ? m.replace(/[RLrl]/, x => ({ R: 'L', L: 'R', r: 'l', l: 'r' }[x])) : mirror(m)));

// ---- what a case looks like
/** Both give the turns of the top that bring what you see to the picture of the case. */
export const ollFits = (mask, top, sides) => [0, 1, 2, 3].filter(r => { const m = rotateMask(mask, (4 - r) % 4); return m.slice(0, 9) === top && [...sides].every((x, i) => x !== '1' || m[9 + i] === '1'); });
/** `row`: front then right, six letters, '.' for not given. The colours may be turned around, because a PLL looks the same in all four. */
export const pllFits = (pic, row) => { const out = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { const v = turnFace(pic.view, pic.bl, (4 - r) % 4, k).view, s = v.slice(9, 12) + v.slice(18, 21); if ([...row].every((x, i) => x === '.' || x === s[i])) out.push(r); } return [...new Set(out)]; };
export const WAY = { '0,1,0': 'up', '0,-1,0': 'down', '0,0,1': 'to the front', '0,0,-1': 'to the back', '1,0,0': 'to the right', '-1,0,0': 'to the left' };
/** Where the corner and the edge of the open slot are: [place of the corner, where its white looks, place of the edge, where its green looks]. */
export function pairAt(setup, hand) {
  const all = apply(solved(), setup), other = hand === 'left' ? 'O' : 'R', by = {};
  for (const [p, n, c] of all) (by[p] ||= []).push([String(n), c]);
  const find = (n, ...cs) => Object.entries(by).find(([, s]) => s.length === n && cs.every(c => s.some(x => x[1] === c)));
  const [cp, cs] = find(3, 'W', 'G', other), [ep, es] = find(2, 'G', other);
  return [cp, WAY[cs.find(x => x[1] === 'W')[0]], ep, WAY[es.find(x => x[1] === 'G')[0]]];
}


// ---- the study plan
/** The stages for the hand you use. The app sorts by the best alg of each case, so choosing another alg does not move it. */
export function stagesOf(cases, hand, side) {
  const best = c => c.algs.find(a => a.hand === hand), free = c => new Set(best(c).alg.match(/[A-Za-z]/g)), only = c => [...free(c)].every(x => x === side || x === 'U');
  const pick = (set, fn) => cases.filter(c => c.set === set && fn(c)).sort((a, b) => best(a).cost - best(b).cost).map(c => c.id), cross = c => c.group === 'OCLL';
  const plls = pick('pll', c => !only(c)), olls = pick('oll', c => !cross(c)), third = Math.ceil(olls.length / 3), half = Math.ceil(plls.length / 2);
  return [
    { id: 'pll-two', name: `PLL with only ${side} and U`, about: 'Four cases without any change of grip.', lesson: 'pll', cases: pick('pll', only) },
    { id: 'pll-easy', name: 'PLL: the kinder half', about: 'Mostly easy sides. You may know many of these algs already.', lesson: 'keep', cases: plls.slice(0, half) },
    { id: 'oll-cross', name: 'OLL: the yellow cross is there', about: 'Seven cases. With one alg for the cross before them, they cover every OLL.', lesson: 'oll', cases: pick('oll', cross) },
    { id: 'pll-rest', name: 'PLL: the other half', about: 'Longer algs, or ones with harder sides.', lesson: 'keep', cases: plls.slice(half) },
    { id: 'oll-1', name: 'OLL: the easiest algs', about: 'Short, and mostly on the easy sides.', lesson: 'oll', cases: olls.slice(0, third) },
    { id: 'oll-2', name: 'OLL: the middle', about: 'One harder side in most of them.', lesson: 'oll', cases: olls.slice(third, 2 * third) },
    { id: 'oll-3', name: 'OLL: the hardest algs', about: 'Look at the other algs of each case too, before you choose one.', lesson: 'table', cases: olls.slice(2 * third) },
    { id: 'f2l-two', name: `F2L with only ${side} and U`, about: 'Look these up when a pair goes in slowly. You do not have to learn them like OLL.', lesson: 'pairs', cases: pick('f2l', only) },
    { id: 'f2l-rest', name: 'F2L: the other cases', about: 'With F, a wide turn or a turn of the cube.', lesson: 'front', cases: pick('f2l', c => !only(c)) }];
}
