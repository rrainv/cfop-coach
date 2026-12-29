// The cases of the 4x4 to 7x7, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { esc } from './html.js';
import { PAINT, centrePic, cornerPic, frontPic, mountBig, netOf, stateOf, topPic } from './big3d.js';

const SET = {
  centres: ['centres', 'Last centres', 'Four centres are finished. One alg does the two that are left.'], edges: ['edges', 'Last edges', 'The centres and ten edges are finished. One alg does the rest.'],
  oll: ['oll', 'OLL parity', 'The cube looks like a 3x3, but one edge on top is flipped.'], pll: ['pll', 'PLL parity', 'The top is yellow, and no PLL of the 3x3 fits.'] };
const cube = (event, n, ...sets) => ({ event, n, name: `${n}x${n}`, timer: `${n}x${n}`, D: dataOf(event), sets: sets.map(s => SET[s]) });
export const BIG = { four: cube('four', 4, 'centres', 'edges', 'oll', 'pll'), five: cube('five', 5, 'centres', 'edges'), six: cube('six', 6, 'centres', 'edges', 'oll', 'pll'), seven: cube('seven', 7, 'centres', 'edges') };

/** Only what matters for a case has colours. */
export const paintOf = c => ({ centres: PAINT.centres, edges: PAINT.edges, oll: PAINT.yellow }[c.set] || PAINT.all);
export function picOf(c, size, view = 'flat') {
  const net = netOf(paintOf(c)(stateOf(c.net)));
  return view === '3d' ? cornerPic(net, size) : c.set === 'centres' ? centrePic(net, size) : c.set === 'edges' && net.U.length === 16 ? frontPic(net, size) : topPic(net, size);
}
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top, the front or the cube like this first">${esc(a.turn)}</span> ` : ''}<span class="alg">${esc(a.alg)}</span>`;
export const player = n => (host, { case: c, ...o }) => mountBig(host, n, { ...o, ...(c ? { paint: paintOf(c) } : {}) });
export const odds = c => c.set === 'oll' ? 'One solve in two has a flipped edge here. It then looks like one of these three, or like another OLL with an odd number of yellow edges.' : c.set === 'pll' ? 'One solve in two ends with one of the 22 PLL parities.' : '';
