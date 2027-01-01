// The libraries of the 4x4 to 7x7 and what the practice pages need to know of them.
import { libraryOf } from './event-lib.js';
import { pick } from './event-drill.js';
import { esc } from './html.js';
import { likeOf } from './own-goals.js';
import { BIG, algHtml, leaves, copyOf, odds, paintOf, picOf, player } from './big-data.js';
import { netOf, stateOf, topPic } from './big3d.js';

const LENGTH = [['short', 'Up to 3 moves'], ['some', '4 to 8 moves'], ['long', '9 moves or more']], FROM = ['', 'y', 'y2', "y'"];
const SAMPLE = { four: 'Pj, W or 2R2 U2', five: "L2E 8 or Rw U Rw'", six: "Kite or 3Rw U'", seven: "Centres 13 or 3Rw U2" };
const TASK = { centres: 'Four centres are done. Finish the front one and the top one.', oll: 'Flip the one edge, so that the top can be all yellow.', ollp: 'Choose the side for the parity alg, and make the top yellow.', pll: 'The top is yellow. One alg solves the cube.' };
const make = b => {
  const K = {
    event: b.event, title: `${b.name} library`, data: b.D, sets: b.sets, pic: picOf, copy: copyOf, angle: (net, size, c) => topPic(netOf(paintOf(c)(stateOf(net))), size), algHtml, player: player(b.n), odds,
    views: [['flat', 'Flat'], ['3d', '3D']], place: { label: 'Length', any: 'Any length', options: LENGTH, of: c => { const m = b.D.active(c).moves; return m <= 3 ? 'short' : m <= 8 ? 'some' : 'long'; } },
    setupNote: 'Do this on a solved cube, yellow on top and green in front, to get the case.', example: SAMPLE[b.event], ownExample: b.n < 6 ? "Rw U2 Rw'" : "3Rw U Rw' U' 3R'",
    credit: `Names and most algs from <a href="https://speedcubedb.com/a/${b.n === 7 ? '5x5' : b.name}" target="_blank" rel="noopener">SpeedCubeDB</a>${{ 4: ', the last centres and last edges from this app', 6: ', the parities of the last layer from its 4x4 pages with wider turns', 7: '. They are algs for the 5x5 with wider turns, and for the last wings those of the 6x6' }[b.n] || ''}. Every alg is checked on the simulator.`,
    start: 'Start from a solved cube with yellow on top and green in front.', task: c => c.set === 'edges' ? b.n === 4 ? 'Two edges are left, in front on the left and on the right. Join them.' : 'Ten edges are done. Finish the ones in front and at the back of the top.' : TASK[c.set],
    tag: (c, a) => /L/.test(a.alg) && !/R/.test(a.alg) ? 'left hand' : '',
    others: c => c.set === 'pll' ? 'The others of this group' : 'Similar cases',
  };
  K.quiz = {
    ask: c => c.set === 'ollp' ? 'You do the parity alg from here. Which OLL comes after it?' : 'Which case is this? For centres and edges, choose the alg that solves it.', few: 6, clash: (c, x) => c.set === 'ollp' && leaves(c.algs[0]) === leaves(x.algs[0]) || b.n === 6 && /wings/.test(c.id) && /wings/.test(x.id),   // on the 6x6 both algs join the edge
    wordy: c => c.set !== 'oll',
    groups: () => b.sets.flatMap(([id, name]) => { const all = b.D.cases.filter(c => c.set === id), groups = [...new Set(all.map(c => c.group))]; return id === 'pll' && groups.length > 1 ? [[id, name, all], ...groups.map(g => [g, `${name}: ${g.toLowerCase()}`, all.filter(c => c.group === g)])] : [[id, name, all]]; }).filter(g => g[2].length > 1),
    turned: c => ({ before: pick(FROM), after: ['oll', 'pll'].includes(c.like) || c.set === 'pll' ? pick(['', 'U', "U'", 'U2']) : '' }),
    label: c => c.set === 'ollp' ? esc(leaves(c.algs[0])) : ['centres', 'edges'].includes(likeOf(c)) ? algHtml(b.D.active(c)) : c.set === 'pll' ? esc(c.name) : `${picOf(c, 104)}<span>${esc(c.name)}</span>` };
  const lib = libraryOf(K);
  return Object.assign(K, { renderLibrary: lib.render, open: lib.open, view: lib.view });
};
export const LIB = Object.fromEntries(Object.entries(BIG).map(([e, b]) => [e, make(b)]));
