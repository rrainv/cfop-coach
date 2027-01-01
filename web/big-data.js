// The cases of the 4x4 to 7x7, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { likeOf } from './own-goals.js';
import { esc } from './html.js';
import { PAINT, centrePic, cornerPic, frontPic, mountBig, netOf, stateOf, topPic } from './big3d.js';

const SET = {
  centres: ['centres', 'Last centres', 'Four centres are finished. One alg does the two that are left.'], edges: ['edges', 'Last edges', 'The centres and ten edges are finished. One alg does the rest.'],
  oll: ['oll', 'OLL parity', 'The cube looks like a 3x3, but one edge on top is flipped.'],
  ollp: ['ollp', 'Parity and OLL', 'The side you start the parity alg from decides which OLL comes after it. Each picture shows the best one. This holds for the first three algs of "Front row" under OLL parity. Others can leave another case.'], pll: ['pll', 'PLL parity', 'The top is yellow, and no PLL of the 3x3 fits.'] };
const cube = (event, n, ...sets) => { const D = dataOf(event); return { event, n, name: `${n}x${n}`, timer: `${n}x${n}`, D, sets: D.sets = sets.map(s => SET[s]) }; };
export const BIG = { four: cube('four', 4, 'centres', 'edges', 'oll', 'ollp', 'pll'), five: cube('five', 5, 'centres', 'edges'), six: cube('six', 6, 'centres', 'edges', 'oll', 'pll'), seven: cube('seven', 7, 'centres', 'edges') };

/** Only what matters for a case has colours. */
export const paintOf = c => ({ centres: PAINT.centres, edges: PAINT.edges, oll: PAINT.yellow, ollp: PAINT.yellow }[likeOf(c)] || PAINT.all);
export function picOf(c, size, view = 'flat') {
  const net = netOf(paintOf(c)(stateOf(c.net)));
  return view === '3d' ? cornerPic(net, size) : likeOf(c) === 'centres' ? centrePic(net, size) : likeOf(c) === 'edges' && net.U.length === 16 ? frontPic(net, size) : topPic(net, size);
}
/** What an alg of "Parity and OLL" leaves after the parity: the name of the OLL, or that there is none. */
export const leaves = a => a.then[0] || 'No OLL';
/** What Copy gives: with the turn before the parity, because that turn is what the case is about. */
export const copyOf = a => a.then ? `${a.turn} ${a.alg}`.trim() : a.alg;
export const algHtml = a => a.then ? `${a.turn ? `<span class="pre" title="Turn the top like this first">${esc(a.turn)}</span> ` : ''}<span class="pre" title="${esc(a.alg)}">Parity alg</span> ${a.then[1] ? `<span class="alg">${esc(a.then[1])}</span>` : ''} <span class="muted nobreak">${esc(leaves(a))}</span>` : `${a.turn ? `<span class="pre" title="Turn the top, the front or the cube like this first">${esc(a.turn)}</span> ` : ''}<span class="alg">${esc(a.alg)}</span>`;
export const player = n => (host, { case: c, ...o }) => mountBig(host, n, { ...o, ...(c ? { paint: paintOf(c) } : {}) });
export const odds = c => c.set === 'ollp' ? 'One solve in two has a flipped edge here, and each of the 54 cases is one way it can look.' : c.set === 'oll' ? 'One solve in two has a flipped edge here. It then looks like one of these three, or like another OLL with an odd number of yellow edges.' : c.set === 'pll' ? 'One solve in two ends with one of the 22 PLL parities.' : '';
