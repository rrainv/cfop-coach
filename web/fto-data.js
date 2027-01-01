// The FTO cases, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { esc } from './html.js';
import { mountPlayer } from './cube3d.js';
import { PUZZLE, ftoNet, ftoPic } from './fto3d.js';

export const FT = dataOf('fto');
export const SETS = [
  ['insert', 'Insert', 'The last bottom triple is together. Put it into the slot.'], ['join', 'Join', 'One triangle of the last bottom triple is still apart.'],
  ['centre3', 'Last centres', 'Three edges, or two triangles that trade places, of the last two centres.'], ['triple', 'Triples', 'The top triples are formed. Bring them home.'],
  ['tri3', 'Three triangles', 'Three top triangles show the wrong colour.'], ['tri', 'Triangles', 'The other ways the top triangles can lie.'],
  ['whole', 'Whole top', 'Corners and triangles go home with one alg. All 337 cases: first those of ten moves or fewer, then longer ones of up to 14.']];
FT.sets = SETS;
/** A look from behind on the left, where the orange face is. */
export const BACK = { yaw: -2.2, tilt: .26 };
/** The same from the other side, where the grey face is. */
export const BACK_RIGHT = { yaw: 2.2, tilt: .26 };

export const picOf = (c, size, view) => {
  const how = view || c.view;
  return how === 'net' ? ftoNet(c.pic, { size: Math.round(size * 1.6) }) : ftoPic(c.pic, size, how);
};
const around = (move, when) => move ? `<span class="pre" title="Turn the top like this ${when}">${esc(move)}</span>` : '';
/** An alg with the turn of U it needs before and after it. */
export const algHtml = a => [around(a.turn, 'first'), `<span class="alg">${esc(a.alg)}</span>`, around(a.last, 'at the end')].filter(Boolean).join(' ');
/** The player. `back` starts with the orange face in view, `paint` blanks what a lesson does not look at. */
export const player = (host, o) => mountPlayer(host, { ...o, puzzle: o.back ? { ...PUZZLE, cam: o.back === 'right' ? BACK_RIGHT : BACK } : PUZZLE });
export const odds = c => {
  if (!c.odds) return '';
  const [n, of] = c.odds;
  return `Comes up ${n === 1 ? 'once' : `${n} times`} in ${of} when you get to this step.`;
};
