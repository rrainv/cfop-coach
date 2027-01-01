// The Pyraminx cases, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { likeOf } from './own-goals.js';
import { esc } from './html.js';
import { mountPyra, only, pyraPic } from './pyra3d.js';

export const SP = dataOf('pyra');
export const SETS = [
  ['insert', 'Last edge', 'The last edge of a layer.'], ['l3e', 'Last three edges', 'The layer is done. One alg does the rest.'],
  ['l4e', 'Last four edges', 'One edge of the layer is still missing. One alg does the rest.'],
  ['turn', 'Turn the corners', 'For the way that begins with the top: its three edges are done.'], ['base', 'Bottom edges', 'The top and all corners are done. One alg does the rest.'],
  ['flip', 'Flipped V edge', 'One bottom edge is in its place but flipped. One alg does the rest.'],
  ['vleft', 'Left V edge flipped', 'The same with the hidden edge on the left flipped. One alg does the rest.'],
  ['vfront', 'V edge in front', 'The edge that belongs on the right sits in the open place in front. One alg does the rest.'],
  ['vright', 'Front edge on the right', 'The edge that belongs in front sits in the open place on the right. One alg does the rest.'],
  ['vtop', 'Both edges at the top', 'One bottom edge is right, the two others are at the top. One alg does the rest.']];
SP.sets = SETS;
/** What to do when a case comes with the top turned another way. */
export const sideOf = x => x.then ? `${x.turn}, then the alg, then ${x.then}` : `After ${x.turn}`;
/** The picture a scramble really shows, when it is not the main one of the case. */
export const cameAs = (c, i) => { const x = c.angles?.[i ?? -1]; return x ? `<div class="twin flat">${pyraPic(x.net, 110)}<span><b>This time the top is turned: ${esc(sideOf(x))}</b><span class="muted">${esc(x.clue)}</span></span></div>` : ''; };
/** The sets that begin with one right bottom edge. */
export const ONE_EDGE = ['flip', 'vleft', 'vfront', 'vright', 'vtop'];
export const setName = id => SETS.find(s => s[0] === id)[1];
export const YELLOW = [['done', 'In its place'], ['flipped', 'In its place, flipped'], ['left', 'At the top, goes in from the left'], ['right', 'At the top, goes in from the right']];
const free = { 'insert-right': 'UL', 'insert-left': 'UR' };
/** What a case says nothing about is grey: the other edges of the top, or the edges of the bottom side. */
const paint = c => net => c.keep ? only(net, x => c.keep.includes(x)) : c.set === 'insert' ? only(net, x => !x.toUpperCase().includes('U') || x === free[c.id]) : c.set === 'turn' ? only(net, x => x.length === 1 || x.includes('U')) : net;
export const picOf = (c, size, view = 'flat') => pyraPic(paint(c)(c.net), size, view);
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top or the puzzle like this first">${esc(a.turn)}</span> ` : ''}<span class="alg">${esc(a.alg)}</span>`;
export const player = (host, o) => mountPyra(host, { ...o, paint: o.case ? paint(o.case) : x => x });
/** The sets for a V with one wrong edge, and when a case of each is met. */
const V = { flip: 'the right bottom edge is flipped in its place and the front one is wrong', vleft: 'the left bottom edge is flipped in its place and the front one is wrong', vfront: 'the edge of the right side sits in front', vright: 'the front edge sits on the right and the right one is at the top', vtop: 'the front and the right edge are both at the top' };
export const odds = c => V[c.set] ? `Once in ${Math.round(SP.cases.filter(x => x.set === c.set).reduce((n, x) => n + x.odds, 0) / c.odds)} times when ${V[c.set]}.` : ['l3e', 'l4e'].includes(c.set) ? `Once in ${Math.round(96 / c.odds)} times when one edge of the layer is missing.${c.set === 'l3e' ? ` When the layer is done, once in ${Math.round(12 / c.odds)} times.` : ''}` : c.set === 'base' ? `Once in ${Math.round(12 / c.odds)} times at this point.` : '';
