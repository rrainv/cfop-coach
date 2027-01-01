// Pure rules of practice, with no page attached.
import { rotateMask } from './svg.js';

// PLL practice angles: turn the top layer and/or the whole cube so you learn the case, not one picture of it.
const SPIN = { G: 'R', R: 'B', B: 'O', O: 'G' };            // the colour that comes to the front after turning the cube

/** `view` = U,F,R (27); `bl` = Back(3, x=-1..1) + Left(3, z=-1..1). k = clockwise U turns, y = whole-cube turns. */
export function turnFace(view, bl, k = 0, y = 0) {
  let sides = [view.slice(9, 12), view.slice(18, 21), [...bl.slice(0, 3)].reverse().join(''), bl.slice(3, 6)]; // F R B L, each as you face it
  let low = [view.slice(12, 18), view.slice(21, 27), null, null];
  const colour = s => [...s].map(c => SPIN[c] || c).join('');
  for (let i = 0; i < y % 4; i++) { sides = sides.map(colour); low = [colour(low[0]), colour(low[1])]; }
  for (let i = 0; i < k % 4; i++) sides = [sides[1], sides[2], sides[3], sides[0]];   // a clockwise U brings the right side to the front
  return { view: view.slice(0, 9) + sides[0] + low[0] + sides[1] + low[1], bl: [...sides[2]].reverse().join('') + sides[3] };
}

// ---- angles: quarter turns of the top from the case as the data has it
/** The angle a picture of this case was shown at: quarter turns of the top from the case as the data has it, so it
 *  means the same after you change your alg. Null for F2L, which is not turned. */
export function angleOf(stage, c, alg, rot) {
  if (stage === 'pll') return rot;
  if (stage !== 'oll') return null;
  const mine = alg.exec_mask || c.canonical_mask, base = [0, 1, 2, 3].find(k => rotateMask(c.canonical_mask, k) === mine);
  return base === undefined ? null : (base + rot) % 4;
}
/** For each of the four angles the first one that looks the same, like '0101' for a case with two pictures. Colours that
 *  only moved round the cube are the same picture: nobody can tell those angles apart. */
export function sameAngles(stage, c) {
  const looks = [0, 1, 2, 3].map(k => {
    if (stage === 'oll') return rotateMask(c.canonical_mask, k);
    const f = turnFace(c.view, c.bl, k, 0), all = f.view.slice(9, 12) + f.view.slice(18, 21) + f.bl, ring = 'GRBO';
    return [0, 1, 2, 3].map(s => [...all].map(x => ring.includes(x) ? ring[(ring.indexOf(x) + s) % 4] : x).join('')).sort()[0];
  });
  return looks.map(x => looks.indexOf(x)).join('');
}
const TOP = ['', 'U', 'U2', "U'"];
/** The angle an alg of an OLL or PLL starts from with no turn, or null when that is not known. */
function startOf(stage, c, a) {
  if (stage === 'pll') return a.pre_auf === undefined ? null : TOP.indexOf(a.pre_auf);
  if (!a.exec_mask || /^\(?y/.test(a.alg)) return null;              // the mask of an alg that starts with y is not the picture's
  return angleOf('oll', c, a, 0);
}
/** The angle at which a picture shows what your alg starts from: for a PLL alg that begins elsewhere that is not the picture of the data. */
export const startAngle = (stage, a) => stage === 'pll' ? Math.max(0, TOP.indexOf(a.pre_auf || '')) : 0;
/** The turn of the top before your alg when the picture stands at `rot`, '' for none. An angle that looks the same counts as the same. */
export function firstTurn(stage, c, a, rot) {
  const from = angleOf(stage, c, a, rot), to = angleOf(stage, c, a, startAngle(stage, a));
  if (from === null || to === null) return TOP[(4 - rot) % 4];
  const same = sameAngles(stage, c); return TOP[[0, 1, 3, 2].find(d => same[(from + d) % 4] === same[to])];
}
/** Whether the only whole-cube turns stand at the start or the end. */
function noTurnInside(alg) {
  const t = alg.replace(/[()]/g, ' ').trim().split(/\s+/), whole = m => /^[xyz]/.test(m);
  while (t.length && whole(t[0])) t.shift();
  while (t.length && whole(t.at(-1))) t.pop();
  return !t.some(whole);
}
const LONGER = 3;                                            // more extra moves than this cost more than the turn they save
/** When your alg (`algs[use]`) needs a turn of the top from `angle`: {turn, picks}, the turn it needs and the places of
 *  up to two other listed algs that start at once, in the order of the list. Otherwise null. */
export function atOnce(stage, c, algs, use, angle) {
  const same = sameAngles(stage, c), looks = d => same[(angle + d) % 4];
  const turns = a => { const at = startOf(stage, c, a); return at === null || at < 0 ? null : [0, 1, 3, 2].filter(d => looks(d) === same[at]); };
  const own = algs[use] && turns(algs[use]);
  if (!own?.length || own[0] === 0) return null;
  const picks = algs.map((a, i) => i).filter(i => i !== use && algs[i].alg !== algs[use].alg && turns(algs[i])?.[0] === 0 && noTurnInside(algs[i].alg) && !(algs[i].stm > algs[use].stm + LONGER)).slice(0, 2);
  return picks.length ? { turn: TOP[own[0]], picks } : null;
}

// ---- left hand and back slots
export const SIDE_ROUND = 12;
/** The kinds of the round in mixed order, each about as often as the others, no kind twice in a row when it can be helped. */
export function sideRound(kinds, n = SIDE_ROUND, rnd = Math.random) {
  const out = [];
  while (out.length < n) {
    const lot = [...kinds];
    for (let i = lot.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [lot[i], lot[j]] = [lot[j], lot[i]]; }
    if (lot.length > 1 && lot[0] === out.at(-1)) lot.push(lot.shift());
    out.push(...lot);
  }
  return out.slice(0, n);
}
export const SIDE_KEPT = 30;
export const keepSide = (kept, kind, ms) => ({ ...kept, [kind]: [...(kept[kind] || []), ms].slice(-SIDE_KEPT) });
/** The middle time, or null when there is none. */
export function usualSide(times = []) {
  const t = [...times].sort((a, b) => a - b), n = t.length;
  return !n ? null : (t[(n - 1) >> 1] + t[n >> 1]) / 2;
}
